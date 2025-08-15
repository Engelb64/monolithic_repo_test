import { type Document } from "mongodb";

import type { EntityType, ILastSyncDateTime, TMCName } from "@core/center-sdk";
import { Utils, type IContext } from "@core/common";
import {
  DefaultTransformer,
  fromDate,
  toDate,
  type MongoInstance,
  type MongoWrapper,
} from "@core/mongo";

class LastSyncTransformer extends DefaultTransformer<ILastSyncDateTime> {
  constructor(ctx: IContext, orgID: string) {
    super(ctx, "ID", orgID);
  }

  public toMongoDoc(obj: Partial<ILastSyncDateTime>): Document {
    const etl: Document = { ...obj };
    if (obj.lastSyncDateTime) {
      etl.lastSyncDateTime = toDate(obj.lastSyncDateTime);
    }
    return super.toMongoDoc(etl);
  }

  public fromMongoDoc(doc: Document): ILastSyncDateTime | null {
    const etl = super.fromMongoDoc(doc);
    if (!etl) {
      return null;
    }
    const lastSync: ILastSyncDateTime = {
      ...etl,
      // @ts-expect-error TS2322
      lastSyncDateTime: fromDate(doc.lastSyncDateTime),
    };
    return lastSync;
  }
}

export type IFindLastSyncParams = {
  entityType?: EntityType;
  orgID?: string;
  tmcName?: TMCName;
};

export class MongoLastSync {
  // @ts-expect-error TS2564
  private wrapper: MongoWrapper<ILastSyncDateTime>;

  constructor(
    private ctx: IContext,
    private orgID: string,
  ) {}

  private async getWrapper(): Promise<MongoWrapper<ILastSyncDateTime>> {
    if (!this.wrapper) {
      if (!this.ctx?.params?.MongoInstance) {
        throw new Error("MongoInstance instance was not initialized on ctx");
      }

      const transformer = new LastSyncTransformer(this.ctx, this.orgID);

      const instance = this.ctx.params.MongoInstance as MongoInstance;

      this.wrapper = await instance.getWrapper<ILastSyncDateTime>("LastSyncDateTime", transformer);
    }
    return this.wrapper;
  }

  async createLastSyncRecord(record: ILastSyncDateTime): Promise<ILastSyncDateTime> {
    record.ID = Utils.newID();

    const wrapper = await this.getWrapper();
    return wrapper.insert(record);
  }

  async getLastSyncDateTime(query: IFindLastSyncParams): Promise<ILastSyncDateTime[] | null> {
    const wrapper = await this.getWrapper();
    const filter = {};
    if (query.tmcName) {
      filter["tmcName"] = query.tmcName;
    }
    if (query.entityType) {
      filter["entityType"] = query.entityType;
    }
    const lastSync = await wrapper.findArray(filter);

    return lastSync;
  }

  async upsertLastSync(record: ILastSyncDateTime): Promise<ILastSyncDateTime> {
    const wrapper = await this.getWrapper();
    return wrapper.upsert(record);
  }

  async deleteAllLastSyncRecords(): Promise<void> {
    if (!this.ctx?.params?.IsUnitTest) {
      throw new Error("This method only works in unit tests");
    }
    const wrapper = await this.getWrapper();
    await wrapper.hardDeleteAll();
  }
}
