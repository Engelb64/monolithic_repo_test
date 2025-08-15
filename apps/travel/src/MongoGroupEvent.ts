import type { Document, Filter, UpdateFilter } from "mongodb";

import type { IGroupEvent } from "@core/center-sdk";
import { Utils, type IContext } from "@core/common";
import {
  DefaultTransformer,
  fromDate,
  toDate,
  type MongoInstance,
  type MongoUUID,
  type MongoWrapper,
} from "@core/mongo";

class GroupEventTransformer extends DefaultTransformer<IGroupEvent> {
  constructor(ctx: IContext) {
    super(ctx, "ID", ctx.user?.orgID);
  }

  public toMongoDoc(obj: Partial<IGroupEvent>): Document {
    const etl: Document = {
      ...obj,
      createdDateTime: obj.createdDateTime ? toDate(obj.createdDateTime) : new Date(),
      updatedDateTime: new Date(),
    };

    if (obj.startDateTime) {
      etl.startDateTime = toDate(obj.startDateTime);
    }
    if (obj.endDateTime) {
      etl.endDateTime = toDate(obj.endDateTime);
    }

    return super.toMongoDoc(etl);
  }

  public fromMongoDoc(doc: Document): IGroupEvent | null {
    const etl = super.fromMongoDoc(doc);
    if (!etl) {
      return null;
    }
    const event: IGroupEvent = {
      ...etl,
      startDateTime: fromDate(doc.startDateTime) ?? undefined,
      endDateTime: fromDate(doc.endDateTime) ?? undefined,
      createdDateTime: fromDate(doc.createdDateTime) ?? undefined,
      updatedDateTime: fromDate(doc.updatedDateTime) ?? undefined,
    };
    return event;
  }
}

export type IFindGroupEventParams = {
  ID?: MongoUUID;
  creatorUserID?: string;
  endDateTime?: Date;
  public?: boolean;
  sharedWithUserID?: string;
  startDateTime?: Date;
};

export class MongoGroupEvent {
  // @ts-expect-error TS2564
  private wrapper: MongoWrapper<IGroupEvent>;

  constructor(
    private ctx: IContext,
    private orgID: string,
  ) {}

  private async getWrapper(): Promise<MongoWrapper<IGroupEvent>> {
    if (!this.wrapper) {
      if (!this.ctx?.params?.MongoInstance) {
        throw new Error("MongoInstance instance was not initialized on ctx");
      }
      const instance: MongoInstance = this.ctx.params.MongoInstance;
      this.wrapper = await instance.getWrapper<IGroupEvent>(
        "GroupEvent",
        new GroupEventTransformer(this.ctx),
      );
    }
    return this.wrapper;
  }

  async createGroupEvent(event: IGroupEvent): Promise<IGroupEvent> {
    event.ID = Utils.newID();

    if (!event.orgID) {
      if (this.ctx.user.orgID) {
        event.orgID = this.ctx.user.orgID;
      } else {
        throw new Error("No orgID provided in groupEvent or context.");
      }
    }
    event.creatorUserID = this.ctx.user.ID;

    const wrapper = await this.getWrapper();
    return wrapper.insert(event);
  }

  async findGroupEvents(query: IFindGroupEventParams): Promise<IGroupEvent[]> {
    const wrapper = await this.getWrapper();
    const filter: Filter<Document> = {};

    if (query.startDateTime) {
      filter.startDateTime = { $gte: query.startDateTime };
    }
    if (query.endDateTime) {
      filter.endDateTime = { $lte: query.endDateTime };
    }
    if (query.ID) {
      filter["_id.ID"] = query.ID;
    }

    const orFilter: Filter<Document>[] = [];
    if (query.creatorUserID) {
      orFilter.push({ creatorUserID: query.creatorUserID });
    }
    if (query.sharedWithUserID) {
      orFilter.push({ sharedWithUsers: query.sharedWithUserID });
    }
    if (query.public) {
      orFilter.push({ public: query.public });
    }

    this.ctx.logger.verbose("finding shared groupEvents");
    return orFilter.length
      ? wrapper.findArray({ $and: [filter, { $or: orFilter }] })
      : wrapper.findArray(filter);
  }

  async getAllGroupEvents(limit?: number): Promise<IGroupEvent[]> {
    const wrapper = await this.getWrapper();
    return wrapper.findArray({}, { limit });
  }

  async getGroupEventByID(eventID: string): Promise<IGroupEvent | null> {
    const wrapper = await this.getWrapper();
    return wrapper.findByID(eventID);
  }

  async upsertGroupEvent(event: IGroupEvent): Promise<IGroupEvent> {
    if (!event.ID) {
      throw new Error(
        "GroupEvent must have an ID. Call createGroupEvent() if this is a brand new GroupEvent.",
      );
    }

    if (!event.orgID) {
      if (this.ctx.user.orgID) {
        event.orgID = this.ctx.user.orgID;
      } else {
        throw new Error("No orgID provided in trip or context.");
      }
    }

    const wrapper = await this.getWrapper();
    return wrapper.upsert(event);
  }

  async updateGroupEvent(
    eventID: string,
    update: UpdateFilter<Document>,
  ): Promise<IGroupEvent | null> {
    const wrapper = await this.getWrapper();
    // Update the last-updated timestamp
    if (!update["$set"]) {
      update["$set"] = {} as Document;
    }
    (update["$set"] as any).updatedDateTime = new Date();

    await wrapper.updateByID(eventID, update);
    // Return the event with all updates applied
    return this.getGroupEventByID(eventID);
  }

  async deleteGroupEvent(eventID: string): Promise<void> {
    if (!this.ctx?.params?.IsUnitTest) {
      throw new Error("This method only works in unit tests");
    }
    const wrapper = await this.getWrapper();
    await wrapper.hardDeleteByID(eventID);
  }

  async deleteAllGroupEvents(): Promise<void> {
    if (!this.ctx?.params?.IsUnitTest) {
      throw new Error("This method only works in unit tests");
    }
    const wrapper = await this.getWrapper();
    await wrapper.hardDeleteAll();
  }
}
