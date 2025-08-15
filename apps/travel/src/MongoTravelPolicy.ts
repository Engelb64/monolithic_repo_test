import type { Document } from "mongodb";

import type { IContext } from "@core/common";
import {
  DefaultTransformer,
  fromDate,
  toDate,
  type MongoInstance,
  type MongoWrapper,
} from "@core/mongo";

import { TravelPolicyCollection } from "./schema";
import type { ITravelPolicy } from "./Types";

export class MongoTravelPolicyTransformer extends DefaultTransformer<ITravelPolicy> {
  constructor(ctx: IContext) {
    super(ctx, "ID", ctx.user?.orgID);
  }

  public toMongoDoc(obj: Partial<ITravelPolicy>): Document {
    const etl: Document = {
      ...obj,
      createdDateTime: obj.createdDateTime ? toDate(obj.createdDateTime) : new Date(),
      updatedDateTime: obj.updatedDateTime ? toDate(obj.updatedDateTime) : new Date(),
    };

    return super.toMongoDoc(etl);
  }

  public fromMongoDoc(doc: Document): ITravelPolicy | null {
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

export class MongoTravelPolicy {
  // @ts-expect-error TS2564
  private wrapper: MongoWrapper<ITravelPolicy>;

  constructor(private ctx: IContext) {}

  private async getWrapper(): Promise<MongoWrapper<ITravelPolicy>> {
    if (!this.wrapper) {
      if (!this.ctx?.params?.MongoInstance) {
        throw new Error("MongoInstance instance was not initialized on ctx");
      }
      const instance: MongoInstance = this.ctx.params.MongoInstance;
      this.wrapper = await instance.getWrapper<any>(
        TravelPolicyCollection.name,
        new MongoTravelPolicyTransformer(this.ctx),
      );
    }
    return this.wrapper;
  }

  async getAll(limit?: number): Promise<ITravelPolicy[]> {
    const wrapper = await this.getWrapper();
    return await wrapper.findArray({}, { limit });
  }

  async getByID(bookingID: string): Promise<ITravelPolicy | null> {
    const wrapper = await this.getWrapper();
    return await wrapper.findByID(bookingID);
  }

  async upsert(policy: ITravelPolicy): Promise<ITravelPolicy> {
    const wrapper = await this.getWrapper();
    return await wrapper.upsert(policy, { skipEvent: false });
  }

  async delete(ID: string): Promise<void> {
    const wrapper = await this.getWrapper();
    await wrapper.hardDeleteByID(ID);
  }
}
