import _ from "lodash";
import type {
  ClientSession,
  Document,
  TransactionOptions,
  UpdateFilter,
  WithTransactionCallback,
} from "mongodb";

import type { IMerchantRule } from "@core/center-sdk";
import { Utils, type IContext } from "@core/common";
import {
  fromDate,
  fromMongoUUID,
  NoOrgDefaultTransformer,
  stringifyMongo,
  toDate,
  toMongoUUID,
  type MongoInstance,
  type MongoUUID,
  type MongoWrapper,
} from "@core/mongo";

import { merchantRuleCollection } from "./schema";

/**
 * These are the names of the properties reserved for the matching rules themselves
 */
const rulePropNames = ["name", "mcc"];

export class MerchantRuleTransformer extends NoOrgDefaultTransformer<IMerchantRule> {
  public static toMongoMergedIDs(IDs: string[]): MongoUUID[] {
    if (_.isEmpty(IDs)) {
      return [];
    }
    return IDs.map(toMongoUUID);
  }

  public static fromMongoMergedIDs(IDs: MongoUUID[]): string[] {
    if (_.isEmpty(IDs)) {
      return [];
    }
    return IDs.map(fromMongoUUID);
  }

  constructor(ctx: IContext) {
    super(ctx, "ID");
  }

  public toMongoDoc(obj: Partial<IMerchantRule>): Document {
    const etl: Document = {
      ...obj,
      // @ts-expect-error TS2345
      merchantID: toMongoUUID(obj.merchantID),
      createdDateTime: toDate(obj.createdDateTime) || new Date(),
      updatedDateTime: new Date(),
    };
    for (const propName of rulePropNames) {
      // Ensure rules get converted to lower case. There is no need for mixed case matches and
      // rule evaluations will be faster if we do it once on save rather than for every comparison.
      if (etl[propName]?.regex) {
        etl[propName].regex = new RegExp(etl[propName]?.regex.toLowerCase());
      } else if (etl[propName]?.eq) {
        etl[propName].eq = etl[propName]?.eq.toLowerCase();
      } else if (etl[propName]?.in) {
        etl[propName].in = etl[propName]?.in.map((s) => s.toLowerCase());
      }
    }

    return super.toMongoDoc(etl);
  }

  public fromMongoDoc(doc: Document): IMerchantRule | null {
    const etl = super.fromMongoDoc(doc);
    if (!etl) {
      return null;
    }
    // Apply conversions for specific/nested properties
    etl.merchantID = fromMongoUUID(etl.merchantID);
    // @ts-expect-error TS2322
    etl.createdDateTime = fromDate(doc.createdDateTime);
    // @ts-expect-error TS2322
    etl.updatedDateTime = fromDate(doc.updatedDateTime);
    for (const propName of rulePropNames) {
      if (etl[propName]?.regex) {
        etl[propName].regex = etl[propName]?.regex.source;
      }
    }
    return etl;
  }
}

export class MongoMerchantRule {
  // @ts-expect-error TS2564
  private wrapper: MongoWrapper<IMerchantRule>;

  constructor(private ctx: IContext) {}

  /**
   * This provides access to the "raw" wrapper instance.
   */
  public async getWrapper(): Promise<MongoWrapper<IMerchantRule>> {
    if (!this.ctx?.params?.MongoInstance) {
      throw new Error("MongoInstance instance was not initialized on ctx");
    }
    const instance: MongoInstance = this.ctx.params.MongoInstance;
    if (!this.wrapper) {
      this.wrapper = await instance.getWrapper<IMerchantRule>(
        merchantRuleCollection.name,
        new MerchantRuleTransformer(this.ctx),
      );
    }
    return this.wrapper;
  }

  public async startSession(): Promise<ClientSession> {
    return await this.wrapper.startSession();
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public async withTransaction<T = any>(
    fn: WithTransactionCallback<T>,
    options?: TransactionOptions,
  ): Promise<T> {
    const wrapper = await this.getWrapper();
    return await wrapper.withTransaction<T>(fn, options);
  }

  public async getAllMerchantRules(limit?: number): Promise<IMerchantRule[]> {
    const wrapper = await this.getWrapper();
    return wrapper.findArray({}, { limit });
  }

  public async getMerchantRuleByID(ruleID: string): Promise<IMerchantRule | null> {
    const wrapper = await this.getWrapper();
    return wrapper.findByID(ruleID);
  }

  public async getMerchantRulesByMerchantID(merchantID: string): Promise<IMerchantRule[]> {
    const wrapper = await this.getWrapper();
    return wrapper.findArray({ merchantID: toMongoUUID(merchantID) }, {});
  }

  public async createMerchantRule(rule: IMerchantRule): Promise<IMerchantRule> {
    if (!rule.ID) {
      rule.ID = Utils.newID();
    }

    const wrapper = await this.getWrapper();
    return wrapper.insert(rule);
  }

  public async upsertMerchantRule(rule: IMerchantRule): Promise<IMerchantRule> {
    if (!rule.ID) {
      throw new Error(
        "MerchantRule must have an ID. Call createMerchantRule() if this is a brand new MerchantRule.",
      );
    }

    const wrapper = await this.getWrapper();
    return wrapper.upsert(rule);
  }

  public async updateMerchantRule(
    ruleID: string,
    update: UpdateFilter<Document>,
  ): Promise<IMerchantRule> {
    const wrapper = await this.getWrapper();

    // Update the last-updated timestamp
    if (!update.$set) {
      update.$set = {} as Document;
    }
    update.$set.updatedDateTime = new Date();
    // updatedDateTime: new Date(),
    await wrapper.updateByID(ruleID, update);
    // Return the merchant with all updates applied
    // @ts-expect-error TS2322
    return this.getMerchantRuleByID(ruleID);
  }

  /**
   * Evaluates name and MCC against the rules in the database and returns a list of rules.
   * It is expected that the caller will evaluate the results to select the "winning" rule, and
   * log metrics for each rule that was matched.
   */
  public async evaluateRules(merchant: {
    mcc: string | null | undefined;
    name: string;
  }): Promise<IMerchantRule[]> {
    // Rules are all stored in lowercase, so ensure we will match
    merchant.name = merchant.name.toLowerCase();
    // This builds a rather messy key that evaluates the passed-in name and MCC against the rules stored
    // in the collection. For a bit more history, see https://centerid.atlassian.net/browse/TRAV-1891
    const propEvaluations: Document[] = [];
    for (const prop of rulePropNames) {
      const propKey = "$" + prop;
      const regexKey = propKey + ".regex";
      const eqKey = propKey + ".eq";
      const inKey = propKey + ".in";
      const notKey = propKey + ".not";
      propEvaluations.push({
        $cond: {
          if: {
            // If this rule has the named property
            $and: [propKey],
          },
          then: {
            $cond: {
              if: {
                $switch: {
                  branches: [
                    // if it has *.regex
                    {
                      case: { $and: [regexKey] },
                      then: {
                        $regexMatch: {
                          input: merchant[prop],
                          regex: regexKey,
                        },
                      },
                    },
                    // if it has *.eq
                    {
                      case: { $and: [eqKey] },
                      then: { $eq: [eqKey, merchant[prop]] },
                    },
                    // if it has *.in (array)
                    {
                      case: { $and: [inKey] },
                      then: { $in: [merchant[prop], inKey] },
                    },
                  ],
                  default: notKey, // invalid rules always fail to match; a bit of boolean magic to counteract "not"
                },
              },
              // use the *.not property to invert the match so we can support e.g. "not regex"
              then: { $not: [notKey] },
              else: { $and: [notKey] },
            },
          },
          else: true,
        },
      });
    }
    const query = {
      enabled: true,
      $expr: {
        $and: propEvaluations,
      },
    };

    const wrapper = await this.getWrapper();
    this.ctx.logger.verbose("matching merchant rules", { query: stringifyMongo(query) });
    return await wrapper.findArray(query, { sort: { weight: "desc" } });
  }

  /** soft delete a rule */
  public async deleteMerchantRule(ruleID: string): Promise<void> {
    const wrapper = await this.getWrapper();
    await wrapper.deleteByID(ruleID);
  }

  public async deleteAllMerchantRules(): Promise<void> {
    if (!this.ctx?.params?.IsUnitTest) {
      throw new Error("This method only works in unit tests");
    }
    const wrapper = await this.getWrapper();
    await wrapper.hardDeleteAll();
  }
}
