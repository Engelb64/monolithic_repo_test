import * as _ from "lodash";
import type {
  ClientSession,
  Document,
  Filter,
  TransactionOptions,
  UpdateFilter,
  WithTransactionCallback,
} from "mongodb";

import { AirPNRDataMap, type BookingDataSource, type IBookingSourceID } from "@core/center-sdk";
import { Utils, type IContext } from "@core/common";
import {
  DefaultTransformer,
  fromDate,
  fromMongoUUID,
  stringifyMongo,
  toDate,
  toMongoUUID,
  transformToMongoID,
  type MongoInstance,
  type MongoWrapper,
} from "@core/mongo";

import {
  type BookingSourceEventExpenseState,
  type IBookingSource,
  type IBookingSourceEvent,
} from "./bookingSource";
import { bookingSourceCollection } from "./schema";
import { normalizeAirfareTicket } from "./Utils";

// Parameter typing for BookingProjector.projectAndSave
export type IBookingSourceEventsToAdd = { event: IBookingSourceEvent; sourceID: string }[];

export class BookingSourceTransformer extends DefaultTransformer<IBookingSource> {
  constructor(ctx: IContext) {
    super(ctx, "ID", ctx.user?.orgID);
  }

  /** Helper function to transform a single event the raw format stored in mongo */
  public static toMongoEvent(event: IBookingSourceEvent): Document {
    const etl: Document = {
      ...event,
      timeStamp: toDate(event.timeStamp),
    };

    // Convert a bunch of properties that may or may not exist depending on the value of event.type.
    if (_.isEmpty(etl.values)) {
      // Typescript is supposed to prevent this, but let's add this check just in case (legacy/test data, etc).
      etl.values = {};
    } else {
      if (etl.values.previousBookingID) {
        etl.values.previousBookingID = toMongoUUID(etl.values.previousBookingID);
      }
      if (etl.values.bookingID) {
        etl.values.bookingID = toMongoUUID(etl.values.bookingID);
      }
    }

    return etl;
  }

  public static toMongoEvents(events: IBookingSourceEvent[]): Document {
    if (_.isEmpty(events)) {
      return [];
    }
    return events.map((event) => BookingSourceTransformer.toMongoEvent(event));
  }

  public static fromMongoEvents(events: Document[]): IBookingSourceEvent[] {
    if (!events?.length) {
      return [];
    }
    return events.map((event) => {
      const etl: IBookingSourceEvent = {
        ...event,
        timeStamp: fromDate(event.timeStamp),
      } as any;

      if (_.isEmpty(etl.values)) {
        // This should never be empty, but make sure the value is at least not-null in case we have some legacy data or corruption.
        etl.values = {} as any;
      } else {
        // Convert a bunch of properties that may or may not exist depending on the value of event.type.
        if (etl.values.previousBookingID) {
          etl.values.previousBookingID = fromMongoUUID(etl.values.previousBookingID);
        }
        if (etl.values.bookingID) {
          etl.values.bookingID = fromMongoUUID(etl.values.bookingID);
        }
      }

      return etl;
    });
  }

  public toMongoDoc(obj: Partial<IBookingSource>): Document {
    const etl: Document = {
      ...obj,
      expenseID: obj.expenseID ? toMongoUUID(obj.expenseID) : null,
      createdDateTime: obj.createdDateTime ? toDate(obj.createdDateTime) : new Date(),
      updatedDateTime: new Date(),
      // @ts-expect-error TS2345
      events: BookingSourceTransformer.toMongoEvents(obj.events),
    };

    _.set(
      etl,
      "transaction.merchantID",
      etl.transaction?.merchantID ? toMongoUUID(etl.transaction.merchantID) : null,
    );
    // Even a null value will be indexed and create problems with the
    // fk-expenseID unique index, so we need to delete this completely.
    if (!etl.expenseID) {
      delete etl.expenseID;
    }

    return super.toMongoDoc(etl);
  }

  public fromMongoDoc(doc: Document): IBookingSource | null {
    const etl = super.fromMongoDoc(doc);
    if (!etl) {
      return null;
    }

    _.set(
      etl,
      "transaction.merchantID",
      etl.transaction?.merchantID ? fromMongoUUID(etl.transaction.merchantID) : null,
    );
    return {
      ...etl,
      expenseID: etl.expenseID ? fromMongoUUID(etl.expenseID) : null,
      createdDateTime: fromDate(doc.createdDateTime),
      updatedDateTime: fromDate(doc.updatedDateTime),
      events: BookingSourceTransformer.fromMongoEvents(doc.events),
    } as IBookingSource;
  }
}

export type IFindBookingSourcesParams = {
  /** The booker's userID (for bookings that might not have an identified spender) */
  bookerUserID?: string;

  /**
   * Not as helpful as it sounds because this just means the source is locked to
   * an expense. Other sources could be associated with the same expense through
   * the Booking itself, with this value remaining unset
   */
  expenseID?: string;

  /** orgID is available via context of the mongo connection
  orgID?: string;
  */

  /** Limit to specific sources */
  sourceName?: BookingDataSource;

  /** spender userID */
  spenderUserID?: string;

  /**
   * vehicleRental-specific; should be omitted on other bookingTypes
  rentalAgreementNumber?: string;
  */

  /** Spotnana-specific */
  spotnana?: {
    bookerEmail?: string;
    pnrID?: string;
    travelerEmail?: string;
  };

  // TODO rethink this in CV3-24005
  // amount?: number;

  /** airfare-specific; should be omitted on other bookingTypes */
  ticketNumber?: string;

  /** traveler userID */
  userID?: string;
};

export class MongoBookingSource {
  // @ts-expect-error TS2564
  private wrapper: MongoWrapper<IBookingSource>;

  constructor(private ctx: IContext) {}

  public async startSession(): Promise<ClientSession> {
    return await this.wrapper.startSession();
  }

  public async withTransaction<T = any>(
    fn: WithTransactionCallback<T>,
    options?: TransactionOptions,
  ): Promise<T> {
    const wrapper = await this.getWrapper();
    return await wrapper.withTransaction<T>(fn, options);
  }

  private async getWrapper(): Promise<MongoWrapper<IBookingSource>> {
    if (!this.wrapper) {
      if (!this.ctx?.params?.MongoInstance) {
        throw new Error("MongoInstance instance was not initialized on ctx");
      }
      const instance: MongoInstance = this.ctx.params.MongoInstance;
      this.wrapper = await instance.getWrapper<IBookingSource>(
        bookingSourceCollection.name,
        new BookingSourceTransformer(this.ctx),
      );
    }
    return this.wrapper;
  }

  async getAllBookingSources(limit?: number): Promise<IBookingSource[]> {
    const wrapper = await this.getWrapper();
    return await wrapper.findArray({}, { limit, readConcern: "majority" });
  }

  async getBookingSourceByID(id: string): Promise<IBookingSource | null> {
    const wrapper = await this.getWrapper();
    return await wrapper.findByID(id, { readConcern: "majority" });
  }

  async getBookingSourcesBySourceIDs(sourceIDs: IBookingSourceID[]): Promise<IBookingSource[]> {
    const wrapper = await this.getWrapper();
    const transformedIDs = sourceIDs.map((source) =>
      transformToMongoID(source.sourceID.ID, source.sourceID.orgID),
    );
    return await wrapper.findArray(
      { _id: { $in: transformedIDs } as any },
      { readConcern: "majority" },
    );
  }

  async findBookingSources(query: IFindBookingSourcesParams): Promise<IBookingSource[]> {
    const wrapper = await this.getWrapper();
    const filter: Filter<Document> = {};
    const orFilter: Filter<Document>[] = [];

    if (query.sourceName) {
      filter.sourceName = query.sourceName;
    }
    if (query.expenseID) {
      filter.expenseID = toMongoUUID(query.expenseID);
    }

    if (query.userID) {
      filter.userID = query.userID;
    }

    if (query.spenderUserID) {
      filter.spenderUserID = query.spenderUserID;
    }
    if (query.bookerUserID) {
      filter.bookerUserID = query.bookerUserID;
    }

    const spotnanaFilter: Filter<Document> = {};
    if (query.spotnana?.pnrID) {
      spotnanaFilter["spotnana.pnrInfo.pnrId"] = query.spotnana.pnrID;
    }
    if (query.spotnana?.travelerEmail) {
      spotnanaFilter["spotnana.pnrInfo.travelerDetails.travelerInfo.user.email"] =
        query.spotnana.travelerEmail;
    }
    if (query.spotnana?.bookerEmail) {
      spotnanaFilter["spotnana.pnrInfo.bookingHistory.bookerInfo.email"] =
        query.spotnana.bookerEmail;
    }
    // Currently unused. Reactivate if needed.
    // if (!!query.rentalAgreementNumber) {
    // 	spotnanaFilter['spotnana.pnrInfo.' + CarPNRDataMap.rentalAgreementNumber] = query.rentalAgreementNumber;
    // }
    if (query.ticketNumber) {
      spotnanaFilter["spotnana.pnrInfo." + AirPNRDataMap.ticketInfo + ".ticketNumber"] =
        query.ticketNumber;
    }
    const level2Filter: Filter<Document> = {};

    // TODO rethink this in CV3-24005 (and add one for spotnana data, too)
    // if (typeof query.level2?.amount === 'number') {
    // 	level2Filter['level2.amountDue'] = query.level2.amount;
    // }

    // airfare
    if (!_.isEmpty(query.ticketNumber)) {
      level2Filter["level2.level2Data.airfare.ticketNumber"] = {
        $in: [query.ticketNumber, normalizeAirfareTicket(query.ticketNumber)],
      };
    }

    // vehicleRental
    // Currently unused. Reactivate if needed.
    // if (!!query.rentalAgreementNumber) {
    // 	level2Filter['level2.level2Data.rental.rentalAgreementNumber'] = query.rentalAgreementNumber;
    // }

    if (!_.isEmpty(spotnanaFilter)) {
      orFilter.push(spotnanaFilter);
    }
    if (!_.isEmpty(level2Filter)) {
      orFilter.push(level2Filter);
    }

    if (orFilter.length > 0) {
      filter["$or"] = orFilter;
    }

    this.ctx.logger.info("finding booking source", { filter: stringifyMongo(filter) });
    return await wrapper.findArray(filter, { readConcern: "majority" });
  }

  async getBookingSourceByExpenseIDAndSource(
    expenseID: string,
    sourceName?: BookingDataSource,
  ): Promise<IBookingSource | null> {
    const sources = await this.findBookingSources({ expenseID, sourceName });
    // expenseID+source is a unique key, so there should be at most one result
    return sources[0] || null;
  }

  async getBookingSourceByExpenseID(expenseID: string): Promise<IBookingSource[]> {
    return await this.findBookingSources({ expenseID });
  }

  async createBookingSource(booking: IBookingSource): Promise<IBookingSource> {
    if (!booking.ID) {
      throw new Error("BookingSource must have an ID. Call IBookingSource.create() first.");
    }

    if (!booking.orgID) {
      if (this.ctx.user.orgID) {
        booking.orgID = this.ctx.user.orgID;
      } else {
        throw new Error("No orgID provided in booking or context.");
      }
    }

    const wrapper = await this.getWrapper();
    return await wrapper.insert(booking);
  }

  async upsertBookingSource(booking: IBookingSource): Promise<IBookingSource> {
    if (!booking.ID) {
      throw new Error("BookingSource must have an ID. Call IBookingSource.create() first.");
    }

    if (!booking.orgID) {
      if (this.ctx.user.orgID) {
        booking.orgID = this.ctx.user.orgID;
      } else {
        throw new Error("No orgID provided in bookingSource or context.");
      }
    }
    const wrapper = await this.getWrapper();
    return await wrapper.upsert(booking);
  }

  async updateBookingSource(
    sourceID: string,
    update: UpdateFilter<Document>,
  ): Promise<IBookingSource | null> {
    const wrapper = await this.getWrapper();
    // Update the last-updated timestamp
    if (!update["$set"]) {
      update["$set"] = {} as Document;
    }
    (update["$set"] as any).updatedDateTime = new Date();
    await wrapper.updateByID(sourceID, update);
    // Return the booking with all updates applied
    return await this.getBookingSourceByID(sourceID);
  }

  async updateBookingSourceType(booking: IBookingSource): Promise<IBookingSource | null> {
    return await this.updateBookingSource(booking.ID, { $set: { type: booking.type } });
  }

  async unsetExpenseIDOnBookingSource(sourceID: string): Promise<IBookingSource | null> {
    return await this.updateBookingSource(sourceID, { $unset: { expenseID: true } });
  }

  /** handy wrapper around addEvent to save multiple events and ensure each has the expenseState */
  async addEvents(
    eventsToAdd: IBookingSourceEventsToAdd,
    expenseState: BookingSourceEventExpenseState | undefined,
  ): Promise<void> {
    if (eventsToAdd?.length > 0) {
      for (const event of eventsToAdd) {
        await this.addEvent(event.sourceID, event.event, expenseState);
      }
    }
  }

  /** Add an audit-trail/metrics event to a bookingSource */
  async addEvent(
    sourceID: string,
    event: IBookingSourceEvent,
    expenseState: BookingSourceEventExpenseState | undefined,
  ): Promise<boolean> {
    // Make sure that all events get the userID and current booking expenseState (if available)
    if (expenseState) {
      _.set(event, "values.expenseState", expenseState);
    }
    if (
      !event.values?.userID &&
      this.ctx?.user?.ID &&
      this.ctx?.user?.ID != "synthetic-user-id" &&
      this.ctx.user?.orgID != "synthetic"
    ) {
      _.set(event, "values.userID", this.ctx.user.ID);
    }

    const wrapper = await this.getWrapper();
    const result = await wrapper.insertToNestedArray(sourceID, "events", event);
    if (!result.acknowledged) {
      this.ctx.logger.error("Failed to add BookingSource audit event", { event, result });
    }
    return result.acknowledged;
  }

  /**
   * Note: this does *not* remove the source from any bookings that refer to it.
   */
  async deleteBookingSource(sourceID: string, hardDelete = false, note?: string): Promise<void> {
    const wrapper = await this.getWrapper();
    if (hardDelete) {
      await wrapper.hardDeleteByID(sourceID);
    }
    await wrapper.deleteByID(sourceID, { note });
  }

  async deleteAllBookingSources(): Promise<void> {
    if (!this.ctx?.params?.IsUnitTest) {
      throw new Error("This method only works in unit tests");
    }
    const wrapper = await this.getWrapper();
    await wrapper.hardDeleteAll();
  }
}
