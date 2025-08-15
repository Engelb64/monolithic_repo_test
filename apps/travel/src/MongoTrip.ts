import type { Document, Filter, UpdateFilter } from "mongodb";

import type { ITrip } from "@core/center-sdk";
import { Time, Utils, type IContext } from "@core/common";
import {
  DefaultTransformer,
  fromDate,
  toDate,
  type MongoInstance,
  type MongoUUID,
  type MongoWrapper,
} from "@core/mongo";

import { SortOrder } from "./Types";

class TripTransformer extends DefaultTransformer<ITrip> {
  constructor(ctx: IContext) {
    super(ctx, "ID", ctx.user?.orgID);
  }

  public toMongoDoc(obj: Partial<ITrip>): Document {
    const etl: Document = {
      ...obj,
      createdDateTime: obj.createdDateTime ? toDate(obj.createdDateTime) : new Date(),
      updatedDateTime: new Date(),
    };

    if (obj.startDateTime) {
      etl.startDateTime = toDate(obj.startDateTime);
      if (!etl._search) etl._search = {};
      etl._search.startMonthName = Time.parseDate(obj.startDateTime)?.toFormat("MMMM");
    }
    if (obj.endDateTime) {
      etl.endDateTime = toDate(obj.endDateTime);
      if (!etl._search) etl._search = {};
      etl._search.endMonthName = Time.parseDate(obj.endDateTime)?.toFormat("MMMM");
    }

    return super.toMongoDoc(etl);
  }

  public fromMongoDoc(doc: Document): ITrip | null {
    const etl = super.fromMongoDoc(doc);
    if (!etl) {
      return null;
    }
    const trip: ITrip = {
      ...etl,
      // @ts-expect-error TS2322
      startDateTime: fromDate(doc.startDateTime),
      // @ts-expect-error TS2322
      endDateTime: fromDate(doc.endDateTime),
      createdDateTime: fromDate(doc.createdDateTime) ?? undefined,
      updatedDateTime: fromDate(doc.updatedDateTime) ?? undefined,
    };
    return trip;
  }
}

export type IFindTripsParams = {
  // orgID?: MongoUUID; orgID is available via context of the mongo connection
  ID?: MongoUUID;
  endDateTime?: Date;
  groupEventID?: string;
  sort?: string;
  startDateTime?: Date;
  userID?: string;
};

export type ISearchTripsParams = {
  userID: string;
  endDateTime?: Date;
  name?: string;
};

export class MongoTrip {
  // @ts-expect-error TS2564
  private wrapper: MongoWrapper<ITrip>;

  constructor(
    private ctx: IContext,
    private orgID: string,
  ) {}

  private async getWrapper(): Promise<MongoWrapper<ITrip>> {
    if (!this.wrapper) {
      if (!this.ctx?.params?.MongoInstance) {
        throw new Error("MongoInstance instance was not initialized on ctx");
      }
      const instance: MongoInstance = this.ctx.params.MongoInstance;
      this.wrapper = await instance.getWrapper<ITrip>("Trip", new TripTransformer(this.ctx));
    }
    return this.wrapper;
  }

  async getAllTrips(limit?: number): Promise<ITrip[]> {
    const wrapper = await this.getWrapper();
    return wrapper.findArray({}, { limit });
  }

  async getTripByID(tripID: string): Promise<ITrip | null> {
    const wrapper = await this.getWrapper();
    return wrapper.findByID(tripID);
  }

  async findTrips(query: IFindTripsParams): Promise<ITrip[]> {
    const wrapper = await this.getWrapper();
    const filter: Filter<Document> = {};
    if (query.ID) {
      filter["_id.ID"] = query.ID;
    }
    if (query.userID) {
      filter["userID"] = query.userID;
    }
    if (query.groupEventID) {
      filter["groupEventID"] = query.groupEventID;
    }

    // Catch trips that overlap with the provided date restrictions. Since we're dealing
    // with a range we always have to compare both dates instead of simply catching bookings
    // that end after query.startDateTime and/or start before query.endDateTime.
    if (query.startDateTime) {
      filter["$and"] = filter["$and"] ?? [];
      filter["$and"].push({
        $or: [
          { startDateTime: { $gte: query.startDateTime } },
          { endDateTime: { $gte: query.startDateTime } },
        ],
      });
    }
    if (query.endDateTime) {
      filter["$and"] = filter["$and"] ?? [];
      filter["$and"].push({
        $or: [
          { startDateTime: { $lte: query.endDateTime } },
          { endDateTime: { $lte: query.endDateTime } },
        ],
      });
    }
    const options = {} as { sort?: [string, SortOrder.ASC | SortOrder.DESC] };
    if (query.sort) {
      const sortParams = query.sort.split("|");
      if (sortParams[0] && sortParams[1]) {
        const sortField = sortParams[0] as string;
        const sortDirection = SortOrder[sortParams[1].toUpperCase()];
        options.sort = [sortField, sortDirection];
      }
    }
    this.ctx.logger.verbose("finding trips", { filter, options });
    return wrapper.findArray(filter, options);
  }

  async getTripsByUserID(userID: string): Promise<ITrip[]> {
    return this.findTrips({ userID });
  }

  async searchTrips({
    query,
    index = "tripSearch",
    searchLimit = 5,
    daysLimit = 120,
  }: {
    query: ISearchTripsParams;
    daysLimit?: number;
    index?: string;
    searchLimit?: number;
  }): Promise<any> {
    const wrapper = await this.getWrapper();
    const search = {};
    search["$search"] = {
      index,
      compound: {
        must: [
          {
            text: {
              query: query.userID,
              path: "userID",
            },
          },
        ],
        should: [],
      },
    };

    if (query.name) {
      // find trips within N days in past and unlimited future trips
      const daysLimitDate = new Date();
      // clear the timestamp
      daysLimitDate.setHours(0, 0, 0, 0);
      daysLimitDate.setDate(daysLimitDate.getDate() - daysLimit);
      query.endDateTime = daysLimitDate;

      search["$search"].compound.must.push({
        autocomplete: {
          query: query.name,
          path: "name",
          fuzzy: { prefixLength: 2, maxEdits: 1 },
        },
      });

      search["$search"].compound.should.push(
        {
          autocomplete: {
            query: query.name,
            path: "_search.startMonthName",
            fuzzy: { prefixLength: 2 },
          },
        },
        {
          autocomplete: {
            query: query.name,
            path: "_search.endMonthName",
            fuzzy: { prefixLength: 2 },
          },
        },
      );
    }

    if (daysLimit) {
      // find trips within N days in past and unlimited future trips
      const daysLimitDate = new Date();
      // clear the timestamp
      daysLimitDate.setHours(0, 0, 0, 0);
      daysLimitDate.setDate(daysLimitDate.getDate() - daysLimit);
      query.endDateTime = daysLimitDate;

      search["$search"].compound.must.push({
        range: {
          gte: query.endDateTime,
          path: "endDateTime",
        },
      });
    }

    const limit = {
      $limit: searchLimit,
    };

    const project = {
      $project: {
        name: 1,
        ID: 1,
        description: 1,
        startDateTime: 1,
        endDateTime: 1,
        userID: 1,
        purpose: 1,
        type: 1,
        groupEventID: 1,
        expenseFields: 1,
        isAutoCreated: 1,
        createdDateTime: 1,
        updatedDateTime: 1,
        score: {
          $meta: "searchScore",
        },
      },
    };

    // sort in descending order by score and endDateTime
    const sort = {
      $sort: { score: -1, endDateTime: -1 },
    };

    this.ctx.logger.verbose(`Searching trips on index: ${index}`, { search, limit, project, sort });

    return await wrapper.aggregateArray([search, limit, project, sort]);
  }

  async createTrip(trip: ITrip): Promise<ITrip> {
    // Give this new trip an id
    trip.ID = Utils.newID();

    if (!trip.orgID) {
      if (this.ctx.user.orgID) {
        trip.orgID = this.ctx.user.orgID;
      } else {
        throw new Error("No orgID provided in trip or context.");
      }
    }

    if (trip.isAutoCreated === null || trip.isAutoCreated === undefined) {
      trip.isAutoCreated = false;
      trip.userID = this.ctx.user.ID;
    } else if (!trip.userID) {
      throw new Error("Auto created trip requires a userID");
    }

    const wrapper = await this.getWrapper();
    return wrapper.insert(trip);
  }

  async upsertTrip(trip: ITrip): Promise<ITrip> {
    if (!trip.ID) {
      throw new Error("Trip must have an ID. Call createTrip() if this is a brand new Trip.");
    }

    if (!trip.orgID) {
      if (this.ctx.user.orgID) {
        trip.orgID = this.ctx.user.orgID;
      } else {
        throw new Error("No orgID provided in trip or context.");
      }
    }

    if (trip.isAutoCreated === null || trip.isAutoCreated === undefined) {
      trip.isAutoCreated = false;
      trip.userID = this.ctx.user.ID;
    } else if (!trip.userID) {
      throw new Error("Auto created trip requires a userID");
    }

    const wrapper = await this.getWrapper();
    return wrapper.upsert(trip);
  }

  async updateTrip(tripID: string, update: UpdateFilter<Document>): Promise<ITrip | null> {
    const wrapper = await this.getWrapper();

    // Update the last-updated timestamp
    if (!update["$set"]) {
      update["$set"] = {} as Document;
    }
    (update["$set"] as any).updatedDateTime = new Date();
    // updatedDateTime: new Date(),
    await wrapper.updateByID(tripID, update);
    // Return the trip with all updates applied
    return this.getTripByID(tripID);
  }

  async deleteTrip(tripID: string): Promise<void> {
    if (!this.ctx?.params?.IsUnitTest) {
      // If we really need to delete a trip on a live database, we should
      // consider an `isDeleted` flag rather than actually deleting the trip.
      throw new Error("This method only works in unit tests");
    }
    const wrapper = await this.getWrapper();
    await wrapper.hardDeleteByID(tripID);
  }

  async deleteAllTrips(): Promise<void> {
    if (!this.ctx?.params?.IsUnitTest && !this.ctx?.params?.IsIntegrationTest) {
      throw new Error("This method only works in unit tests or integration tests");
    }
    const wrapper = await this.getWrapper();
    await wrapper.hardDeleteAll();
  }
}
