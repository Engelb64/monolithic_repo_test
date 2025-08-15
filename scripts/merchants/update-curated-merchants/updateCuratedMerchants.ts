import { error, log } from "console";
import * as fs from "fs";
import * as _ from "lodash";
import type { Db } from "mongodb";

import type { IMerchant, IMerchantRule } from "@core/center-sdk";
import { CIDError, Utils, type IContext } from "@core/common";
import { MongoInstance, stringifyMongo, toMongoUUID, type IDatabaseCreate } from "@core/mongo";

import { MerchantTransformer, MongoMerchant } from "../../../apps/merchants/src/MongoMerchant";
import { MongoMerchantRule } from "../../../apps/merchants/src/MongoMerchantRule";
import { merchantCollection, merchantRuleCollection } from "../../../apps/merchants/src/schema";
import { getXLSXData } from "./helpers";

export class UpdateCuratedMerchants {
  private merchantMongo: MongoMerchant | undefined;
  private merchantRulesMongo: MongoMerchantRule | undefined;
  public numMigrated = 0;

  public constructor(
    private ctx: IContext,
    private dbName: string,
    private input: string,
  ) {}

  public async createDatabase(): Promise<Db> {
    const collections = [merchantCollection, merchantRuleCollection];

    if (!(await MongoInstance.databaseExists(this.ctx, this.dbName))) {
      const params: IDatabaseCreate = {
        name: this.dbName,
        collections,
      };
      // This also creates the collection, so we can just return here.
      console.info(`Trying to create database ${this.dbName}`);
      return MongoInstance.createDatabase(this.ctx, params, false);
    }
    console.info(`Database ${this.dbName} already exists`);

    // We don't want to forcibly destroy the existing db _or_ collections if they exist,
    // so we need to manually implement some of the code that lives in createDatabase().
    const mongo = new MongoInstance(this.ctx, this.dbName);
    for (const collection of collections) {
      if (await mongo.collectionExists(collection.name)) {
        console.info(`Collection ${collection.name} already exists`);
      } else {
        console.info(`Trying to create collection ${collection.name}`);
        await mongo.createCollection(collection, false);
      }
    }
    return mongo.getDb();
  }

  private getMongoMerchant(): MongoMerchant {
    if (!this.merchantMongo) {
      this.merchantMongo = new MongoMerchant(this.ctx);
    }
    return this.merchantMongo;
  }

  private getMongoMerchantRule(): MongoMerchantRule {
    if (!this.merchantRulesMongo) {
      this.merchantRulesMongo = new MongoMerchantRule(this.ctx);
    }
    return this.merchantRulesMongo;
  }

  private getXLSXSheet(sheetName: string): any {
    log("Loading curated merchants...");
    if (!fs.existsSync(this.input)) {
      throw new Error(
        `Cannot read contents of ${this.input}. Please follow instructions in README.`,
      );
    }
    return getXLSXData(this.input, sheetName);
  }

  private async updateMerchants(): Promise<void> {
    log("Loading curated merchants...");
    const curatedMerchants = this.getXLSXSheet("Merchants");

    // Process the merchants out in to the list of actions to be taken
    const merchantsToMerge: any[] = [];
    const merchantsToUpdate: any[] = [];
    const merchantsToMakeNotSearchable: any[] = [];
    const seenMerchants = new Set<string>();
    for (const row of curatedMerchants) {
      // Clean up anything Excel detected as a number
      for (const [key, value] of Object.entries(row)) {
        row[key] = value?.toString().trim();
      }
      row["keywords"] = (row["keywords"] || "").toLowerCase();

      if (row["name"]) {
        if (seenMerchants.has(row["name"].toLowerCase())) {
          throw new CIDError(`Duplicate merchant name: ${row["name"]}`);
        }
        seenMerchants.add(row["name"].toLowerCase());
      }
      if (row["rename"] && seenMerchants.has(row["rename"].toLowerCase())) {
        throw new CIDError(
          `Attempt to rename merchant over existing curated: ${row["rename"]}. Should this be a mergeInto?`,
        );
      }

      // Sort rows into the appropriate operation
      if (row["rename"]?.match(/\bdelete\b/i) != null) {
        merchantsToMakeNotSearchable.push(row);
      } else if (row.mergeInto) {
        merchantsToMerge.push(row);
      } else {
        // Any remaining are either "update" or "create"
        merchantsToUpdate.push(row);
      }
    }

    const mongoMerchant = this.getMongoMerchant();
    let numProcessed = 0;
    let numMerged = 0;
    const merchantsToDelete: IMerchant[] = [];

    // Do everything in a single transaction (sadly, only a facade of safety because transactions are currently broken)
    await mongoMerchant.withTransaction(async (_session) => {
      // First pass to make remove requested merchants from the curated list
      for (const curatedMerchant of merchantsToMakeNotSearchable) {
        try {
          if (curatedMerchant["rename"].toLowerCase() != "delete") {
            // This is an attempt to catch cases where the user types "delete me" or some other variant
            // that might mean they want it deleted, but we can't be entirely sure. Maybe there is a real
            // merchant named "Cafe Delete" in which case we'll need to adjust this check accordingly.
            throw new CIDError("Typo in request to remove a curated merchant?");
          }
          numProcessed++;
          const merchant = await mongoMerchant.getMerchantByNameOrKeywords(curatedMerchant["name"]);
          if (merchant) {
            await mongoMerchant.updateMerchant(merchant.ID, { $set: { searchable: false } });
          }
        } catch (e) {
          log(JSON.stringify(CIDError.exposeErrorProperties(e), null, 2));
          log(JSON.stringify({ curatedMerchant }, null, 2));
          throw e;
        }
      }

      // Next pass will update, rename, and/or create
      for (const curatedMerchant of merchantsToUpdate) {
        try {
          // Sanity check
          if (curatedMerchant.mergeInto) {
            throw new CIDError("Cannot use both rename and mergeInto");
          }

          // We'll have a few different ways to look up the merchat
          let merchant: IMerchant | null;
          let curatedMerchantName: string | undefined;

          // There are a few rows of new merchants with no name value.
          if (curatedMerchant["name"]) {
            // Prefer the "name" name
            merchant = await mongoMerchant.getMerchantByNameOrKeywords(curatedMerchant["name"]);

            // Otherwise, fall back to the rename name column
            if (
              !merchant &&
              !!curatedMerchant["rename"] &&
              curatedMerchant["rename"]?.toLowerCase() !== curatedMerchant["name"]?.toLowerCase()
            ) {
              curatedMerchantName = curatedMerchant["rename"];
              merchant = await mongoMerchant.getMerchantByNameOrKeywords(curatedMerchant["rename"]);
            }
          } else {
            if (!curatedMerchant["rename"]) {
              throw new Error(
                `Merchant row with no name values: ${JSON.stringify(curatedMerchant)}`,
              );
            }
            curatedMerchant["name"] = curatedMerchant["rename"];
            // Given that there are some keywords that will match these new merchants, we need to search solely by name
            merchant = await mongoMerchant.getMerchantByName(curatedMerchant["name"]);
          }
          if (!curatedMerchantName) {
            curatedMerchantName = curatedMerchant["name"]!;
          }
          const mcc = curatedMerchant["mcc"]?.toString() || null;

          if (merchant) {
            // name either in keywords or name
            numProcessed++;
            const updates = {};
            const idToUpdate = merchant.ID;

            let keywords = new Set([
              ...(curatedMerchant["keywords"] || "")
                .trim()
                .toLowerCase()
                .split(/\s*,\s*/g),
              ...merchant.keywords,
            ]);

            if (!merchant["searchable"]) {
              // Curated merchants should all be searchable
              updates["searchable"] = true;
            }
            if (mcc !== merchant["mcc"]) {
              updates["mcc"] = mcc;
            }
            if (!!curatedMerchant["rename"] && curatedMerchant["rename"] !== merchant.name) {
              updates["name"] = curatedMerchant["rename"];
              keywords.add(curatedMerchant["name"]);
            }
            if (
              !!curatedMerchant["bookingType"] &&
              curatedMerchant["bookingType"] !== merchant["bookingType"]
            ) {
              updates["bookingType"] = curatedMerchant["bookingType"];
            }

            if (
              !!curatedMerchant["name"] &&
              !!updates["name"] &&
              updates["name"].toLowerCase() != curatedMerchant["name"].toLowerCase()
            ) {
              // Look for a duplicate merchant under the original name. This might be a true duplicate, an old
              // version sitting around, or (which is why we check the ID below) the same merchant that for some
              // reason landed us into this block.
              const merchantDuplicate = await mongoMerchant.getMerchantByName(
                curatedMerchant["rename"],
              );
              if (!!merchantDuplicate && merchantDuplicate?.ID != merchant.ID) {
                merchantsToDelete.push(merchantDuplicate);

                // Merge any ids/keywords into the merchant to be updated, too
                keywords.add(curatedMerchant["name"]);
                if (merchantDuplicate.keywords?.length > 0) {
                  merchantDuplicate.keywords.forEach((k) => keywords.add(k));
                }
                updates["mergedIDs"] = [
                  ...new Set([
                    ...(merchant.mergedIDs || []),
                    ...(merchantDuplicate.mergedIDs ?? []),
                    merchantDuplicate.ID,
                  ]),
                ];

                // rename merchant that has name from rename column, so there's no duplicates
                // don't hard delete so the rules can be verified
                await mongoMerchant.updateMerchant(merchantDuplicate.ID, {
                  $set: {
                    searchable: false,
                    name: [...merchantDuplicate.name, "_DELETE"],
                  },
                });
              }
            }
            // Ensure keywords have all been mapped to lowercase, and re-processed through the set for uniqueness
            keywords.delete("");
            keywords.delete(null);
            keywords = new Set([...keywords].map((e) => e.toLowerCase()));
            if (updates["name"]) {
              keywords.delete(updates["name"].toLowerCase());
            }
            updates["keywords"] = [...keywords].sort();
            if (_.isEqual(updates["keywords"], merchant.keywords)) {
              delete updates["keywords"];
            }

            if (updates["mergedIDs"]) {
              updates["mergedIDs"] = MerchantTransformer.toMongoMergedIDs(updates["mergedIDs"]);
            }

            // Updates always at least sets keywords…
            if (_.isEmpty(updates)) {
              log(` No changes for merchant ${merchant["name"]}`);
            } else {
              log(
                ` Updating merchant ${merchant["name"]} with updates: ${stringifyMongo(updates)}`,
              );
              await mongoMerchant.updateMerchant(idToUpdate, { $set: updates });
            }
          } else {
            numProcessed++;
            if (!curatedMerchantName) {
              // Typescript thinks curatedMerchantName might still be able to be undefined. Added just in case.
              throw new Error(
                `failed to set curatedMerchantName for ${JSON.stringify(curatedMerchant)}`,
              );
            }
            merchant = {
              ID: Utils.newID(),
              name: curatedMerchantName,
              mcc,
              searchable: true,
              notes: "",
              keywords: curatedMerchant["Keywords"]
                ? ([...new Set(curatedMerchant["Keywords"].split(/\s*,\s*/g))].sort() as string[])
                : [],
              mergedIDs: [],
            };
            if (curatedMerchant["bookingType"]) {
              merchant!["bookingType"] = curatedMerchant["bookingType"];
            }

            log(` Creating missing curated merchant: ${merchant!["name"]}`);
            merchant = await mongoMerchant.createMerchantIfMissing(merchant!);
          }
        } catch (e) {
          log(JSON.stringify(CIDError.exposeErrorProperties(e), null, 2));
          log(JSON.stringify({ curatedMerchant }, null, 2));
          throw e;
        }
      }

      // merging merchants only
      for (const curatedMerchant of merchantsToMerge) {
        try {
          // Sanity checks
          if (curatedMerchant.rename) {
            throw new CIDError("Cannot use both rename and mergeInto");
          }
          if (curatedMerchant["name"].toLowerCase() == curatedMerchant["mergeInto"].toLowerCase()) {
            throw new CIDError("Can't merge a merchant with itself");
          }

          // searching merchant via name only name without using keywords
          const merchantToMerge = await mongoMerchant.getMerchantByName(curatedMerchant["name"]);
          if (!merchantToMerge) {
            error(
              ` Can't merge merchant with name ${curatedMerchant["name"]}: doesn't exist in DB. Already merged?`,
            );
            continue;
          }
          const merchantToUpdate = await mongoMerchant.getMerchantByName(
            curatedMerchant["mergeInto"],
          );
          if (!merchantToUpdate) {
            throw new Error(
              `\n***Cannot merge ${curatedMerchant["name"]}. No merchant exists with name ${curatedMerchant["mergeInto"]} from mergeInto***`,
            );
          }

          numMerged++;
          const updates = {};
          let keywords = new Set([
            ...(curatedMerchant["Keywords"] || "").trim().split(/\s*,\s*/g),
            ...merchantToMerge.keywords,
            ...merchantToUpdate.keywords,
          ]);
          keywords.add(merchantToMerge["name"]);
          keywords = new Set([...keywords].map((e) => e.toLowerCase()));
          keywords.delete(merchantToUpdate["name"].toLowerCase());
          updates["keywords"] = [...keywords];

          updates["mergedIDs"] = [
            ...new Set([
              ...(merchantToMerge.mergedIDs || []),
              ...(merchantToUpdate.mergedIDs || []),
              merchantToMerge.ID,
            ]),
          ];
          if (updates["mergedIDs"]) {
            updates["mergedIDs"] = MerchantTransformer.toMongoMergedIDs(updates["mergedIDs"]);
          }
          if (!merchantToUpdate["searchable"]) {
            updates["searchable"] = true;
          }
          if (curatedMerchant["bookingType"]) {
            if (curatedMerchant["bookingType"] !== merchantToUpdate["bookingType"]) {
              updates["bookingType"] = curatedMerchant["bookingType"];
            }
            if (
              !!merchantToMerge[curatedMerchant["bookingType"]] &&
              !merchantToUpdate[curatedMerchant["bookingType"]]
            ) {
              updates[curatedMerchant["bookingType"]] =
                merchantToMerge[curatedMerchant["bookingType"]];
            }
          }

          // hard deleting merchant, so it doesn't affect the next run of renaming/updating
          const rawWrapper = await mongoMerchant.getWrapper();
          await rawWrapper.hardDeleteByID(merchantToMerge.ID);

          log(`Merging merchant ${curatedMerchant["name"]} into ${merchantToUpdate.name}`);
          await mongoMerchant.updateMerchant(merchantToUpdate.ID, { $set: updates });
        } catch (e) {
          log(JSON.stringify(CIDError.exposeErrorProperties(e), null, 2));
          log(JSON.stringify({ curatedMerchant }, null, 2));
          throw e;
        }
      }
    });

    log(`\nmerged: ${numMerged} and processed: ${numProcessed} out of ${curatedMerchants.length}`);
    log(`found duplicate ${merchantsToDelete.length} merchants that should be deleted with IDs:`);
    merchantsToDelete.map((e) => log(` merchant ${e.name} with id ${e.ID}`));
  }

  private async updateMerchantRules(): Promise<void> {
    log("Loading merchant rules...");
    const rules = this.getXLSXSheet("Merchant Rules");

    const mongoMerchant = this.getMongoMerchant();
    const mongoMerchantRule = this.getMongoMerchantRule();

    // Do everything in a single transaction (sadly, only a facade of safety because transactions are currently broken)
    await mongoMerchant.withTransaction(async (_session) => {
      // First, disable all existing rules so only the ones in the spreadsheet remain enabled at the end
      const wrapper = await mongoMerchantRule.getWrapper();
      await wrapper.updateMany({}, { $set: { enabled: false } });

      // Lots of duplicate mechants, so use a hash as a cache, and a couple helper methods to consolidate handling.
      const merchants: Record<string, IMerchant> = {};
      const getMerchant = async (name: string, rule: any): Promise<IMerchant> => {
        const lowerName = name.toLowerCase();
        if (!merchants[lowerName]) {
          try {
            const merchant = await mongoMerchant.getMerchantByNameOrKeywords(name); // rule merchants don't need to be searchable
            if (!merchant) {
              throw new CIDError(`Can't find merchant for: ${name}`);
            }
            merchants[lowerName] = merchant;
            merchants[merchant.ID] = merchant;
          } catch (err) {
            // eslint-disable-next-line @typescript-eslint/restrict-template-expressions
            throw new CIDError(`${err} (rule: ${rule["description"]})`, {
              cause: err,
              details: { rule },
            });
          }
        }
        return merchants[lowerName]!;
      };
      const getMerchantByID = async (id: string, rule: any): Promise<IMerchant> => {
        if (!merchants[id]) {
          try {
            const merchant = await mongoMerchant.getMerchantByID(id);
            if (!merchant) {
              throw new CIDError(`Can't find merchant for: id ${id}`);
            }
            merchants[id] = merchant;
            merchants[merchant.name.toLowerCase()] = merchant;
          } catch (err) {
            // eslint-disable-next-line @typescript-eslint/restrict-template-expressions
            throw new CIDError(`${err} (rule: ${rule["description"]})`, {
              cause: err,
              details: { rule },
            });
          }
        }
        return merchants[id]!;
      };

      // Keep track of errors so we can report them in bulk at the end
      const errors: any[] = [];

      // Process incoming rules into the correct type data
      for (const rule of rules) {
        try {
          // Clean up anything Excel detected as a number
          for (const [key, value] of Object.entries(rule)) {
            rule[key] = value?.toString().trim();
          }
          // Convert various properties to the correct type
          rule["enabled"] = _.isEmpty(rule["enabled"]) ? true : Utils.asBool(rule["enabled"]);
          rule["weight"] = _.isEmpty(rule["weight"]) ? 1 : Number.parseFloat(rule["weight"]);
          for (const negate of ["mcc match negate", "name match negate"]) {
            rule[negate] = _.isEmpty(rule[negate]) ? false : Utils.asBool(rule[negate]);
          }
          for (const match of ["name match", "mcc match"]) {
            if (_.isEmpty(rule[match])) {
              continue;
            }
            if (rule[match].startsWith("[")) {
              if (!rule[match].endsWith("]")) {
                throw new CIDError(`Malformed ${match} missing closing bracket`, {
                  details: { rule },
                });
              }
              rule[match] = {
                not: rule[`${match} negate`],
                in: rule[match].toLowerCase().split(/\s*,\s*/g),
              };
            } else if (rule[match].startsWith("/")) {
              if (!rule[match].endsWith("/")) {
                throw new CIDError(`Malformed ${match} missing final regex slash character`, {
                  details: { rule },
                });
              }
              rule[match] = {
                not: rule[`${match} negate`],
                regex: rule[match].slice(1, -1).toLowerCase(),
              };
            } else {
              rule[match] = {
                not: rule[`${match} negate`],
                eq: rule[match].toLowerCase(),
              };
            }
          }

          // We'll use a couple ways to load the merchant
          let merchant: IMerchant;
          let existingRule: IMerchantRule | null = null;
          // Update merchant names for existing rules (they're possibly out of sync)
          if (rule["rule id"]) {
            existingRule = await mongoMerchantRule.getMerchantRuleByID(rule["rule id"]);
            if (existingRule) {
              merchant = await getMerchantByID(existingRule.merchantID, rule);
            } else {
              // throw new CIDError(`Can't find existing rule: ${rule['rule id']} - ${rule['description']}`, {details: {rule}});
              // error(`Can't find existing rule: ${rule['rule id']} - ${rule['description']}`, {rule});
              merchant = await getMerchant(rule["merchant name"], rule);
              if (!merchant) {
                throw new CIDError(
                  `Can't find existing rule or merchant to recreate it: ${rule["rule id"]} - ${rule["description"]}`,
                  { details: { rule } },
                );
              }
              console.warn(
                ` Can't find existing rule: ${rule["rule id"]} - ${rule["description"]}. Will attempt to re-create.`,
              );
              // rule['rule id'] = null;
            }
          } else {
            merchant = await getMerchant(rule["merchant name"], rule);
          }

          // Double-check that we aren't re-creating a rule from a previous run
          if (!existingRule) {
            const query = {
              merchantID: toMongoUUID(merchant.ID),
              "mcc.not": rule["mcc match"]?.["not"],
              "mcc.eq": rule["mcc match"]?.["eq"],
              "mcc.in": rule["mcc match"]?.["in"], // fixme for array match?
              "mcc.regex": rule["mcc match"]?.["regex"]
                ? new RegExp(rule["mcc match"]["regex"])
                : undefined,
              "name.not": rule["name match"]?.["not"],
              "name.in": rule["name match"]?.["in"], // fixme for array match?
              "name.regex": rule["name match"]?.["regex"]
                ? new RegExp(rule["name match"]["regex"])
                : undefined,
            };
            existingRule = await wrapper.findOne(query);
            if (existingRule) {
              // This is likely completely identical and could be skipped, but best to upsert it in case enabled or weight change.
              rule["rule id"] = existingRule.ID;
            }
          }

          const newRule: IMerchantRule = {
            ID: rule["rule id"] || Utils.newID(),
            merchantID: merchant.ID, // Ensure the most up to date merchant ID (catches a few that have been merged)
            /** human-readable description, likely imported from original rules */
            description: rule["description"] || `rule for ${merchant.name}`,
            enabled: rule["enabled"],
            weight: rule["weight"],
            name: rule["name match"],
            mcc: rule["mcc match"],
            createdDateTime: existingRule?.createdDateTime,
          };

          log("upsert rule:", newRule);
          await mongoMerchantRule.upsertMerchantRule(newRule);
        } catch (err) {
          const exposedErr = CIDError.exposeErrorProperties(err);
          error(JSON.stringify(exposedErr, null, 2));
          errors.push(exposedErr);
        }
      }
      if (errors.length > 0) {
        error(
          JSON.stringify(
            errors.map((e) => e.message),
            null,
            2,
          ),
        );
        throw new CIDError("Errors processing merchant rules");
      }
    });
  }

  public async updateCuratedMerchantsAndRules(): Promise<void> {
    log("Updating curated merchants");
    await this.updateMerchants();
    log("Updating curated merchant rules");
    await this.updateMerchantRules();
  }
}
