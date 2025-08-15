import type { Document } from "mongodb";

import type { IContext } from "@core/common";
import {
  DefaultTransformer,
  fromDate,
  toDate,
  toMongoUUID,
  type MongoInstance,
  type MongoWrapper,
} from "@core/mongo";

import { TravelPolicyRuleGroupCollection } from "./schema";
import type { ITravelPolicyRuleGroup } from "./Types";

export class MongoTravelPolicyRuleGroupTransformer extends DefaultTransformer<ITravelPolicyRuleGroup> {
  constructor(ctx: IContext) {
    super(ctx, "ID", ctx.user?.orgID);
  }

  public toMongoDoc(obj: Partial<ITravelPolicyRuleGroup>): Document {
    const etl: Document = {
      ...obj,
      // @ts-expect-error TS2345
      policyID: toMongoUUID(obj.policyID),
      createdDateTime: obj.createdDateTime ? toDate(obj.createdDateTime) : new Date(),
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
      createdDateTime: fromDate(doc.createdDateTime) ?? undefined,
      updatedDateTime: fromDate(doc.updatedDateTime) ?? undefined,
    };
  }
}

export class MongoTravelPolicyRuleGroup {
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

  async getAll(limit?: number): Promise<ITravelPolicyRuleGroup[]> {
    const wrapper = await this.getWrapper();
    return await wrapper.findArray({}, { limit });
  }

  async getByID(bookingID: string): Promise<ITravelPolicyRuleGroup | null> {
    const wrapper = await this.getWrapper();
    return await wrapper.findByID(bookingID);
  }

  async create(policy: ITravelPolicyRuleGroup): Promise<ITravelPolicyRuleGroup> {
    const wrapper = await this.getWrapper();
    return await wrapper.insert(policy, { skipEvent: false });
  }

  async upsert(policy: ITravelPolicyRuleGroup): Promise<ITravelPolicyRuleGroup> {
    const wrapper = await this.getWrapper();
    return await wrapper.upsert(policy, { skipEvent: false });
  }

  async delete(ID: string): Promise<void> {
    const wrapper = await this.getWrapper();
    await wrapper.deleteByID(ID);
  }

  async deleteMany(filter): Promise<void> {
    const wrapper = await this.getWrapper();
    await wrapper.hardDeleteMany(filter);
  }
}
