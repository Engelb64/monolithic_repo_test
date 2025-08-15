import type { BookingType } from "@core/center-sdk";
import type { IContext } from "@core/common";
import {
  DefaultTransformer,
  toMongoUUID,
  type MongoInstance,
  type MongoWrapper,
} from "@core/mongo";
import type { ICondition } from "@core/rule-builder";
import type { BookingRule } from "@core/tmcs";

export type ITravelPolicy = {
  ID: string;
  name: string;
  sourceIDs: string[];
  tmcType: "center" | "spotnana";
  type: string;
  conditions?: ICondition[];
};

export type IMongoTravelPolicy = {
  getAll: () => Promise<ITravelPolicy[]>;
};

export type IMongoTravelRuleGroups = {
  getAll: (filter?: Partial<ITravelPolicyRuleGroupFilter>) => Promise<ITravelPolicyRuleGroup[]>;
};

// TODO: These classes will be move to policies service in https://centerid.atlassian.net/browse/CV3-23239
export class MongoTravelPolicy implements IMongoTravelPolicy {
  // @ts-expect-error TS2564
  private wrapper: MongoWrapper<ITravelPolicy>;

  constructor(private ctx: IContext) {}

  private async getWrapper(): Promise<MongoWrapper<ITravelPolicy>> {
    if (!this.wrapper) {
      if (!this.ctx?.params?.MongoInstance) {
        throw new Error("MongoInstance instance was not initialized on ctx");
      }
      const instance: MongoInstance = this.ctx.params.MongoInstance;
      this.wrapper = await instance.getWrapper<ITravelPolicy>(
        "TravelPolicy",
        new DefaultTransformer(this.ctx),
      );
    }
    return this.wrapper;
  }

  async getAll(): Promise<ITravelPolicy[]> {
    const wrapper = await this.getWrapper();
    return wrapper.findArray(
      {},
      { projection: { tmcType: 1, conditions: 1, sourceIDs: 1, type: 1 } },
    );
  }
}

export class MongoTravelRuleGroups implements IMongoTravelRuleGroups {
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
        "TravelPolicyRuleGroup",
        new DefaultTransformer(this.ctx),
      );
    }
    return this.wrapper;
  }

  async getAll(filter?: Partial<ITravelPolicyRuleGroupFilter>): Promise<ITravelPolicyRuleGroup[]> {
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

    return wrapper.findArray(match);
  }
}

export type ITravelPolicyRuleGroupFilter = {
  policyIDs?: string[];
  type?: BookingType;
};

export type ITravelPolicyRuleGroup = {
  ID: string;
  rules: BookingRule[];
};
