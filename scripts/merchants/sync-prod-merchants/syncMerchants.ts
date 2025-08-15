import { log } from "console";
import * as _ from "lodash";
import type { Db, OptionalId, UnorderedBulkOperation } from "mongodb";

import type { IMerchant } from "@core/center-sdk";
import { CIDError, Config, type IContext } from "@core/common";
import { MongoInstance, type IDatabaseCreate } from "@core/mongo";

import { MongoMerchant } from "../../../apps/merchants/src/MongoMerchant";
import { MongoMerchantRule } from "../../../apps/merchants/src/MongoMerchantRule";
import { merchantCollection, merchantRuleCollection } from "../../../apps/merchants/src/schema";
import { SecondaryMongoInstance } from "./helpers";

/**
 * Syncs curated merchants and rules from production to local/dev/stage.
 */
export class SyncProdMerchants {
  private mongo: MongoMerchant | undefined;
  private rulesMongo: MongoMerchantRule | undefined;
  private prodMongo: MongoMerchant | undefined;
  private prodRulesMongo: MongoMerchantRule | undefined;

  public numMigrated = 0;

  public constructor(
    private ctx: IContext,
    private dbName: string,
  ) {}

  public async syncProdMerchants(): Promise<void> {
    // "local-prod" request also sets env to prod, so double check dbName, too.
    if (this.ctx.env == "prod" && this.dbName == "Center") {
      throw new CIDError("This script is not meant to be run against production");
    }

    try {
      // Ensure the target database/collections exist
      await this.createDatabase();
      // Sync!
      await this.syncMerchants();
      await this.syncRules();
    } finally {
      log("Closing secondary (prod) Mongo connection");
      await SecondaryMongoInstance.close();
    }
  }

  public async createDatabase(): Promise<Db> {
    const collections = [merchantCollection, merchantRuleCollection];

    if (!(await MongoInstance.databaseExists(this.ctx, this.dbName))) {
      const params: IDatabaseCreate = {
        name: this.dbName,
        collections,
      };
      // This also creates the collection, so we can just return here.
      log(`Trying to create database ${this.dbName}`);
      return MongoInstance.createDatabase(this.ctx, params, false);
    }

    log(`Database ${this.dbName} already exists`);

    // We don't want to forcibly destroy the existing db _or_ collections if they exist,
    // so we need to manually implement some of the code that lives in createDatabase().
    const mongo = new MongoInstance(this.ctx, this.dbName);
    for (const collection of collections) {
      if (await mongo.collectionExists(collection.name)) {
        log(`Collection ${collection.name} already exists`);
      } else {
        log(`Trying to create collection ${collection.name}`);
        await mongo.createCollection(collection, false);
      }
    }
    return mongo.getDb();
  }

  private async getMongo(): Promise<MongoMerchant> {
    if (!this.mongo) {
      // Use a copy of this.ctx so we can eventually toggle isUnitTest to true so we can use "delete all"
      const overrideCtx = _.cloneDeep(this.ctx);
      overrideCtx.params!.IsUnitTest = false;
      overrideCtx.params!.MongoInstance.setCtx(overrideCtx);
      this.mongo = new MongoMerchant(overrideCtx);
      await this.mongo.getWrapper(); // force the connection to run getConfig() so we can put isUnitTest back
      overrideCtx.params!.IsUnitTest = true;
    }
    return this.mongo;
  }

  private async getRulesMongo(): Promise<MongoMerchantRule> {
    if (!this.rulesMongo) {
      // Use a copy of this.ctx so we can eventually toggle isUnitTest to true so we can use "delete all"
      const overrideCtx = _.cloneDeep(this.ctx);
      overrideCtx.params!.IsUnitTest = false; //
      overrideCtx.params!.MongoInstance.setCtx(overrideCtx);
      this.rulesMongo = new MongoMerchantRule(overrideCtx);
      const mongo = await this.getMongo();
      await mongo.getWrapper(); // force the connection to run getConfig() so we can put isUnitTest back

      overrideCtx.params!.IsUnitTest = true;
    }
    return this.rulesMongo;
  }

  private async getProdMongo(): Promise<MongoMerchant> {
    if (!this.prodMongo) {
      // Let's grab both prodMongo and prodRulesMongo at the same time because we have to do
      // all of the workarounds with SecondaryMongoInstance and un-doing the config mocks.
      // We will always need both of these instances eventually.

      // @ts-expect-error TS2341 (overrule private property)
      const mockBackup = Config.mocks["mongodb"];
      // @ts-expect-error TS2341 (overrule private property)
      delete Config.mocks["mongodb"];

      const prodCtx = _.cloneDeep(this.ctx);
      prodCtx.env = "prod";
      prodCtx.params!.IsUnitTest = false; // Can't be in unit test mode and getConfig
      prodCtx.params!.MongoInstance = new SecondaryMongoInstance(prodCtx, "Center");
      prodCtx.params!.MongoInstance.setCtx(prodCtx);
      this.prodRulesMongo = new MongoMerchantRule(prodCtx);
      this.prodMongo = new MongoMerchant(prodCtx);

      // Load the wrappers to force a connection to mongodb and cache the client
      await this.prodMongo.getWrapper();
      await this.prodRulesMongo.getWrapper();

      // Restore (if necessary)
      if (mockBackup) {
        Config.mockKey(this.ctx, "mongodb", mockBackup);
      }
    }
    return this.prodMongo;
  }

  private async getProdRulesMongo(): Promise<MongoMerchantRule> {
    if (!this.prodRulesMongo) {
      await this.getProdMongo();
      if (!this.prodRulesMongo) {
        throw new Error("getProdMongo failed to also initialize getProdRulesMongo!");
      }
    }
    return this.prodRulesMongo;
  }

  private async syncRules(): Promise<void> {
    const rulesMongo = await this.getRulesMongo();
    const prodRules = await this.getProdRulesMongo();

    const allProdRules = await prodRules.getAllMerchantRules();
    if (!allProdRules?.length) {
      throw new CIDError("Can't find prod rules!");
    }

    let numOperations = 0;
    await rulesMongo.withTransaction(async () => {
      // Delete all existing rules
      log(`deleting rules in ${this.dbName}`);

      await rulesMongo.deleteAllMerchantRules();

      const wrapper = await rulesMongo.getWrapper();
      const collection = await wrapper.getCollection();

      // Use bulk operations to speed this up a bit.
      const bulk: UnorderedBulkOperation = collection.initializeUnorderedBulkOp();

      // Since we just sync'd the prod merchants, we can just copy the rules over because the IDs will all match
      for (const rule of allProdRules) {
        const doc = wrapper.transform.toMongoDoc(rule) as OptionalId<Document>;
        bulk.insert(doc);
        numOperations++;
        // log("adding prod rule: ", JSON.stringify(rule));
      }

      await bulk.execute();
      log(`Sync complete: ${numOperations} rules sync'd from prod.`);
    });
  }

  private async syncMerchants(): Promise<void> {
    const mongo = await this.getMongo();

    const prodMongo = await this.getProdMongo();

    const merchantCursor = await prodMongo.getAllMerchants(
      true, // only searchable merchants
    );

    let numOperations = 0;
    await mongo.withTransaction(async () => {
      const wrapper = await mongo.getWrapper();
      const collection = await wrapper.getCollection();

      // Mark existing merchants as not-searchable
      log(`marking existing merchants in ${this.dbName} as not-searchable`);
      await wrapper.updateMany({ searchable: true }, { $set: { searchable: false } });

      // Use bulk operations to speed this up a bit.
      // There aren't so many curated merchants (for now) that we need to worry about
      // breaking this up into batches, either.
      const bulk: UnorderedBulkOperation = collection.initializeUnorderedBulkOp();

      // Since we just sync'd the prod merchants, we can just copy the rules over because the IDs will all match
      for await (const merchant of merchantCursor) {
        // We need to look for an existing merchant both by name and id, and then hard delete it
        // so the sync can re-create it with the correct name case, keywords, travel data, etc.
        // The method below also ensures that we sync any existing mergedIDs so we don't break
        // links in dev/stage data.

        const deleteExistingMerchant = async (
          existingMerchant: IMerchant | null,
        ): Promise<void> => {
          if (!existingMerchant) {
            return;
          }
          // Sync all of the mergedIDs
          const mergedIDs = new Set(merchant.mergedIDs || []);
          mergedIDs.add(existingMerchant.ID);
          if (existingMerchant.mergedIDs?.length) {
            for (const id of existingMerchant.mergedIDs) {
              mergedIDs.add(id);
            }
          }
          mergedIDs.delete(merchant.ID);
          merchant.mergedIDs = [...mergedIDs];
          // Hard-delete the existing merchant
          try {
            await mongo.deleteMerchant(existingMerchant.ID);
          } catch (error) {
            // We don't want this to block operation. It could just be a delay in event propagation on the server.
            log("Error deleting existing merchant", { error, existingMerchant });
          }
        };

        await deleteExistingMerchant(await mongo.getMerchantByName(merchant.name));
        await deleteExistingMerchant(await mongo.getMerchantByID(merchant.ID));

        // Now we can add the sync merchant to the bulk operation.
        const doc = wrapper.transform.toMongoDoc(merchant) as OptionalId<Document>;
        bulk.insert(doc);
        numOperations++;
        log("syncing prod merchant: ", JSON.stringify(merchant));
      }

      await bulk.execute();
      log(`Sync complete: ${numOperations} merchants sync'd from prod.`);
    });
  }
}
