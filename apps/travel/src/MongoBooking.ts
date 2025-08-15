import _ from "lodash";
import type {
  ClientSession,
  Document,
  Filter,
  FindOptions,
  TransactionOptions,
  UpdateFilter,
  WithTransactionCallback,
} from "mongodb";

import {
  Airlines,
  BookingDataSource,
  BookingType,
  type IBooking,
  type IBookingMatchResults,
  type IBookingSourceID,
} from "@core/center-sdk";
import { CIDError, Time, type IContext } from "@core/common";
import { Trace } from "@core/logger";
import {
  DefaultTransformer,
  fromDate,
  fromMongoUUID,
  revertToStringID,
  stringifyMongo,
  toDate,
  toMongoUUID,
  transformToMongoID,
  type MongoInstance,
  type MongoUUID,
  type MongoWrapper,
} from "@core/mongo";

import { Booking, type IBookingPagination } from "./Booking";
import { BookingProjector } from "./BookingProjector";
import { BookingSource, BookingSourceEventType, type IBookingSource } from "./bookingSource";
import { MongoBookingSource, type IBookingSourceEventsToAdd } from "./MongoBookingSource";
import { bookingCollection } from "./schema";

export const MANAGED_BOOKING_SOURCES = [BookingDataSource.spotnana];

export class BookingTransformer extends DefaultTransformer<Booking> {
  /** Helper function to transform the sourceIDs the raw format stored in mongo */
  public static toMongoSourceIDs(sourceIDs: IBookingSourceID[]): Document {
    if (!sourceIDs.length) {
      return [];
    }
    return sourceIDs.map((source) => {
      return {
        sourceName: source.sourceName,
        sourceID: transformToMongoID(source.sourceID.ID, source.sourceID.orgID),
        locked: source.locked,
      };
    });
  }

  public static fromMongoSourceIDs(sourceIDs: Document): IBookingSourceID[] {
    if (_.isEmpty(sourceIDs)) {
      return [];
    }
    return sourceIDs.map((source) => {
      const [ID, orgID] = revertToStringID(source.sourceID);
      const sourceID: IBookingSourceID = {
        sourceName: source.sourceName,
        // @ts-expect-error TS2322
        sourceID: { ID, orgID },
        locked: source.locked,
      };
      return sourceID;
    });
  }

  public static toMongoMatchResults(matchResults: IBookingMatchResults | null): Document | null {
    if (!matchResults?.timestamp) {
      return null;
    }
    return {
      ...matchResults,
      timestamp: toDate(matchResults.timestamp),
    };
  }

  public static fromMongoMatchResults(doc: Document | null): IBookingMatchResults | null {
    if (!doc?.timestamp) {
      return null;
    }
    return {
      ...doc,
      timestamp: fromDate(doc.timestamp),
    } as IBookingMatchResults;
  }

  constructor(ctx: IContext) {
    super(ctx, "ID", ctx.user?.orgID);
  }

  public toMongoDoc(obj: Partial<Booking>): Document {
    const etl: Document = {
      ...obj,
      sourceIDs: BookingTransformer.toMongoSourceIDs(obj.sourceIDs ?? []),
      expenseID: obj.expenseID ? toMongoUUID(obj.expenseID) : null,
      startDate: toDate(obj.startDate),
      endDate: toDate(obj.endDate),
      matchResults: BookingTransformer.toMongoMatchResults(obj.matchResults ?? null),
      createdDateTime: obj.createdDateTime ? toDate(obj.createdDateTime) : new Date(),
      updatedDateTime: new Date(),
    };
    // Apply conversions for specific nested properties
    _.set(
      etl,
      "transaction.cardID",
      etl.transaction?.cardID ? toMongoUUID(etl.transaction.cardID) : null,
    );

    _.set(
      etl,
      "transaction.merchantID",
      etl.transaction?.merchantID ? toMongoUUID(etl.transaction.merchantID) : null,
    );

    // Even a null value will be indexed and create problems with the
    // fk-expenseID unique index, so we need to delete this completely.
    // if expenseID should be removed from the booking, $unset should be used
    if (!etl.expenseID) {
      delete etl.expenseID;
    }

    if (etl.transaction?.createdDateTime) {
      etl.transaction.createdDateTime = toDate(etl.transaction.createdDateTime);
    }
    return super.toMongoDoc(etl);
  }

  public fromMongoDoc(doc: Document): Booking | null {
    const etl = super.fromMongoDoc(doc);
    if (!etl) {
      return null;
    }
    // Apply conversions for specific/nested properties
    etl.sourceIDs = BookingTransformer.fromMongoSourceIDs(etl.sourceIDs);
    etl.expenseID = etl.expenseID ? fromMongoUUID(etl.expenseID) : undefined;
    etl.startDate = fromDate(doc.startDate) ?? undefined;
    etl.endDate = fromDate(doc.endDate) ?? undefined;
    etl.matchResults = BookingTransformer.fromMongoMatchResults(doc.matchResults);
    etl.createdDateTime = fromDate(doc.createdDateTime) ?? undefined;
    etl.updatedDateTime = fromDate(doc.updatedDateTime) ?? undefined;
    etl.isUnmanaged = _.isBoolean(doc.isUnmanaged) ? doc.isUnmanaged : false;
    _.set(
      etl,
      "transaction.cardID",
      etl.transaction?.cardID ? fromMongoUUID(etl.transaction.cardID) : null,
    );
    _.set(
      etl,
      "transaction.merchantID",
      etl.transaction?.merchantID ? fromMongoUUID(etl.transaction.merchantID) : null,
    );

    if (etl.transaction?.createdDateTime)
      etl.transaction.createdDateTime = fromDate(doc.transaction.createdDateTime) ?? undefined;
    return Booking.createFromJson(etl as IBooking);
  }
}

export type IFindBookingsParams = {
  // orgID?: MongoUUID; orgID is enforced via context of the mongo connection
  ID?: MongoUUID;

  // Parameters specific to certain booking types. These are separated to
  // support overlapping names like checkoutDate.
  airfare?: {
    airline?: string;
    ticketNumber?: string;
  };
  amount?: number;
  endDate?: Date;

  expenseID?: string;
  hotel?: Record<string, string | number>;
  isOOP?: boolean;
  isUnmanaged?: boolean;

  limit?: string | number;
  offset?: string;

  rail?: Record<string, string | number>;
  spenderUserID?: string;
  startDate?: Date;

  // Parameters specific to TMC bookings
  tmc?: {
    /** e.g. spotnana's pnrID */
    bookingID?: string;
    tripID?: string;
  };

  tmcName?: string;
  travelerUserID?: string;
  type?: BookingType;
  vehicleRental?: {
    checkoutDate?: string;
    rentalAgreementNumber?: string;
    rentalCompany?: string;
  };
  withExpense?: boolean;
  withoutExpense?: boolean;
};

export class MongoBooking {
  private wrapper: MongoWrapper<Booking> | undefined;

  constructor(private ctx: IContext) {}

  /**
   * This provides access to the "raw" wrapper instance. It's normally
   * private but is used by BookingMatcher so its lengthy/complex queries
   * don't make MongoBooking too cluttered.
   */
  public async getWrapper(): Promise<MongoWrapper<Booking>> {
    if (!this.wrapper) {
      if (!this.ctx?.params?.MongoInstance) {
        throw new CIDError("MongoInstance instance was not initialized on ctx");
      }
      const instance = this.ctx.params.MongoInstance as MongoInstance;
      this.wrapper = await instance.getWrapper<Booking>(
        bookingCollection.name,
        new BookingTransformer(this.ctx),
      );
    }
    return this.wrapper;
  }

  public async startSession(): Promise<ClientSession> {
    const wrapper = await this.getWrapper();
    return await wrapper.startSession();
  }

  public async withTransaction<T = any>(
    fn: WithTransactionCallback<T>,
    options?: TransactionOptions,
  ): Promise<T> {
    const wrapper = await this.getWrapper();
    return await wrapper.withTransaction<T>(fn, options);
  }

  async getAllBookings(limit?: number): Promise<Booking[]> {
    const wrapper = await this.getWrapper();
    return await wrapper.findArray({}, { limit, readConcern: "majority" });
  }

  async getBookingByID(bookingID: string): Promise<Booking | null> {
    const wrapper = await this.getWrapper();
    return await wrapper.findByID(bookingID, { readConcern: "majority" });
  }

  async getBookingBySourceID(sourceID: string): Promise<Booking | null> {
    const wrapper = await this.getWrapper();
    const filter = {
      "sourceIDs.sourceID": transformToMongoID(sourceID, this.ctx.user?.orgID),
    };
    return (await wrapper.findArray(filter, { readConcern: "majority" }))?.[0] || null;
  }

  async getBookingsBySourceIDs(sourceIDs: string[]): Promise<Booking[]> {
    const wrapper = await this.getWrapper();
    const transformedIDs = sourceIDs.map((sourceID) =>
      transformToMongoID(sourceID, this.ctx.user?.orgID),
    );
    return await wrapper.findArray(
      { "sourceIDs.sourceID": { $in: transformedIDs } },
      { readConcern: "majority" },
    );
  }

  /**
   * Gets all bookingIDs in the current org context, optionally filtering by
   * createdDateTime or updatedDateTime or type.
   * This is mostly intended as a utility function for BookingTasks.
   */
  async getBookingIDs(
    startDate?: Date | null,
    endDate?: Date | null,
    type?: BookingType | null,
  ): Promise<string[]> {
    const wrapper = await this.getWrapper();
    const andFilter: object[] = [];
    if (!_.isNil(startDate)) {
      andFilter.push({ createdDateTime: { $gte: startDate } });
    }
    if (!_.isNil(endDate)) {
      andFilter.push({ createdDateTime: { $lte: endDate } });
    }

    const filter = {};
    if (!_.isEmpty(andFilter)) {
      filter["$and"] = andFilter;
    }

    if (!_.isNil(type)) {
      filter["type"] = type;
    }
    const result: any[] = await wrapper.findArray(filter, {
      projection: { "_id.ID": 1 },
      readConcern: "majority",
    });
    return result.map((r) => r.ID);
  }

  /**
   * Similar to getBookingIDs but queries for:
   *    - unmarked isUnmanaged bookings (excludes isOOP as well)
   *    - w/o sources from TMC
   *    - associated to an expenseID
   *
   * Query window is the last run - 10 minutes, until Date.now() - 10 minutes
   * Ensures that new bookings will have an opportunity to be matched
   */
  async getUnmatchedExpenseBookingIDs(startDate: string, endDate: string): Promise<string[]> {
    const wrapper = await this.getWrapper();
    const modifiedStartDate = Time.parseDateTime(startDate)?.minus({ minutes: 10 }).toJSDate();
    const modifiedEndDate = Time.parseDateTime(endDate)?.minus({ minutes: 10 }).toJSDate();
    const query = {
      // These three properties trigger the `ix-bookingMatchTuningStats` index
      "sourceIDs.sourceName": BookingDataSource.level2,
      createdDateTime: { $gte: modifiedStartDate, $lte: modifiedEndDate },
      type: { $in: [BookingType.airfare, BookingType.hotel, BookingType.vehicleRental] },
      // The rest are for filtering
      isUnmanaged: false,
      expenseID: { $ne: null },
      isOOP: false,
      "tmc.hasTMC": false,
    };

    this.ctx.logger.verbose("getUnmatchedExpenseBookingIDs", { query: stringifyMongo(query) });

    const result: any[] = await wrapper.findArray(query, {
      projection: { "_id.ID": 1 },
      readConcern: "majority",
    });
    return result.map((r) => r.ID);
  }

  getBookingsFilter(query: IFindBookingsParams): Filter<Document> {
    const filter: Filter<Document> = {};
    const orFilter: object[] = [];
    if (query.ID) {
      filter["_id.ID"] = query.ID;
    }
    if (query.withExpense) {
      filter.expenseID = { $ne: null }; // Will match "" so we need to be careful to always write nulls
    } else if (query.withoutExpense) {
      filter.expenseID = { $eq: null }; // Also matches $exists:false
    } else if (query.expenseID) {
      filter.expenseID = toMongoUUID(query.expenseID);
    }

    if (query.isUnmanaged === false) {
      filter["$and"] = filter["$and"] ?? [];
      // support undefined isUnmanaged properties
      filter["$and"].push({ $or: [{ isUnmanaged: { $exists: false } }, { isUnmanaged: false }] });
    } else if (query.isUnmanaged === true) {
      filter.isUnmanaged = query.isUnmanaged;
    }

    if (query.isOOP === false) {
      filter["$and"] = filter["$and"] ?? [];
      filter["$and"].push({ $or: [{ isOOP: { $exists: false } }, { isOOP: query.isOOP }] });
    } else if (query.isUnmanaged === true) {
      filter.isOOP = query.isOOP;
    }

    if (query.type) {
      filter.type = query.type;
      switch (query.type) {
        case BookingType.airfare:
          if (query.airfare?.airline) {
            const escapedAirlineName = _.escapeRegExp(query.airfare.airline);
            orFilter.push(
              { "airfare.issuingCarrier": Airlines.normalizeCarrierCode(query.airfare?.airline) },
              {
                "airfare.issuingCarrierName": {
                  $regex: escapedAirlineName,
                  $options: "i",
                },
              },
            );
          }
          break;
        case BookingType.vehicleRental:
          if (query.vehicleRental?.rentalAgreementNumber) {
            orFilter.push({
              "vehicleRental.rentalAgreementNumber": query.vehicleRental?.rentalAgreementNumber,
            });
          }
          if (query.vehicleRental?.checkoutDate) {
            orFilter.push({ "vehicleRental.checkoutDate": query.vehicleRental?.checkoutDate });
          }

          if (query.vehicleRental?.rentalCompany) {
            // TODO: project expense.merchant things into Bookings
            orFilter.push({ "vehicleRental.rentalCompany": query.vehicleRental?.rentalCompany });
          }
          break;
      }
    }
    if (query.spenderUserID) {
      orFilter.push({ spenderUserID: query.spenderUserID }, { userID: query.spenderUserID });
    }
    if (query.travelerUserID) {
      filter.userID = query.travelerUserID;
    }
    if (query.tmcName) {
      filter["sourceIDs.sourceName"] = query.tmcName;
    }
    if (query.tmc?.bookingID) {
      filter["tmc.bookingID"] = query.tmc.bookingID;
    }
    if (query.tmc?.tripID) {
      filter["tmc.tripID"] = query.tmc.tripID;
    }

    // Catch bookings that overlap with the provided date restrictions. Since
    // we don't always have both dates in the db, we always have to compare
    // both dates instead of simply catching bookings that end after
    // query.startDate and/or start before query.endDate.
    if (query.startDate) {
      filter["$and"] = filter["$and"] ?? [];
      filter["$and"].push({
        $or: [{ startDate: { $gte: query.startDate } }, { endDate: { $gte: query.startDate } }],
      });
    }
    if (query.endDate) {
      filter["$and"] = filter["$and"] ?? [];
      filter["$and"].push({
        $or: [{ startDate: { $lte: query.endDate } }, { endDate: { $lte: query.endDate } }],
      });
    }
    if (orFilter.length) {
      filter["$or"] = orFilter;
    }

    return filter;
  }

  async findBookings(
    query: IFindBookingsParams,
    options?: FindOptions<Document>,
  ): Promise<Booking[]> {
    const wrapper = await this.getWrapper();
    const filter: Filter<Document> = this.getBookingsFilter(query);
    this.ctx.logger.verbose("finding bookings", { filter });
    return await wrapper.findArray(filter, options);
  }

  async findBookingsWithPagination(
    query: IFindBookingsParams,
    options?: FindOptions<Document>,
  ): Promise<IBookingPagination> {
    const wrapper = await this.getWrapper();
    const filter: Filter<Document> = this.getBookingsFilter(query);
    const aggregation: any = [
      {
        $match: filter,
      },
      {
        $sort: {
          createdDateTime: -1,
          "_id.ID": -1,
        },
      },
      {
        $facet: {
          totalCount: [
            {
              $count: "count",
            },
          ],
          items: [],
        },
      },
    ];
    if (query?.offset) {
      const [date, id] = query.offset.split("|");
      aggregation[2].$facet.items.push({
        $match: {
          $or: [
            {
              createdDateTime: {
                $lt: date ? toDate(date) : null,
              },
            },
            {
              createdDateTime: date ? toDate(date) : null,
              "_id.ID": {
                // @ts-expect-error TS2345
                $lt: toMongoUUID(id),
              },
            },
            {
              createdDateTime: null,
            },
            {
              createdDateTime: {
                $exists: false,
              },
            },
          ],
        },
      });
    }
    aggregation[2].$facet.items.push({
      $limit: Number(query.limit),
    });
    this.ctx.logger.verbose("Aggregation query:", { aggregation });

    let result: any = await wrapper.aggregateArray(aggregation, options);
    result = {
      ...result[0],
      items:
        result?.[0]?.items?.map((doc: any) => {
          const [ID, orgID] = revertToStringID(doc._id);
          return {
            ...doc,
            ID,
            orgID,
          };
        }) ?? [],
    };

    const lastItem = result?.items[result?.items?.length - 1];
    const offset =
      result?.items.length < Number(query.limit)
        ? null
        : `${fromDate(lastItem?.createdDateTime) ?? null}|${lastItem?._id?.ID}`;

    return {
      items: result?.items,
      count: result?.items?.length,
      // @ts-expect-error TS2322
      offset,
      totalCount: result?.totalCount?.[0]?.count,
    };
  }

  async getBookingByExpenseID(expenseID: string): Promise<Booking | null> {
    const bookings = await this.findBookings({ expenseID }, { readConcern: "majority" });
    // expenseID is a unique key, so there should be at most one result
    return bookings[0] || null;
  }

  async createBooking(booking: Booking): Promise<Booking> {
    if (!booking.ID) {
      throw new CIDError("Booking must have an ID. Call Booking.create() first.");
    }

    if (!booking.orgID) {
      if (this.ctx.user.orgID) {
        booking.orgID = this.ctx.user.orgID;
      } else {
        throw new CIDError("No orgID provided in booking or context.");
      }
    }

    const wrapper = await this.getWrapper();
    return await wrapper.insert(booking);
  }

  async upsertBooking(booking: Booking, unsetFields?: string[]): Promise<Booking> {
    if (!booking.ID) {
      throw new CIDError("Booking must have an ID. Call Booking.create() first.");
    }

    if (!booking.orgID) {
      if (this.ctx.user.orgID) {
        booking.orgID = this.ctx.user.orgID;
      } else {
        throw new CIDError("No orgID provided in booking or context.");
      }
    }

    const wrapper = await this.getWrapper();
    return await wrapper.upsert(booking, { unsetFields });
  }

  async updateBooking(bookingID: string, update: UpdateFilter<Document>): Promise<Booking> {
    const wrapper = await this.getWrapper();
    // Update the last-updated timestamp
    if (!update["$set"]) {
      update["$set"] = {} as Document;
    }
    (update["$set"] as any).updatedDateTime = new Date();
    await wrapper.updateByID(bookingID, update);
    // Return the booking with all updates applied
    // @ts-expect-error TS2322
    return await this.getBookingByID(bookingID);
  }

  async updateBookingType(booking: Booking): Promise<Booking> {
    return await this.updateBooking(booking.ID, { $set: { type: booking.type } });
  }

  /**
   * Detaches a source from a Booking. Additionally:
   * - User sources are ignored (no-op) as they cannot be detached.
   * - Non-locked sources (e.g. TMC) are put into a new Booking container
   * - All non-TMC sources on OOP expenses are deleted
   * - The booking will be re-projected but NOT saved (except for the sourceID removed) in order to
   *   avoid db churn if the caller will have additional changes
   *
   * Note that some exceptions thrown will include `details.reason` so calling code can choose
   * to route them to specific user-friendly responses.
   */
  async detachSource(
    bookingInput: Booking,
    sourceID: string,
    /** Transfer detached source to a new Booking? */
    transferToNewBooking = true,
    /** create sourceEvent(s)? Set to false if creating the events elsewhere (e.g. see BookingMatcher.consolidateMatches) */
    createSourceEvents = true,
    /** Note to attach to the sourceEvent(s) created by this call */
    sourceNote?: string,
    /** For the sourceEvent, to indicate if this detach was requested by a user */
    isUserRequest = false,
    /** Existing mongoSource instance. If not provided, a new one will be instantiated for this method call */
    mongoSourceInput?: MongoBookingSource,
  ): Promise<[Booking, Booking | null]> {
    let booking = bookingInput;

    // find the source in the booking
    const bookingSourceID = booking.sourceIDs.find((s) => s.sourceID.ID === sourceID);
    if (!bookingSourceID) {
      // Already detached. Just return.
      return [booking, null];
    }

    // User source can never be detached, but safer to ignore rather than treat as an error
    if (bookingSourceID.sourceName === BookingDataSource.user) {
      return [booking, null];
    }

    // A booking must have at least one source.
    if (booking.sourceIDs.length === 1) {
      const err = new CIDError("Booking only has 1 source", {
        details: { reason: "onlyOneSource" },
      });
      Trace.exception(err, {
        extra: {
          explanation:
            "There should be no case where the UI allows removing the final source from a Booking",
          level: "warning",
        },
      });
      this.ctx.logger.warn(err.message, {
        bookingID: booking.ID,
        sourceName: bookingSourceID.sourceName,
        sourceID,
      });
      throw err;
    }

    // We'll need to do a deeper check on the source to make sure it's not locked from the other side, too.
    // We will also need to create a new booking to hold this source after it's been detached.
    const mongoSource = mongoSourceInput ?? new MongoBookingSource(this.ctx);
    let source = await mongoSource.getBookingSourceByID(sourceID);

    // Some special handling for locked sources (which may be ok to detach for OOP expenses)
    if (source?.expenseID || bookingSourceID.locked) {
      if (!booking.isOOP) {
        const err = new CIDError("Source is locked to this booking", {
          details: { reason: "locked" },
        });
        Trace.exception(err, {
          extra: {
            explanation:
              "There should be no case where the UI allows removing a locked source from a Booking",
            level: "warning",
          },
        });
        this.ctx.logger.warn(err.message, {
          bookingID: booking.ID,
          sourceName: bookingSourceID.sourceName,
          sourceID,
        });
        throw err;
      } else if (source && BookingSource.isTMCSource(source)) {
        // OOP TMC bookings should not be locked, but just in case let's ensure this is cleared out.
        source.expenseID = undefined;
      } else {
        // When detaching non-TMC sources from OOP bookings, they should just be deleted.
        // Make sure we save the sourceEvents first, in case deleting the source below will prevent us from doing so
        const sourceEvents: IBookingSourceEventsToAdd = [
          {
            sourceID,
            event: BookingSource.constructEvent(BookingSourceEventType.detach, {
              isUserRequest,
              detachType: "delete",
              note: `${sourceNote ? sourceNote + ";" : ""}unwantedOOPNonTMCSource`,
              previousBookingID: booking?.ID,
            }),
          },
        ];
        await mongoSource.addEvents(sourceEvents, booking.expenseState());
        // This is probably safe to hard delete, but let's leave it as a soft-delete for now in case there are post-deploy issues.
        if (source) await mongoSource.deleteBookingSource(source.ID);
        source = null;
      }
    }

    // First, delete the source from the current booking, so we don't create a collision
    // when possibly adding it to a new Booking.
    booking.sourceIDs = booking.sourceIDs.filter((item) => item.sourceID.ID !== sourceID);
    const wrapper = await this.getWrapper();
    await wrapper.deleteFromNestedArray({
      id: booking.ID,
      arrayName: "sourceIDs",
      item: {
        sourceID: transformToMongoID(bookingSourceID.sourceID.ID, bookingSourceID.sourceID.orgID),
      },
    });

    // Re-project the booking, but let the caller decide when to save it.
    // @ts-expect-error TS2322
    booking = await BookingProjector.project(booking, mongoSource);

    // If we still have a source record to deal with, insert it into a new Booking container.
    // @ts-expect-error TS2322
    let newBooking: Booking = null;
    if (source) {
      if (transferToNewBooking === true) {
        newBooking = Booking.createFromSource(BookingSource.fromJSON(source));
        newBooking = await this.createBooking(
          // @ts-expect-error TS2345
          await BookingProjector.project(newBooking, mongoSource),
        );
        this.ctx.logger.info("Detached source assigned to new Booking", {
          origBookingID: booking.ID,
          newBookingID: newBooking.ID,
          sourceName: newBooking.sourceIDs[0]?.sourceName,
        });
      }

      // Make sure to log the events on the BookingSourceData itself
      if (createSourceEvents) {
        const sourceEvents: IBookingSourceEventsToAdd = [
          {
            sourceID,
            event: BookingSource.constructEvent(BookingSourceEventType.detach, {
              isUserRequest,
              detachType: newBooking?.ID ? "mergeTo" : "delete",
              note: sourceNote,
              previousBookingID: booking?.ID,
              bookingID: newBooking?.ID,
            }),
          },
        ];
        if (newBooking?.ID) {
          sourceEvents.push({
            sourceID,
            event: BookingSource.constructEvent(BookingSourceEventType.attach, {
              isUserRequest,
              note: sourceNote,
              bookingID: newBooking.ID,
              previousBookingID: booking.ID,
              attachType: "default",
              attachConfidence: null,
            }),
          });
        }
        await mongoSource.addEvents(sourceEvents, newBooking.expenseState());
      }
    }

    // Return the booking with all updates applied, along with the potential new booking we just created
    return [booking, newBooking];
  }

  async attachSource(
    booking: Booking,
    source: IBookingSource,
    lockedInput: boolean,
  ): Promise<Booking> {
    let locked = lockedInput;

    if (!!booking.expenseID && !!source.expenseID && booking.expenseID != source.expenseID) {
      const errMsg = "Attempt to attach source with mismatched expenseID";
      this.ctx.logger.error(errMsg, { bookingID: booking.ID, sourceID: source.ID });
      throw new CIDError(errMsg);
    }
    if (
      !!booking.spenderUserID &&
      !!source.spenderUserID &&
      booking.spenderUserID != source.spenderUserID
    ) {
      const errMsg = "Attempt to attach source with mismatched spenderUserID";
      this.ctx.logger.error(errMsg, { bookingID: booking.ID, sourceID: source.ID });
      throw new CIDError(errMsg);
    }

    // We can't trust level2 to match user-controlled sources, but we should still log this so it can be tracked.
    if (!!booking.userID && !!source.userID && booking.userID != source.userID) {
      const errMsg = "Attempt to attach source with mismatched traveler userID";
      this.ctx.logger.error(errMsg, { bookingID: booking.ID, sourceID: source.ID });
      Trace.exception(new CIDError(errMsg), {
        extra: { bookingID: booking.ID, sourceID: source.ID },
      });
    }

    // Sources with an expenseID should be auto-locked.
    if (source.expenseID) {
      if (!locked) {
        // Log/trace an error because this is a code path that should be fixed (the caller
        // should pass locked==true), but we don't need to block execution if they forgot.
        const errMsg = "Attempt to attach source with expenseID but with locked==false";
        this.ctx.logger.error(errMsg, { bookingID: booking.ID, sourceID: source.ID });
        Trace.exception(new CIDError(errMsg), {
          extra: { bookingID: booking.ID, sourceID: source.ID },
        });
      }
      locked = true;
    }

    // Make sure this booking doesn't already have a source of this type
    const sourceIdx = _.findIndex(booking.sourceIDs, (s) => s.sourceName === source.sourceName);
    if (sourceIdx !== -1) {
      const existing = booking.sourceIDs[sourceIdx];
      // Asking to attach something that's already attached?
      if (existing?.sourceID.ID === source.ID && existing.sourceID.orgID === source.orgID) {
        // A no-op if this has the same lock state. Just return.
        if (existing.locked === locked) {
          return booking;
        }
        // We could just toggle the lock state but that feels like something that should be
        // explicitly requested via a different update method. Let's throw an error for now.
        const errStr = "Source already attached to booking, but with different lock state";
        this.ctx.logger.error(errStr, {
          bookingID: booking.ID,
          sourceName: source.sourceName,
          sourceID: source.ID,
        });
        throw new CIDError(errStr);
      }
      const errStr = `Booking already has a ${source.sourceName} source.`;
      this.ctx.logger.error(errStr, {
        bookingID: booking.ID,
        sourceName: source.sourceName,
        newSourceID: source.ID,
      });
      throw new CIDError(errStr);
    }

    // Insert the new source to the sourceIDs array. There is a constraint index that
    // should prevent the same source being attached to multiple bookings.
    const wrapper = await this.getWrapper();
    const result = await wrapper.insertToNestedArray(booking.ID, "sourceIDs", {
      sourceName: source.sourceName,
      sourceID: transformToMongoID(source.ID, source.orgID),
      locked,
    });
    if (result.matchedCount < 1) {
      const errMsg = "failed to insertToNestedArray";
      this.ctx.logger.error(errMsg, {
        bookingID: booking.ID,
        sourceName: source.sourceName,
        newSourceID: source.ID,
      });
      throw new CIDError(errMsg);
    }

    // Return the booking with all updates applied
    // @ts-expect-error TS2322
    return await this.getBookingByID(booking.ID);
  }

  async deleteBooking(bookingID: string, hardDelete = false, note?: string): Promise<void> {
    const wrapper = await this.getWrapper();
    if (hardDelete) {
      if (!this.ctx?.params?.IsUnitTest && !this.ctx?.params?.IsIntegrationTest) {
        throw new CIDError(
          "This method only works with hardDelete==true in unit/integration tests",
        );
      }
      await wrapper.hardDeleteByID(bookingID);
    }
    await wrapper.deleteByID(bookingID, { note });
  }

  async deleteAllBookings(): Promise<void> {
    if (!this.ctx?.params?.IsUnitTest) {
      throw new CIDError("This method only works in unit tests");
    }
    const wrapper = await this.getWrapper();
    await wrapper.hardDeleteAll();
  }

  async mergeBookings<T extends BookingType>({
    into,
    from,
    takeSources = [...Object.values(BookingDataSource)],
    overwriteSource = true,
  }: {
    from: Booking<T>;
    into: Booking<T>;
    overwriteSource?: boolean;
    takeSources?: BookingDataSource[];
  }): Promise<{ booking: Booking<T>; changed: boolean }> {
    const mergedBooking: Booking<T> = _.cloneDeep(into);
    const src: Booking<T> = _.cloneDeep(from);
    const setOfSources = new Set<BookingDataSource>(takeSources);
    let changed = false;
    for (const bookingSource of src.sourceIDs) {
      const { sourceName, locked } = bookingSource;
      // are we interested in taking this source?
      if (setOfSources.has(sourceName)) {
        if (locked) {
          throw new CIDError("BAD MERGE: Booking source is locked to another booking");
        }

        // do we already have info from this kind of source?
        const idxOfSource = mergedBooking.sourceIDs.findIndex(
          (item) => item.sourceName === sourceName,
        );
        if (idxOfSource >= 0) {
          // throw if we explicitly aren't allowed to overwrite
          if (!overwriteSource)
            throw new CIDError(
              `BAD MERGE: Booking ${mergedBooking.ID} already has source from ${sourceName}`,
            );

          // throw if our version is locked
          if (mergedBooking.sourceIDs[idxOfSource]?.locked) {
            throw new CIDError(
              `BAD MERGE: Booking ${mergedBooking.ID} already has a locked source from ${sourceName}`,
            );
          }
          // remove from result
          mergedBooking.sourceIDs.splice(idxOfSource);
        }
        changed = true;
        // add to result
        mergedBooking.sourceIDs.push(bookingSource);
        // remove from src
        src.sourceIDs = src.sourceIDs.filter((item) => item !== bookingSource);

        // to make sure, if booking has a travel source will set isUnmanaged to false
        if (
          mergedBooking.isUnmanaged &&
          [BookingDataSource.spotnana, BookingDataSource.amadeus].includes(sourceName)
        ) {
          mergedBooking.isUnmanaged = false;
        }
      }
    }

    if (changed) {
      this.ctx.logger.info("Booking changed", {
        original: into,
        updated: mergedBooking,
      });
      // we changed something, so update DB
      await this.withTransaction(async () => {
        const wrapper = await this.getWrapper();
        // delete booking if orphaned otherwise update it
        await (src.sourceIDs.length === 0
          ? wrapper.hardDeleteByID(src.ID)
          : this.upsertBooking(src));
        await this.upsertBooking(mergedBooking);
      });
    }

    return {
      booking: mergedBooking,
      changed,
    };
  }
}
