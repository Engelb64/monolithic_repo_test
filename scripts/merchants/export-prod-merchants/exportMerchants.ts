import fs from "fs";
import type { Document } from "mongodb";
import * as XLSX from "xlsx";

import { CIDError, DateTime, type IContext } from "@core/common";
import { fromMongoUUID, NullTransformer, type MongoInstance, type MongoWrapper } from "@core/mongo";

/**
 * Syncs curated merchants and rules from production to local/dev/stage.
 */
export class ExportProdMerchants {
  private mongo: MongoWrapper | undefined;
  private rulesMongo: MongoWrapper | undefined;

  public constructor(
    private ctx: IContext,
    private outputDirectory: string,
  ) {
    if (!fs.lstatSync(this.outputDirectory).isDirectory()) {
      throw new CIDError(`Output path is not a directory: ${outputDirectory}`);
    }
  }

  public async exportProdMerchants(): Promise<void> {
    // "local-prod" request also sets env to prod, so double check dbName, too.
    if (this.ctx.env != "prod") {
      throw new CIDError("This script is only intended to be run against production");
    }

    const fileName = `${this.outputDirectory}/ProductionMerchantsAndRules_${DateTime.now().toFormat(
      "yyyy-MM-dd",
    )}.xlsx`;

    const merchants = await this.getMerchants();
    const merchantRules = await this.getMerchantRules();

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(merchants), "Merchants");
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.json_to_sheet(merchantRules),
      "Merchant Rules",
    );

    console.log(`Writing local file: ${fileName}`);
    XLSX.writeFile(workbook, fileName, { compression: true });
  }

  private async getMongo(): Promise<MongoWrapper> {
    if (!this.mongo) {
      if (!this.ctx?.params?.MongoInstance) {
        throw new Error("MongoInstance instance was not initialized on ctx");
      }
      const instance: MongoInstance = this.ctx.params.MongoInstance;
      instance.preferPrimary();
      this.mongo = await instance.getWrapper("Merchant", new NullTransformer(this.ctx));
    }
    return this.mongo;
  }

  private async getRulesMongo(): Promise<MongoWrapper> {
    if (!this.rulesMongo) {
      if (!this.ctx?.params?.MongoInstance) {
        throw new Error("MongoInstance instance was not initialized on ctx");
      }
      const instance: MongoInstance = this.ctx.params.MongoInstance;
      this.rulesMongo = await instance.getWrapper("MerchantRule", new NullTransformer(this.ctx));
    }
    return this.rulesMongo;
  }

  private async getMerchantRules(): Promise<Record<string, unknown>[]> {
    console.log(`Exporting merchant rules to: ${this.outputDirectory}`);
    /**
     * This aggregation retrieves the list of merchant rules, intended as a way
     * to look at all of the rules at a glance to spot-check for errors/typos.
     * It is written so you can also copy/paste it to run in MongoDB Compass.
     */
    const query: Document[] = [
      {
        $lookup: {
          from: "Merchant",
          localField: "merchantID",
          foreignField: "_id",
          as: "MerchantByID",
        },
      },
      {
        $lookup: {
          from: "Merchant",
          localField: "merchantID",
          foreignField: "mergedIDs",
          as: "MerchantByMergedID",
        },
      },
      {
        $addFields: {
          mcc_in: {
            $cond: {
              if: { $gt: [{ $size: { $ifNull: ["$mcc.in", []] } }, 0] },
              then: {
                $concat: [
                  "[",
                  {
                    $toLower: {
                      $reduce: {
                        input: "$mcc.in",
                        initialValue: "",
                        in: {
                          $concat: [
                            "$$value",
                            {
                              $cond: [
                                {
                                  $eq: ["$$value", ""],
                                },
                                "",
                                ", ",
                              ],
                            },
                            "$$this",
                          ],
                        },
                      },
                    },
                  },
                  "]",
                ],
              },
              else: "",
            },
          },

          name_in: {
            $cond: {
              if: { $gt: [{ $size: { $ifNull: ["$name.in", []] } }, 0] },
              then: {
                $concat: [
                  "[",
                  {
                    $toLower: {
                      $reduce: {
                        input: "$name.in",
                        initialValue: "",
                        in: {
                          $concat: [
                            "$$value",
                            {
                              $cond: [
                                {
                                  $eq: ["$$value", ""],
                                },
                                "",
                                ", ",
                              ],
                            },
                            "$$this",
                          ],
                        },
                      },
                    },
                  },
                  "]",
                ],
              },
              else: "",
            },
          },

          merchant: { $first: { $concatArrays: ["$MerchantByID", "$MerchantByMergedID"] } },
          // Count these as a double-check for invalid duplicate IDs
          numMerchants: { $size: "$MerchantByID" },
          numMergedIDMechants: { $size: "$MerchantByMergedID" },
        },
      },
      {
        $sort: {
          "merchant.name": 1,
        },
      },
      {
        // Instead of $project, use $replaceRoot along with $ifNull...null to ensure columns stay in the requested order
        $replaceRoot: {
          newRoot: {
            "rule id": "$_id",
            "merchant name": "$merchant.name",
            "merchant mcc": "$merchant.mcc",
            "merchant id": "$merchant._id",
            enabled: "$enabled",
            description: "$description",
            weight: "$weight",
            "mcc match": { $ifNull: ["$mcc.eq", "$mcc.regex", "$mcc_in", ""] },
            "mcc match negate": {
              $cond: { if: { $eq: ["$mcc.not", true] }, then: true, else: "" },
            },
            "name match": { $ifNull: ["$name.eq", "$name.regex", "$name_in", ""] },
            "name match negate": {
              $cond: { if: { $eq: ["$name.not", true] }, then: true, else: "" },
            },
            "num merchants (should be 1)": { $sum: ["$numMerchants", "$numMergedIDMechants"] },
          },
        },
      },
    ];

    const merchantRules: Record<string, unknown>[] = [];
    const rulesMongo = await this.getRulesMongo();
    const cursor = await rulesMongo.getAggregationCursor(query);
    while (await cursor.hasNext()) {
      const doc = await cursor.next();
      if (!doc) {
        continue;
      }
      doc["rule id"] = fromMongoUUID(doc["rule id"]);
      doc["merchant id"] = fromMongoUUID(doc["merchant id"]);
      doc["enabled"] = doc["enabled"] ? "TRUE" : "FALSE";
      doc["weight"] = String(doc["weight"]);
      doc["mcc match"] = String(doc["mcc match"]);
      doc["name match"] = String(doc["name match"]);
      if (doc["mcc match negate"] === true) {
        doc["mcc match negate"] = "TRUE";
      } else if (doc["mcc match negate"] === false) {
        doc["mcc match negate"] = "FALSE";
      } else {
        doc["mcc match negate"] = "";
      }
      if (doc["name match negate"] === true) {
        doc["name match negate"] = "TRUE";
      } else if (doc["name match negate"] === false) {
        doc["name match negate"] = "FALSE";
      } else {
        doc["name match negate"] = "";
      }
      merchantRules.push(doc);
    }
    return merchantRules;
  }

  private async getMerchants(): Promise<Record<string, unknown>[]> {
    console.log(`Exporting merchants to: ${this.outputDirectory}`);

    /**
     * This aggregation retrieves the list of curated merchants in the format needed
     * to copy paste (without formatting) into the working copy in Excel (see README).
     * It is written so you can also copy/paste it to run in MongoDB Compass.
     */
    const query: Document[] = [
      {
        $match: {
          searchable: true,
        },
      },
      {
        $lookup: {
          from: "MerchantRule",
          localField: "_id",
          foreignField: "merchantID",
          as: "MerchantRuleByID",
        },
      },
      {
        $lookup: {
          from: "MerchantRule",
          localField: "mergedIDs",
          foreignField: "merchantID",
          as: "MerchantRuleByMergedID",
        },
      },
      {
        $sort: {
          name: 1,
        },
      },
      {
        // Use of $replaceRoot along with $ifNull...null ensures columns stay in the same order
        $replaceRoot: {
          newRoot: {
            name: "$name",
            mcc: "$mcc",
            bookingType: { $ifNull: ["$bookingType", null] },
            rename: "",
            mergeInto: "",
            keywords: {
              $toLower: {
                $reduce: {
                  input: "$keywords",
                  initialValue: "",
                  in: {
                    $concat: [
                      "$$value",
                      {
                        $cond: [
                          {
                            $eq: ["$$value", ""],
                          },
                          "",
                          ", ",
                        ],
                      },
                      "$$this",
                    ],
                  },
                },
              },
            },
            notes: { $ifNull: ["$notes", null] },
            hasTravelData: {
              $ne: [
                {
                  $ifNull: ["$airfare", "$hotel", "$vehicleRental", null],
                },
                null,
              ],
            },
            numberOfRulesByID: {
              $size: "$MerchantRuleByID",
            },
            numberOfRulesByMergedID: {
              $size: "$MerchantRuleByMergedID",
            },
          },
        },
      },
    ];

    const merchants: Record<string, unknown>[] = [];
    const mongo = await this.getMongo();
    const cursor = await mongo.getAggregationCursor(query);
    while (await cursor.hasNext()) {
      const doc = await cursor.next();
      if (!doc) {
        continue;
      }

      doc["hasTravelData"] = doc["hasTravelData"] ? "TRUE" : "FALSE";
      merchants.push(doc);
    }
    return merchants;
  }
}
