import _ from "lodash";
import * as MongoPaging from "mongo-cursor-pagination";
import type { Document } from "mongodb";

import type { IContext } from "@core/common";
import {
  DefaultTransformer,
  MongoInstance,
  revertToStringID,
  toMongoUUID,
  transformToMongoID,
  type ComplexMUUID,
  type MongoWrapper,
} from "@core/mongo";

import type { ICostCenter } from "../Types";
import type {
  AddUserInput,
  GetCostCentersByTmcIdsInput,
  GetCostCentersForUserInput,
  GetCostCentersInput,
  GetPaginatedCostCentersInput,
  IsCostCenterExistsInput,
  RemoveUserInput,
  UpdateCostCenterInput,
  UpdateCostCenterIntegrationInfoInput,
  UpdateCostCentersForSpenderInput,
  UpdateCostCenterSpendersInput,
} from "./types";

MongoPaging.config.MAX_LIMIT = 1000;

export class CostCentersTransformer extends DefaultTransformer<ICostCenter> {
  constructor(ctx: IContext, orgID: string) {
    super(ctx, "ID", orgID);
  }

  public toMongoDoc(obj: Partial<ICostCenter>): Document {
    const etl: Document = {
      ...obj,
      spenders: obj?.spenders || [],
    };

    return super.toMongoDoc(etl);
  }

  public fromMongoDoc(doc: Document): ICostCenter | null {
    const etl = super.fromMongoDoc(doc);
    if (!etl) {
      return null;
    }
    return {
      ...etl,
      spenders: doc.spenders || [],
    };
  }
}

export class Mongo {
  private static instance: MongoInstance | undefined = undefined;

  private static getInstance(ctx: IContext): MongoInstance {
    if (!this.instance) {
      this.instance = new MongoInstance(ctx, "Center");
    }
    return this.instance;
  }

  public static async closeInstance() {
    this.instance = undefined;
    await MongoInstance.close();
  }

  private static async getCostCenterWrapper(ctx: IContext, orgID: string): Promise<MongoWrapper> {
    const instance = this.getInstance(ctx);
    const transformer = new CostCentersTransformer(ctx, orgID);
    return await instance.getWrapper("CostCenter", transformer);
  }

  private static transformCostCenter(costCenter: Document, orgID: string): Document {
    const doc = { ...costCenter };
    if (doc["parentID"]) {
      doc["parentID"] = transformToMongoID(doc["parentID"], orgID);
    }
    return doc;
  }

  private static revertCostCenter(document: Document): ICostCenter {
    const costCenter = { ...document } as unknown as ICostCenter;
    if (document["_id"]) {
      const [ID] = revertToStringID(document["_id"]["ID"]);

      costCenter["ID"] = ID;

      delete costCenter["_id"];
    }

    if (document["parentID"]) {
      const [parentID] = revertToStringID(document["parentID"]);

      costCenter["parentID"] = parentID;
    }

    return costCenter;
  }

  static async isRootCostCenterExists(ctx: IContext, orgID: string): Promise<boolean> {
    const wrapper = await this.getCostCenterWrapper(ctx, orgID);
    const documentsCount = await wrapper.countDocuments({ parentID: null });

    return documentsCount > 0;
  }

  static async isCostCenterExists(
    ctx: IContext,
    { orgID, ID, name, parentID }: IsCostCenterExistsInput,
  ): Promise<boolean> {
    const wrapper = await this.getCostCenterWrapper(ctx, orgID);
    const filter = {};
    if (ID) filter["_id"] = transformToMongoID(ID, orgID);
    if (name) filter["name"] = name;
    if (parentID) filter["parentID"] = transformToMongoID(parentID, orgID);
    const documentsCount = await wrapper.countDocuments(filter);

    return documentsCount > 0;
  }

  static async createCostCenter(
    ctx: IContext,
    orgID: string,
    costCenter: ICostCenter,
  ): Promise<void> {
    const wrapper = await this.getCostCenterWrapper(ctx, orgID);
    const document = this.transformCostCenter(costCenter, orgID);
    document.createdDateTime = new Date().toISOString();
    await wrapper.insert(document);
  }

  static async getCostCentersCount(
    ctx: IContext,
    orgID: string,
    archived?: boolean,
  ): Promise<number> {
    const wrapper = await this.getCostCenterWrapper(ctx, orgID);
    const filter = {};
    if (archived === false) filter["archived"] = false;

    return await wrapper.countDocuments(filter);
  }

  static async getCostCenters(
    ctx: IContext,
    {
      orgID,
      archived,
      spenderID,
      costCenterIDs,
      includeSpenders = false,
      includeIntegrationInfo = false,
      searchString = "",
    }: GetCostCentersInput,
  ): Promise<ICostCenter[]> {
    const costCenterWrapper = await this.getCostCenterWrapper(ctx, orgID);
    const costCentersMongoIDs = costCenterIDs?.map((ID) => transformToMongoID(ID, orgID)) ?? [];

    const match = {};

    if (spenderID) {
      match["spenders"] = spenderID;
    }

    if (archived === false) {
      match["archived"] = false;
    }

    if (costCentersMongoIDs.length > 0) {
      match["_id"] = { $in: costCentersMongoIDs };
    } else {
      match["_id.orgID"] = transformToMongoID(orgID);
    }
    if (searchString) {
      match["name"] = {
        $regex: _.escapeRegExp(searchString),
        $options: "i",
      };
    }
    const project = {
      _id: 1,
      name: 1,
      externalID: 1,
      archived: 1,
      parentID: 1,
    };
    if (includeSpenders) {
      project["spenders"] = 1;
    }
    if (includeIntegrationInfo) {
      project["integrationInfo"] = 1;
    }
    const documents = await costCenterWrapper.aggregateArray([
      { $match: match },
      { $project: project },
    ]);

    return documents
      .sort((a, b) =>
        (a.name as string).toLowerCase().localeCompare((b.name as string).toLowerCase()),
      )
      .map((document) => Mongo.revertCostCenter(document));
  }

  static async getPaginatedCostCenters(
    ctx: IContext,
    { orgID, limit, archived, previous, next, searchString }: GetPaginatedCostCentersInput,
  ): Promise<any> {
    const instance = this.getInstance(ctx);
    const collection = await instance.getCollection("CostCenter");
    const query: { "_id.orgID": ComplexMUUID; archived?: boolean } = {
      "_id.orgID": transformToMongoID(orgID),
      archived: false,
    };

    if (archived) {
      delete query.archived;
    }

    if (searchString) {
      query["name"] = {
        $regex: _.escapeRegExp(searchString),
        $options: "i",
      };
    }

    // MongoPaging doesn't have types so this is a false positive
    // eslint-disable-next-line unicorn/no-array-method-this-argument
    const result = await MongoPaging.find(collection, {
      query,
      paginatedField: "name",
      sortAscending: true,
      sortCaseInsensitive: true,
      limit,
      previous,
      next,
    });

    result.results.forEach((e) => {
      if (e._id?.ID) e.ID = e._id.ID;
      if (e.parentID?.ID) e.parentID = e.parentID.ID;
      delete e._id;
      delete e._meta;
    });

    result.totalItems = await this.getCostCentersCount(ctx, orgID, archived);

    return result;
  }

  static async getCostCentersForUser(
    ctx: IContext,
    { orgID, userID, archived }: GetCostCentersForUserInput,
  ): Promise<ICostCenter[]> {
    const wrapper = await this.getCostCenterWrapper(ctx, orgID);
    const filter = {
      spenders: userID,
    };

    if (archived === false) {
      filter["archived"] = false;
    }

    const documents = await wrapper.findArray(filter);

    return documents.map((document) => Mongo.revertCostCenter(document));
  }

  static async getCostCenter(
    ctx: IContext,
    orgID: string,
    costCenterID: string,
  ): Promise<ICostCenter | null> {
    const wrapper = await this.getCostCenterWrapper(ctx, orgID);
    const id = transformToMongoID(costCenterID, orgID);
    const [document] = await wrapper.findArray({ _id: id });

    return document ? this.revertCostCenter(document) : null;
  }

  static async updateCostCenter(
    ctx: IContext,
    { orgID, ID, data }: UpdateCostCenterInput,
  ): Promise<void> {
    const wrapper = await this.getCostCenterWrapper(ctx, orgID);
    const transformedData = this.transformCostCenter(data, orgID);
    await wrapper.updateByID(ID, { $set: transformedData });
  }

  static async deleteCostCenter(ctx: IContext, orgID: string, ID: string): Promise<void> {
    const wrapper = await this.getCostCenterWrapper(ctx, orgID);
    await wrapper.hardDeleteByID(ID);
  }

  static async cleanUpForOrg(ctx: IContext, orgID: string): Promise<void> {
    const wrapper = await this.getCostCenterWrapper(ctx, orgID);
    await wrapper.hardDeleteMany({ "_id.orgID": toMongoUUID(orgID) });
  }

  static async getCostCentersByTmcIds(
    ctx: IContext,
    { orgID, ids, tmc }: GetCostCentersByTmcIdsInput,
  ): Promise<ICostCenter[]> {
    const wrapper = await this.getCostCenterWrapper(ctx, orgID);
    const prop = `integrationInfo.${tmc}.externalID`;
    const filter = {
      [prop]: { $in: ids },
    };

    const documents = await wrapper.findArray(filter);
    return documents.map((document) => Mongo.revertCostCenter(document));
  }

  static async updateCostCenterSpenders(
    ctx: IContext,
    { orgID, costCenterID, spenderIDs }: UpdateCostCenterSpendersInput,
  ): Promise<void> {
    const wrapper = await this.getCostCenterWrapper(ctx, orgID);
    await wrapper.updateByID(costCenterID, {
      $set: {
        spenders: spenderIDs,
      },
    });
  }

  static async updateCostCenterIntegrationInfo(
    ctx: IContext,
    { orgID, costCenterID, integrationInfo }: UpdateCostCenterIntegrationInfoInput,
  ): Promise<void> {
    const wrapper = await this.getCostCenterWrapper(ctx, orgID);
    await wrapper.updateByID(costCenterID, {
      $set: {
        integrationInfo,
      },
    });
  }

  static async addUser(
    ctx: IContext,
    { orgID, costCenterID, userID }: AddUserInput,
  ): Promise<void> {
    const costCenterWrapper = await this.getCostCenterWrapper(ctx, orgID);
    const costCenter = await costCenterWrapper.findByID(costCenterID);

    if (costCenter?.spenders?.includes(userID)) {
      ctx.logger.verbose(`Spender was already added to the cost center ${costCenterID}`);
    } else {
      await costCenterWrapper.insertToNestedArray(costCenterID, "spenders", userID);
    }
  }

  static async removeUser(
    ctx: IContext,
    { orgID, costCenterID, userID }: RemoveUserInput,
  ): Promise<void> {
    const costCenterWrapper = await this.getCostCenterWrapper(ctx, orgID);
    await costCenterWrapper.deleteFromNestedArray({
      id: costCenterID,
      arrayName: "spenders",
      item: userID,
    });
  }

  static async countSpenderInCostCenters(
    ctx: IContext,
    orgID: string,
    userID: string,
  ): Promise<number> {
    const wrapper = await this.getCostCenterWrapper(ctx, orgID);

    return await wrapper.countDocuments({
      spenders: userID,
    });
  }

  static async updateCostCentersForSpender(
    ctx: IContext,
    { orgID, userID, costCenterIDs, isDryRun }: UpdateCostCentersForSpenderInput,
  ): Promise<number> {
    const costCentersForUser = await Mongo.getCostCentersForUser(ctx, {
      orgID,
      userID,
      archived: true,
    });

    const costCentersForSpender = costCentersForUser.filter((e) => e.spenders?.includes(userID));

    const userCostCenterIDs = costCentersForSpender.map((costCenter) => costCenter.ID);

    // Check the difference in the cost centers array passed in the request body and user's existing cost centers
    const addedCostCenters = _.difference(costCenterIDs, userCostCenterIDs);
    const deletedCostCenters = _.difference(userCostCenterIDs, costCenterIDs);

    // If the user exists in the cost center, then delete it.
    // If not, just return success anyway. We want to be idempotent.
    // Remove user from cost centers that were deleted
    for (const costCenterID of deletedCostCenters) {
      if (!isDryRun) {
        await Mongo.removeUser(ctx, {
          orgID,
          costCenterID,
          userID,
        });
      }
    }

    const newCostCentersForUser = await Mongo.getCostCenters(ctx, {
      orgID,
      archived: true,
      costCenterIDs: addedCostCenters,
      includeSpenders: false,
    });

    const newCostCenterForUserMap = _.keyBy(newCostCentersForUser, "ID");

    let missingCostCenterCount = 0;
    for (const costCenterID of addedCostCenters) {
      //If the user doesn't exist in the cost center, then add it.
      //If so, just return success anyway. We want to be idempotent.
      const costCenter = newCostCenterForUserMap[costCenterID];

      // Check if cost center exists in the map otherwise return an error
      if (costCenter) {
        if (!isDryRun) {
          await Mongo.addUser(ctx, {
            orgID,
            costCenterID,
            userID,
          });
        }
      } else {
        missingCostCenterCount++;
        ctx.logger.error(
          `Failed to add user ${userID} to non-existent CostCenter ${costCenterID}.`,
        );
      }
    }

    return missingCostCenterCount;
  }
}
