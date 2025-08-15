import type { Document } from "mongodb";

import type { BookingType } from "@core/center-sdk";
import type { IContext } from "@core/common";
import {
  DefaultTransformer,
  fromDate,
  toDate,
  toMongoUUID,
  transformToMongoID,
  type MongoInstance,
  type MongoWrapper,
} from "@core/mongo";

import { TravelPolicyRuleGroupCollection } from "./schema";
import type { ITravelPolicyRuleGroup } from "./Types";

export type ITravelPolicyRuleGroupFilter = {
  policyIDs?: string[];
  type?: BookingType;
};

export type IMongoTravelRuleGroups = {
  getAll: (
    limit?: number,
    filter?: Partial<ITravelPolicyRuleGroupFilter>,
  ) => Promise<ITravelPolicyRuleGroup[]>;
};

export class MongoTravelPolicyRuleGroupTransformer extends DefaultTransformer<ITravelPolicyRuleGroup> {
  constructor(ctx: IContext) {
    super(ctx, "ID", ctx.user?.orgID);
  }

  public toMongoDoc(obj: Partial<ITravelPolicyRuleGroup>): Document {
    const etl: Document = {
      ...obj,
      createdDateTime: toDate(obj.createdDateTime) || new Date(),
      updatedDateTime: new Date(),
    };

    return super.toMongoDoc(etl);
  }

  public fromMongoDoc(doc: Document): ITravelPolicyRuleGroup | null {
    const etl = super.fromMongoDoc(doc);
    if (!etl) {
      return null;
    }
    return {
      ...etl,
      // @ts-expect-error TS2322
      createdDateTime: fromDate(doc.createdDateTime),
      // @ts-expect-error TS2322
      updatedDateTime: fromDate(doc.updatedDateTime),
    };
  }
}

export class MongoTravelPolicyRuleGroup implements IMongoTravelRuleGroups {
  // @ts-expect-error TS2564
  private wrapper: MongoWrapper<ITravelPolicyRuleGroup>;

  constructor(private ctx: IContext) {}

  private async getWrapper(): Promise<MongoWrapper<ITravelPolicyRuleGroup>> {
    if (!this.wrapper) {
      if (!this.ctx?.params?.MongoInstance) {
        throw new Error("MongoInstance instance was not initialized on ctx");
      }
      const instance: MongoInstance = this.ctx.params.MongoInstance;
      this.wrapper = await instance.getWrapper<any>(
        TravelPolicyRuleGroupCollection.name,
        new MongoTravelPolicyRuleGroupTransformer(this.ctx),
      );
    }
    return this.wrapper;
  }

  async getAll(
    limit?: number,
    filter?: Partial<ITravelPolicyRuleGroupFilter>,
  ): Promise<ITravelPolicyRuleGroup[]> {
    const wrapper = await this.getWrapper();
    const match: any = {};
    if (filter) {
      if (filter.policyIDs) {
        match.policyID = {
          $in: filter.policyIDs.map((ID) => toMongoUUID(ID)),
        };
      }
      if (filter.type) {
        match.type = filter.type;
      }
    }

    return wrapper.findArray(match, { limit });
  }

  async getByID(bookingID: string): Promise<ITravelPolicyRuleGroup | null> {
    const wrapper = await this.getWrapper();
    return await wrapper.findByID(bookingID);
  }

  async getByPolicyID(policyID: string): Promise<any> {
    const wrapper = await this.getWrapper();
    const itemProp = "";
    const defaultMatchAggregation = {
      $match: {
        policyID: transformToMongoID(policyID),
        "_id.orgID": transformToMongoID(this.ctx.user?.orgID),
      },
    } as any;
    return await wrapper.aggregateArrayWithTransform([defaultMatchAggregation], itemProp);
  }
}
