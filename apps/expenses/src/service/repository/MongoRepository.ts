import type { bool } from "aws-sdk/clients/signer";
import _ from "lodash";
import moment from "moment";
import type { Document, Filter } from "mongodb";
import * as uuid from "uuid";

import { filterGetPropertyArray } from "@core/api";
import {
  ALL_EXPENSE_STATUSES,
  BookingType,
  FieldUIType,
  Forms,
  ReimbursementStatus,
  REVIEWED_NOT_ARCHIVED_STATUSES,
  REVIEWED_STATUSES,
  TravelInsightsViewName,
  type ExpenseStatusType,
  type IAttendee,
  type IDwollaFields,
  type IExpense,
  type IField,
  type IListItem,
  type IParentExpense,
  type ITripExpenses,
  type ITripsRelatedExpenses,
  type TUserWithReimbursementExpenses,
} from "@core/center-sdk";
import {
  AccessChecker,
  CIDError,
  Constraints,
  DateTime,
  Permissions,
  RoleCode,
  Time,
  Utils,
  type IContext,
  type IUserCostCenter,
} from "@core/common";
import type { IDBEventItem } from "@core/dynamodb";
import type { IESPagedResponse } from "@core/elastic";
import { Trace } from "@core/logger";
import {
  fromDate,
  fromMongoUUID,
  isRetryableMongoError,
  MongoInstance,
  NullTransformer,
  ProtectedFields,
  stringifyMongo,
  toDate,
  toMongoUUID,
  transformToMongoID,
  type IMongoConfig,
  type MongoPaths,
  type MongoUUID,
} from "@core/mongo";
import { ApiResponse } from "@core/service";

import { EXCLUDED_FIELDS_FROM_CUSTOM_FIELDS } from "../consts";
import { CostCenters } from "../CostCenters";
import { EventStore } from "../EventStore";
import { Expenses } from "../Expenses";
import { ExpenseTypeCollection } from "../ExpenseTypeRecommender/ExpenseTypeCollection";
import { Recommendation } from "../ExpenseTypeRecommender/Recommendation";
import { ExpenseTypes } from "../ExpenseTypes";
import { isReversedOffset } from "../helpers";
import { MongoExpense, type CountType, type IApiResponse } from "../MongoExpense";
import MongoSpenderKPI from "../MongoSpenderKPI";
import { PivotTypes, type SpendSummary } from "../PivotTypes";
import { ReceiptsDataProcessor } from "../ReceiptsDataProcessor";
import {
  ExpenseMatchType,
  SearchExpensesViewName,
  SortOrderMongo,
  SortOrderType,
  SpendKPIViewType,
  ViewName,
  type ExpenseHubParams,
  type GetExpensesParams,
  type GetExpensesPrivateParams,
  type GetMyExpensesRequestOptions,
  type IExtendedExpense,
  type IPurposesResponse,
  type ISpendByPivotTypeFacet,
  type ISpendKPIFacet,
  type IStaleAuthorizedParams,
  type IStatusCodeResponse,
  type IUpdateUserNameParams,
  type MergeExpenseTypeRecommenderDataOptions,
  type PaginationParams,
  type PivotTypeFilter,
  type PropsSpenderKPI,
  type RecommendationMatch,
  type RecommendationOutput,
  type ResultSpenderKPI,
  type SearchExpensesRequestOptions,
} from "../Types";
import {
  flagQueries,
  getFlagQueriesByFilter,
  isASplit,
  isNotASplit,
  readyToViewOnExpenseHub,
  readyToViewOnInsights,
  readyToViewOnInsightsReport,
  viewQueries,
} from "../viewMongoQueries";
import { ExpenseRepository } from "./ExpenseRepository";
import {
  DEFAULT_SIZE_LIMIT,
  DEFAULT_SORT_FIELD,
  fetchSortFieldAndDirection,
  getFilterValuesArray,
  getNameIDMaps,
  getReimbursementFilterValues,
  isNeedToSendExpenseToTinybird,
  prepareFilterValue,
  splitFilterValues,
} from "./helpers";
import MongoSortHelper from "./MongoSortHelper";

export const PRIMARY_SORT_FIELD_NAME = "primarySortValue";
export const SECONDARY_SORT_FIELD_NAME = "_id.ID";

const rideshareMCC = "4121";

type IPagedQuery = {
  isReversed?: boolean;
  limit?: number;
  offset?: string;
  sortField?: string;
};

type IGetExpensesQueries = {
  filterQuery: Filter<Document> | null;
  spanName: string;
  viewQuery: Filter<Document>;
  hasRegexpFilters?: boolean;
  hasReimbursementFilters?: boolean;
  omitConstraints?: boolean;
};

type IParsedFilter = {
  operator: string;
  property: string;
  value: any;
};

type IFilter = {
  operator: string;
  value: any;
  noSplitsProp?: string;
  property?: string;
  splitsProp?: string;
};

type IParsedFiltersMap = Record<string, IParsedFilter>;

// Format in which expense document is stored in MongoDB
type IMongoExpense = IParentExpense & {
  approvers: { user: { name: string } }[];
  splits: {
    costCenter: { ID: { ID: string } };
    expenseType: { ID: { ID: string } };
  }[];
  user: { name: string; userID: { ID: string } };
};

const REIMBURSEMENT_STATUSES = new Set([
  "Reimbursable",
  "Paid - Direct",
  "Paid - Indirect",
  "Payment Error",
  "Pending Payment",
  "Pending Transfer",
  "Denied Payment",
  "Unpaid",
  "Payment Requested",
  "Payment Cancelled",
]);

export class MongoRepository extends ExpenseRepository {
  private orgFieldsCache: Record<string, IField[]> = {};

  // @ts-expect-error TS2564
  private _lastExpensesResponse: IESPagedResponse<IExpense>;

  private readonly groupByStatusQuery = [
    {
      $group: {
        _id: "$status",
        code: { $first: "$status" },
        count: { $count: {} },
      },
    },
    {
      $project: {
        _id: 0,
      },
    },
  ];

  async get(expenseID: string): Promise<IExtendedExpense | null> {
    const mongo = new MongoExpense(this.ctx);
    const result = await mongo.getById(expenseID, { preferPrimary: true });

    return result;
  }

  async update(expense: IExpense): Promise<void> {
    const mongo = new MongoExpense(this.ctx);
    await mongo.upsert(expense);
  }

  async updateUserName({
    orgID,
    userID,
    firstName,
    lastName,
    fullName,
  }: IUpdateUserNameParams): Promise<void> {
    const mongo = new MongoExpense(this.ctx);
    const sharedFilter = {
      "_id.orgID": toMongoUUID(orgID),
    };
    await mongo.updateMany(
      {
        ...sharedFilter,
        "user.userID.ID": userID,
      },
      {
        $set: {
          "user.firstName": firstName,
          "user.lastName": lastName,
          "user.name": fullName,
        },
      },
    );

    await mongo.updateMany(
      {
        ...sharedFilter,
        "approvers.user.userID.ID": userID,
      },
      { $set: { "approvers.$[approver].user.name": fullName } },
      { arrayFilters: [{ "approver.user.userID.ID": userID }] },
    );

    await mongo.updateMany(
      {
        ...sharedFilter,
        "rejectedBy.userID.ID": userID,
      },
      {
        $set: {
          "rejectedBy.name": fullName,
        },
      },
    );

    await mongo.updateMany(
      {
        ...sharedFilter,
        "approvedBy.userID.ID": userID,
      },
      {
        $set: {
          "approvedBy.name": fullName,
        },
      },
    );
  }

  async delete({ expenseID, note }: { expenseID: string; note: string }): Promise<void> {
    const mongo = new MongoExpense(this.ctx);
    await mongo.delete(expenseID, { note });
  }

  async deleteAllExpensesIn({ orgID, note }: { note: string; orgID: string }): Promise<void> {
    const mongo = new MongoExpense(this.ctx);
    const tasks = [
      // Soft-delete the requested org's expenses
      mongo.deleteMany(
        {
          "_id.orgID": toMongoUUID(orgID),
        },
        { note },
      ),
      // Hard-delete older soft-deleted expenses in this org
      mongo.hardDeleteMany({
        "_id.orgID": toMongoUUID(orgID),
        "_deleted.dateTime": { $lte: DateTime.now().minus({ days: 7 }).toJSDate() },
      }),
    ];
    await Promise.all(tasks);
  }

  async deleteExpensesIn({
    orgID,
    expenseIDs,
    note,
  }: {
    expenseIDs: string[];
    note: string;
    orgID: string;
  }): Promise<void> {
    if (!expenseIDs?.length) {
      return;
    }
    const mongo = new MongoExpense(this.ctx);
    const tasks = [
      // Soft-delete the requested org's expenses
      mongo.deleteMany(
        {
          "_id.orgID": toMongoUUID(orgID),
          "_id.ID": { $in: expenseIDs },
        },
        { note },
      ),
      // Hard-delete older soft-deleted expenses in this org
      mongo.hardDeleteMany({
        "_id.orgID": toMongoUUID(orgID),
        "_deleted.dateTime": { $lte: DateTime.now().minus({ days: 7 }).toJSDate() },
      }),
    ];
    await Promise.all(tasks);
  }

  async getByCorrelationID(orgID: string, correlationID: string): Promise<IExpense[]> {
    const mongo = new MongoExpense(this.ctx);
    const filter = this.addConstraintsToFilter({ transactionID: correlationID });
    return mongo.findExpenses(filter);
  }

  // We can pass expenses to the new queue here, as all expenses are processed by this method
  async handleEvents({
    events,
    snapshots,
    oldExpenses,
    skipRetry,
    changeStreamTime,
  }: {
    events: IDBEventItem[];
    snapshots: IExtendedExpense[];
    changeStreamTime?: number;
    oldExpenses?: IExpense[];
    /** Do not allow Utils.retry to retry even for what would normally be a retryable error.  */
    skipRetry?: boolean;
  }): Promise<IExtendedExpense[]> {
    const sqs = this.ctx.params!.TinyBirdEventsSQS;

    const receiptDataProcessor = new ReceiptsDataProcessor(this.ctx);
    this.ctx.logger.verbose("Handle events by Mongo repository");
    const snapshotsByID: Record<string, IExtendedExpense> = _.keyBy(snapshots, "ID");
    const oldSnapshotsByID: Record<string, IExpense> = _.keyBy(oldExpenses, "ID");
    const eventsByID: Record<string, IDBEventItem[]> = {};
    const snapshotIDs = Object.keys(snapshotsByID);
    let latestEventTimeStamp: string | undefined = undefined;
    const timeStampsMap: Record<string, boolean> = {};
    for (const event of events) {
      const key: string = (event.data as IExpense).ID;
      if (eventsByID[key]) {
        eventsByID[key]!.push(event);
      } else {
        eventsByID[key] = [event];
        if (!snapshotsByID[key]) {
          this.ctx.logger.verbose(`Cannot find snapshot for ${key} expense`);
          snapshotIDs.push(key);
        }
      }

      // If there is a timeStamp collision, update event timeStamp
      while (timeStampsMap[event.timeStamp]) {
        event.timeStamp = Time.addMilliseconds(event.timeStamp, 1);
      }
      timeStampsMap[event.timeStamp] = true;

      if (!latestEventTimeStamp || latestEventTimeStamp < event.timeStamp) {
        latestEventTimeStamp = event.timeStamp;
      }
    }
    const mongo = new MongoExpense(this.ctx);
    const updatedSnapshots: IExpense[] = [];
    for (const ID of snapshotIDs) {
      const snapshot = snapshotsByID[ID]!;
      this.ctx.logger.verbose(`Took snapshot ${ID}`);
      const snapshotEvents = eventsByID[ID];
      if (!snapshotEvents) {
        this.ctx.logger.warn(`Cannot find events for ${ID} expense`);
        continue;
      }
      const hasCreateEvent = snapshotEvents.some(
        (ev) => ev.eventType === "create" && ev.entityType === "expense",
      );
      let lastEventTimeStamp: string;
      if (!snapshot || hasCreateEvent) {
        // Create new expense
        this.ctx.logger.verbose("Need to project events");

        const newExpense = await EventStore.project(snapshot, snapshotEvents, this.ctx);

        const lastEvent = snapshotEvents.at(-1)!;
        lastEventTimeStamp = lastEvent.timeStamp;
        newExpense["lastEventTimeStamp"] = lastEventTimeStamp;
        this.injectSearchField(newExpense);
        await Expenses.injectNames(this.ctx, { orgID: newExpense.orgID!, expenses: [newExpense] });
        const extendedExpense = await this.injectMetaDataToExpense(newExpense);
        try {
          await mongo.create(extendedExpense);
          updatedSnapshots.push(extendedExpense);
          this.ctx.logger.verbose(`Successfully create an expense ${ID}`);
        } catch (e) {
          this.ctx.logger.error(`Error creating Expense ${ID} in MongoDB`, {
            error: CIDError.exposeErrorProperties(e),
            extendedExpense,
          });
        }
        continue;
      }
      let retry = false;
      let newSnapshot: IExtendedExpense | null = null;
      let extendedExpense: IExtendedExpense | null = null;
      let hasNoopEvent: bool | null = null;
      let unsettedFields: string[] | null = null;
      let operationType = "update";
      await Utils.retry(
        async () => {
          newSnapshot = retry ? await this.get(snapshot.ID) : _.cloneDeep(snapshot);
          if (!newSnapshot?.orgID) {
            throw new CIDError(`Snapshot ${snapshot.ID} does not have an orgID`, {
              details: { retry, origSnapshotOrgID: snapshot.orgID },
            });
          }
          const updatedSnapshot = await EventStore.project(newSnapshot, events, this.ctx);
          if (updatedSnapshot) {
            this.ctx.logger.verbose(`Update an expense ${ID} in mongo`);

            const lastEvent = snapshotEvents.at(-1)!;
            lastEventTimeStamp = lastEvent.timeStamp;
            updatedSnapshot["lastEventTimeStamp"] = lastEventTimeStamp;
            if (events.some((ev) => ev.eventType === "noop")) {
              hasNoopEvent = true;
            }

            const oldSnapshot = oldSnapshotsByID[ID];

            await Expenses.injectNames(this.ctx, {
              orgID: updatedSnapshot.orgID!,
              expenses: [updatedSnapshot],
            });
            const { unsetFields, changes } = this.getChanges(updatedSnapshot, oldSnapshot!);
            unsettedFields = unsetFields;
            extendedExpense = await this.injectMetaDataToExpense({
              ...changes,
              _sequence: newSnapshot._sequence,
            } as IExtendedExpense);

            // @ts-expect-error TS2339
            const listItems = extendedExpense._metaData?.listItems;

            // ID, newSnapshot.orgID, extendedExpense, hasNoopEvent, unsetFields
            await mongo.update({
              expenseID: ID,
              orgID: newSnapshot.orgID,
              changes: extendedExpense,
              skipTriggerEvent: !!hasNoopEvent,
              unsetFields,
              changeStreamTime,
            });
            this.ctx.logger.verbose("evaluating for RDP queue");

            await receiptDataProcessor.run(this.ctx, updatedSnapshot, events);

            // Send record to tinybird queue
            this.ctx.logger.verbose("evaluating for tinybird queue");
            if (isNeedToSendExpenseToTinybird(updatedSnapshot)) {
              try {
                // At this point, updatedSnapshot.customFieldsValueIDs contains outdated data,
                // because customFieldsValueIDs are created on the fly when we fetch the expense from MongoDB.
                // After updating the expense, we don't fetch it again, so the updated values are not loaded.
                // To get the current values, we need to use the buildCustomFieldsValueIDsMap function.
                const customFieldsValueIDs = this.buildCustomFieldsValueIDsMap(
                  updatedSnapshot,
                  listItems,
                );
                const expenseToSend = { ...updatedSnapshot, customFieldsValueIDs };
                if (expenseToSend.splits?.length) {
                  expenseToSend.splits = expenseToSend.splits.map((split) => ({
                    ...split,
                    customFieldsValueIDs: this.buildCustomFieldsValueIDsMap(split, listItems),
                  }));
                }

                this.ctx.logger.verbose("attempting to add a record to tinybird queue, ID ONLY");
                await sqs.send({
                  expenseID: ID,
                  operation: "update",
                  updatedSnapshot: expenseToSend,
                });
              } catch (error) {
                this.ctx.logger.error(
                  "Error sending expense to tinybird",
                  CIDError.exposeErrorProperties(error),
                );
              }
            }

            this.ctx.logger.verbose(`Successfully updated an expense ${ID}`);
            updatedSnapshots.push(updatedSnapshot);
          } else {
            operationType = "delete";
            this.ctx.logger.verbose(`Delete an expense ${ID} from mongo`);
            const deleteNote = events
              .map((e) => e.deleteNote)
              .filter(Boolean)
              .join("\n");
            await mongo.delete(ID, { changeStreamTime, note: deleteNote || "no note provided" });
            // Send id to tinybird queue
            try {
              await sqs.send({
                expenseID: ID,
                operation: "delete",
              });
            } catch (error) {
              this.ctx.logger.error("Error sending expenses to tinybird", {
                error: CIDError.exposeErrorProperties(error),
              });
            }
          }
        },
        (ex) => {
          retry = true;
          const error = CIDError.exposeErrorProperties(ex) as Error & Record<string, unknown>;
          const isRetryable = isRetryableMongoError(error);
          if (skipRetry || !isRetryable) {
            // If not retryable, return false so Utils.retry throws the exception to retry the event from the start
            this.ctx.logger.error(`Mongo ${operationType} cancelled due to non-retryable error`, {
              skipRetry,
              error,
              event: {
                ID,
                orgID: newSnapshot ? newSnapshot.orgID : "SNAPSHOT IS NULL",
                extendedExpense,
                hasNoopEvent,
                unsetFields: unsettedFields,
              },
            });
            return false;
          }
          this.ctx.logger.warn(
            `Retrying mongo ${operationType}. Error handling mongo expense event:`,
            {
              error,
              event: {
                ID,
                orgID: newSnapshot ? newSnapshot.orgID : "SNAPSHOT IS NULL",
              },
            },
          );
          return isRetryable;
        },
      );
    }
    return updatedSnapshots;
  }

  private getChanges(
    updatedSnapshot: IExpense,
    oldSnapshot: IExpense,
  ): { changes: Partial<IExpense>; unsetFields: string[] } {
    if (!oldSnapshot) {
      return { changes: updatedSnapshot, unsetFields: [] };
    }

    const unsetFields = new Set<string>();
    const updates: Partial<IExpense> = {};

    const keys = _.union(
      Object.keys(oldSnapshot),
      Object.keys(updatedSnapshot),
    ) as (keyof IExpense)[];

    for (const prop of keys) {
      if (!_.has(updatedSnapshot, prop)) {
        unsetFields.add(prop);
        continue;
      }
      const oldValue = oldSnapshot[prop] as unknown;
      const newValue = updatedSnapshot[prop] as unknown;
      if (!_.isEqual(oldValue, newValue)) {
        updates[prop] = newValue;
      }
    }

    // customFieldsValueIDs aren't modified by users so they will never be picked up
    // through these updates. We need to retain the ID references to use them when
    // injecting the metadata to the expense.
    if (updates.customFields) updates.customFieldsValueIDs = updatedSnapshot.customFieldsValueIDs;

    // FS-341 There is a tiny chance that the expense was reaped while processing the "settle" event.
    // Out of an abundance of caution, make sure we try to unset the _deleted soft-delete marker.
    if (updates.isTransactionSettled === true) {
      unsetFields.add(ProtectedFields.DELETED);
    }

    const splitFields = [
      "customFields",
      "policyID",
      "splits",
      "isPersonal",
      "formVersion",
      "amount",
      "attendees",
      "costCenterID",
      "expenseTypeID",
      "expenseTypeName",
      "costCenterName",
      "purpose",
      "notes",
      "flags",
      "fields",
      "exportInfo",
    ];
    // If we are updating at least one of the splitFields, make sure the update references all
    // of the fields (even if it's just the old value).
    if (splitFields.some((p) => _.has(updates, p))) {
      for (const p of splitFields) {
        if (unsetFields.has(p)) {
          continue;
        }
        if (!_.has(updates, p)) {
          updates[p] = oldSnapshot[p] as unknown;
        }
      }
    }
    // Ensure we do not unset certain properties if they are being updated inside of a split.
    const checkSplitsProps = ["customFields", "attendees", "customFieldsValueIDs"];
    for (const prop of checkSplitsProps) {
      if (updates?.[prop] || updates.splits?.some((item) => _.has(item, prop))) {
        unsetFields.delete(prop);
      }
    }

    const changes: Partial<IExpense> = {
      ID: updatedSnapshot.ID,
      events: updatedSnapshot.events,
      orgID: updatedSnapshot.orgID,
      ...updates,
    };
    return { changes, unsetFields: [...unsetFields] };
  }

  private fillMapSearchParams(mapSearchParams, expense: IExpense, fields: IField[]) {
    fields.forEach(({ property }) => {
      const [, fieldPath] = property.split(".");
      const customFieldValueID = expense.customFieldsValueIDs?.[fieldPath ?? ""];
      const value = _.get(expense, property);
      if (_.isNil(value)) return;
      mapSearchParams[property] ??= { property, listItems: [] };
      mapSearchParams[property].listItems.push(
        value.toString(),
        ...(!!value && customFieldValueID ? [customFieldValueID] : []),
      );
    });
  }

  private async injectMetaDataToExpense(expense: IExtendedExpense) {
    // Always invalidate fields cache on write operations
    const orgFields: IField[] = await Forms.getExpenseFields(this.ctx, {
      insertListItems: false,
      showDeleted: true,
    });
    if (expense.orgID) this.orgFieldsCache[expense.orgID] = orgFields;
    let listItems: IListItem[] = [];
    const customDropDownFields = orgFields.filter(
      (field) =>
        [FieldUIType.listSearch, FieldUIType.list].includes(field.uiType) &&
        field.isUserDefined &&
        !EXCLUDED_FIELDS_FROM_CUSTOM_FIELDS.includes(field.property),
    );
    const mapSearchParams: Record<string, { listItems: string[]; property: string }> = {};
    if (expense?.splits?.length) {
      expense.splits.forEach((split) =>
        this.fillMapSearchParams(mapSearchParams, split, customDropDownFields),
      );
    } else {
      this.fillMapSearchParams(mapSearchParams, expense, customDropDownFields);
    }
    const searchParams = Object.values(mapSearchParams);
    if (searchParams.length) {
      listItems = await Forms.searchListItems(this.ctx, {
        searchParams,
        showDeleted: true,
      });
    }
    const meta = {
      fields: orgFields,
      listItems,
    };
    this.ctx.logger.verbose(`Were added ${orgFields.length} fields to meta data`);
    return {
      ...expense,
      _metaData: meta,
    };
  }

  private injectSearchField(expense: IExtendedExpense): void {
    _.set(expense, "_search.ID", expense.ID);
  }

  private async generateGetInsightsReportExpensesQuery(
    params: GetExpensesPrivateParams,
  ): Promise<IGetExpensesQueries> {
    const { isOOP, orgID, statusOOP, status, view } = params;
    const isCardExpensesIncluded = isOOP !== true;
    const isReimbursableExpensesIncluded = isOOP === true || isOOP === undefined;
    const viewQuery: Filter<Document> & { $and: Filter<Document>[] } = {
      "_id.orgID": transformToMongoID(orgID),
      isTransactionSettled: true,
      _deleted: null,
      rejectedDateTime: { $exists: false },
      $and: view === SearchExpensesViewName.InsightsReport ? [] : [readyToViewOnInsightsReport],
    };

    const addToOrQuery = (queryKey: ViewName, isOOPFilter?: boolean) => {
      viewQuery.$and[0] ??= {};
      viewQuery.$and[0].$or ??= [];

      viewQuery.$and[0].$or.push({
        ...viewQueries[queryKey],
        ...((isCardExpensesIncluded && isReimbursableExpensesIncluded) || !isOOPFilter
          ? {}
          : { isOOP: !isCardExpensesIncluded }),
      });
    };

    if (view === SearchExpensesViewName.InsightsReport) {
      const statusesList = status?.split(",") || [];
      const oopStatusesList = statusOOP?.split(",") || [];

      const uniqueStatusesList = [...new Set([...statusesList, ...oopStatusesList])];

      // Loop over statuses and add appropriate queries
      for (const item of uniqueStatusesList) {
        switch (item) {
          case "unsubmitted":
            if (isCardExpensesIncluded) addToOrQuery(ViewName.InsightsUnsubmitted);
            break;
          case "submitted":
            if (isCardExpensesIncluded) addToOrQuery(ViewName.InsightsInReview);
            break;
          case "approved":
            addToOrQuery(ViewName.InsightsReviewed, true);
            break;
          case "readyToPost":
            addToOrQuery(ViewName.InsightsArchived, true);
            break;
        }
      }
    }

    const filterQuery: Filter<Document> & { $and: Filter<Document>[] } = {
      $or: [
        isNotASplit,
        {
          areSplitsInDraft: false,
        },
      ],
      $and: [],
    };

    const queries: IGetExpensesQueries = {
      spanName: `insightsReport.${view}`,
      viewQuery,
      filterQuery,
    };

    if (this.ctx.user.hasRole("insightsViewer") && !this.hasDirectExpensesAccess()) {
      const accessibleCCs = _.get(this.ctx.user.insightsViewerOf, "costCenters", []).map(
        // @ts-expect-error TS2339
        (cc) => cc.ID,
      );

      viewQuery.$and.push({
        "splits.costCenter.ID.ID": { $in: accessibleCCs.map((item) => transformToMongoID(item)) },
      });
      filterQuery.$and.push({
        "splits.costCenter.ID.ID": { $in: accessibleCCs.map((item) => transformToMongoID(item)) },
      });
    }
    if (view !== SearchExpensesViewName.InsightsReport) {
      const statusFilter = status && { status: { $in: status.split(",") } };
      const isNotOOPFilter = isOOP ? [] : [{ isOOP: false, ...statusFilter }];

      const useIsOOPFilter = (isOOP === undefined || isOOP) && statusOOP;
      const isOOPFilter = useIsOOPFilter
        ? [{ isOOP: true, status: { $in: statusOOP.split(",") } }]
        : [];

      const oopFilters: Filter<Document>[] =
        useIsOOPFilter && !isOOP && status === statusOOP
          ? [{ status: { $in: status.split(",") } }]
          : [...isNotOOPFilter, ...isOOPFilter];

      if (oopFilters.length > 0) {
        viewQuery.$and.push(
          oopFilters.length > 1
            ? {
                $or: oopFilters,
              }
            : oopFilters[0]!,
        );
      }
    }

    let travelConditions: Filter<Document> | undefined;
    switch (view) {
      case TravelInsightsViewName.Overview: {
        travelConditions = {
          $or: [
            {
              "fields.travel.booking.type": {
                $in: [BookingType.vehicleRental, BookingType.hotel, BookingType.airfare],
              },
            },
            {
              $and: [
                { "fields.travel.booking.type": BookingType.misc },
                { "merchant.categoryCode": rideshareMCC },
              ],
            },
          ],
        };
        break;
      }
      case TravelInsightsViewName.Airfare: {
        travelConditions = {
          "fields.travel.booking.type": BookingType.airfare,
        };
        break;
      }
      case TravelInsightsViewName.Hotel: {
        travelConditions = {
          "fields.travel.booking.type": BookingType.hotel,
        };
        break;
      }
      case TravelInsightsViewName.VehicleRental: {
        travelConditions = {
          $or: [
            {
              "fields.travel.booking.type": BookingType.vehicleRental,
            },
            {
              $and: [
                { "fields.travel.booking.type": BookingType.misc },
                { "merchant.categoryCode": rideshareMCC },
              ],
            },
          ],
        };
        break;
      }
      default: {
        break;
      }
    }

    if (travelConditions) {
      viewQuery.$and.push(travelConditions);
    }

    const filter = _.get(params, "filter");
    if (filter) {
      // @ts-expect-error TS2345
      const nameIDMaps = await getNameIDMaps(params.filter, this.ctx.user.orgID, this.ctx);
      this.addFiltersToQueries({ filter, queries, nameIDMaps });
    }

    this.ctx.logger.verbose("MongoDB queries", { queries: stringifyMongo(queries) });
    return queries;
  }

  public async getExpensesForExternalServices(params: GetExpensesPrivateParams) {
    const { offset, limit, sort, includeTransferStatus, view } = params;

    const insightsExportViews = [
      SearchExpensesViewName.InsightsReport,
      ...Object.values(TravelInsightsViewName),
    ];

    const isInsightsExport = view && insightsExportViews.includes(view);
    const excludeEvents = view === SearchExpensesViewName.Report;

    // insights export has its own constraints and should not rely on expenses.read permission/constraints
    if (isInsightsExport && this.ctx.user.constraints?.expenses) {
      this.ctx.user.constraints.expenses.read = "unconstrained";
    }

    const queries = isInsightsExport
      ? await this.generateGetInsightsReportExpensesQuery(params)
      : await this.generateGetExpensesQueryPrivate(params);

    const project =
      view === SearchExpensesViewName.Reminders
        ? { user: 1, approvers: 1, isTransactionSettled: 1, transactionID: 1, status: 1 }
        : null;

    const res = await this.getExpenses({
      ...queries,
      offset,
      limit,
      project,
      sort,
      includeTransferStatus,
      excludeEvents,
    });
    return res.items;
  }

  public async getSpendByPivotType(filter: string, pivotType: string, orgID: string) {
    const baseQuery = this.getSpendByPivotTypeQuery(filter, pivotType, orgID);
    const mongo = new MongoExpense(this.ctx);
    const result: ISpendByPivotTypeFacet[] = await mongo
      .aggregate<ISpendByPivotTypeFacet>(baseQuery, "spendByPivotType")
      .catch((err) => {
        this.ctx.logger.error("getSpendByPivotType on mongo repository error", {
          error: CIDError.exposeErrorProperties(err),
        });
        return [];
      });
    return PivotTypes.convertResultsFromMongo(result, pivotType);
  }

  public async getSummaryByPivotTypeItem({
    filter,
    pivotType,
    itemID,
    orgID,
  }: {
    filter: string;
    itemID: string;
    orgID: string;
    pivotType: string;
  }): Promise<SpendSummary> {
    const pivotTypeFilter = {
      pivotType,
      itemID,
    };
    const { notSplits, splits } = this.getSummaryPivotBaseFacet(pivotTypeFilter);

    const baseQuery: Filter<Document>[] = [
      {
        $match: {
          "_id.orgID": transformToMongoID(orgID),
          isTransactionSettled: true,
          _deleted: null,
          rejectedDateTime: { $exists: false },
          ...(pivotTypeFilter?.pivotType === "merchant" && {
            "merchant.ID": pivotTypeFilter.itemID,
          }),
          ...(pivotTypeFilter?.pivotType === "employee" && {
            "user.userID.ID": pivotTypeFilter.itemID,
          }),
          // keep $and here, to make sure it is not empty and we can add conditions to it.
          $and: [readyToViewOnInsightsReport],
        },
      },
      {
        $unwind: {
          path: "$splits",
          includeArrayIndex: "splitIndex",
          preserveNullAndEmptyArrays: true,
        },
      },
      { $facet: { notSplits, splits } },
    ];

    if (filter) {
      this.addFiltersPivotType({
        baseQuery: baseQuery[0]!.$match.$and,
        notSplits: notSplits[0]!.$match.$and,
        splits: splits[0]!.$match.$and,
        filter,
      });
    }

    this.ctx.logger.verbose("Base query", { baseQuery: stringifyMongo(baseQuery) });
    const mongo = new MongoExpense(this.ctx);
    const result = await mongo
      .aggregate<ISpendKPIFacet>(baseQuery, "summaryByPivotTypeItem")
      .catch((err) => {
        this.ctx.logger.error("getSummaryByPivotTypeItem on mongo repository error", {
          error: CIDError.exposeErrorProperties(err),
        });
      });
    if (!result || !result.length) {
      return {
        ID: itemID,
        spend: 0,
        expenseCount: 0,
        transactionCount: 0,
        average: 0,
        projected: 0,
      };
    }
    const splitsResult = result[0]?.splits?.length
      ? result[0]?.splits[0]
      : {
          _id: "",
          amount: 0,
          expenseCount: 0,
        };
    const notSplitsResult = result[0]?.notSplits?.length
      ? result[0]?.notSplits[0]
      : {
          _id: "",
          amount: 0,
          expenseCount: 0,
        };

    const sum = splitsResult.amount + notSplitsResult.amount;
    const expensesCount = splitsResult.expenseCount + notSplitsResult.expenseCount;
    const transactionsCount = expensesCount;
    let average = 0;
    if (transactionsCount !== 0) {
      average = sum / transactionsCount;
    }

    return {
      ID: itemID,
      spend: sum,
      expenseCount: expensesCount,
      transactionCount: transactionsCount,
      average,
      projected: 0,
    };
  }

  addCustomFieldsFiltersToQuery(
    filter: string,
    notSplits: Filter<Document>[],
    splits: Filter<Document>[],
  ) {
    const filters = filter.split(";");
    const customFields = filters.filter((item) =>
      /^customFields\.[a-zA-Z0-9]+(_[a-zA-Z0-9-]+)?\[eq\]:/.test(item),
    );
    customFields.forEach((customField) => {
      let property = "fieldID";
      let fieldID = customField.slice(customField.indexOf("_") + 1, customField.indexOf("["));
      const value = customField.slice(customField.indexOf(":") + 1);
      /*
        Custom field filters generally follow the format `customFields.costCode_{UUID}[eq]:300`.
        In this case, we extract the UUID and query by that specific ID.

        However, for legacy custom fields without a UUID, the filter format is `customFields.jobNumber[eq]:Job one`.
        Here, we query using `property: jobNumber` instead of an ID.
      */
      if (!Utils.isUUID(fieldID)) {
        fieldID = fieldID.split(".").at(-1) || "";
        property = "property";
      }

      const filterSplits = {
        "splits.customFields": {
          $elemMatch: {
            [property]: fieldID,
            value,
          },
        },
      };

      notSplits.push(filterSplits);
      splits.push(filterSplits);
    });
  }

  addFiltersPivotType({
    baseQuery,
    filter,
    notSplits,
    splits,
  }: {
    baseQuery: Filter<Document>[];
    filter: string;
    notSplits: Filter<Document>[];
    splits: Filter<Document>[];
  }) {
    //Date filter
    const dateRangePart = filter?.split(";")[0]?.replace("postedDateTime[range]:", "");
    const dateRangeArray = dateRangePart?.split(",");
    if (dateRangeArray && dateRangeArray.length === 2 && dateRangeArray[0]) {
      const startDate = dateRangeArray[0].trim();
      const endDate = dateRangeArray[1]!.trim(); // Log for debugging
      this.ctx.logger.verbose("Parsing date range for MongoDB query", {
        startDate,
        endDate,
        startParsed: toDate(startDate),
        endParsed: toDate(endDate),
      });
      const rangeQuery = {
        postedDateTime: {
          $gte: toDate(startDate),
          $lte: toDate(endDate),
        },
      };
      baseQuery.push(rangeQuery);
    }

    //Merchant filter
    if (filter.includes("merchant.ID[eq]")) {
      const merchantID = filter
        ?.split(";")
        ?.find((item) => item?.includes("merchant.ID[eq]"))
        ?.replace("merchant.ID[eq]:", "");
      const merchantFilter = { "merchant.ID": merchantID };
      baseQuery.push(merchantFilter);
    }

    //User filter
    if (filter.includes("userID[eq]")) {
      const userID = filter
        ?.split(";")
        ?.find((item) => item?.includes("userID[eq]"))
        ?.replace("userID[eq]:", "");
      const userFilter = { "user.userID.ID": userID };
      baseQuery.push(userFilter);
    }

    //ExpenseType filter
    if (filter.includes("expenseTypeID[eq]")) {
      if (filter.includes("expenseTypeID[eq]:null")) {
        const etFilterNotSplits = {
          $or: [{ expenseTypeID: null }, { expenseTypeID: { $exists: false } }],
        };
        const etFilterSplits = { "splits.expenseType.ID.ID": { $exists: false } };
        notSplits.push(etFilterNotSplits);
        splits.push(etFilterSplits);
      } else {
        const etID = filter
          ?.split(";")
          ?.find((item) => item?.includes("expenseTypeID[eq]:"))
          ?.replace("expenseTypeID[eq]:", "");
        if (uuid.validate(etID)) {
          const etFilterNotSplits = { expenseTypeID: etID };
          // @ts-expect-error TS2345
          const etFilterSplits = { "splits.expenseType.ID.ID": transformToMongoID(etID) };
          notSplits.push(etFilterNotSplits);
          splits.push(etFilterSplits);
        }
      }
    }

    //CostCenter filter
    if (filter.includes("costCenterID[eq]")) {
      if (filter.includes("costCenterID[eq]:null")) {
        const ccFilterNotSplits = {
          $or: [{ costCenterID: null }, { costCenterID: { $exists: false } }],
        };
        const ccFilterSplits = { "splits.costCenter.ID.ID": { $exists: false } };
        notSplits.push(ccFilterNotSplits);
        splits.push(ccFilterSplits);
      } else {
        const ccID = filter
          ?.split(";")
          ?.find((item) => item?.includes("costCenterID[eq]:"))
          ?.replace("costCenterID[eq]:", "");
        if (uuid.validate(ccID)) {
          const ccFilterNotSplits = { costCenterID: ccID };
          // @ts-expect-error TS2345
          const ccFilterSplits = { "splits.costCenter.ID.ID": transformToMongoID(ccID) };
          notSplits.push(ccFilterNotSplits);
          splits.push(ccFilterSplits);
        }
      }
    }

    //CustomFields [eq] filter
    if (filter.includes("customFields.")) {
      this.addCustomFieldsFiltersToQuery(filter, notSplits, splits);
    }
  }

  public async getExpenseHubExpenses({
    view,
    offset,
    limit,
    returnOnlyIDs,
    orgID,
    filter,
    sort,
    status,
    includeTransferStatus,
    orgDwollaCustomerInfo,
  }: ExpenseHubParams): Promise<IExpense[]> {
    const queries = await this.getBaseFiltersQuery({
      view,
      filter,
      orgID,
      status,
      orgDwollaCustomerInfo,
    });
    const project = returnOnlyIDs ? { ID: 1, postedDateTime: 1, dateTime: 1 } : null;

    const omitConstraints =
      view.startsWith("insights") && this.ctx.user.hasRole(RoleCode.insightsViewer);
    const res = await this.getExpenses({
      ...queries,
      offset,
      limit,
      project,
      sort,
      includeTransferStatus,
      omitConstraints,
    });
    return res.items;
  }

  public async queryFormattedExpenses({
    aggregation,
    countAggregation,
    params,
    project,
    primarySortFieldName,
    secondarySortFieldName,
    realQuerySize,
    spanName,
  }: {
    aggregation: Document[];
    countAggregation: Document[] | null;
    params: IPagedQuery;
    primarySortFieldName: string;
    project: Document | null;
    realQuerySize: number;
    spanName: string;
    secondarySortFieldName?: string;
  }): Promise<IESPagedResponse<IExpense>> {
    const mongo = new MongoExpense(this.ctx);
    let response: Partial<IApiResponse<IExpense>>;

    const countResponse = countAggregation
      ? await mongo.aggregate<CountType>(countAggregation, `${spanName}.totalCount`)
      : null;

    const pageSpanName = `${spanName}.${countAggregation ? "page" : "pageAndTotalCount"}`;
    if (project) {
      const projection = {
        items: {
          ...project,
          _id: 1,
          [primarySortFieldName]: 1,
          ...(secondarySortFieldName && { [secondarySortFieldName]: 1 }),
          dateTime: 1,
        },
        totalCount: 1,
      };
      this.ctx.logger.verbose("fetching mongo expenses with aggregation and project", {
        data: stringifyMongo([...aggregation, { $project: projection }]),
      });
      response = await mongo.aggregateArrayWithProject(
        [...aggregation, { $project: projection }],
        pageSpanName,
      );
    } else {
      this.ctx.logger.verbose("fetching mongo expenses with aggregation", {
        aggregation: stringifyMongo(aggregation),
      });
      response = await mongo.aggregateArrayWithTransform(aggregation, pageSpanName);
    }

    const totalCount: number = (countResponse ?? response?.totalCount)?.[0]?.count || 0;
    this._lastExpensesResponse = this.formatPagedResponse(this.ctx, {
      query: params,
      results: response.items ?? [],
      totalCount,
      realQuerySize,
    });
    return this._lastExpensesResponse;
  }

  public getRawLastResponseExpenses(): IESPagedResponse<IExpense> {
    if (!this._lastExpensesResponse) {
      const emptyResponse: IESPagedResponse<IExpense> = {
        items: [],
        totalCount: 0,
        // @ts-expect-error TS2322
        offset: null,
        // @ts-expect-error TS2322
        backOffset: null,
      };
      this._lastExpensesResponse = _.cloneDeep(emptyResponse);
    }
    return this._lastExpensesResponse;
  }

  public async getExpenses({
    filterQuery,
    limit,
    offset,
    project,
    spanName,
    sort,
    viewQuery,
    excludeEvents = false,
    hasRegexpFilters = false,
    hasReimbursementFilters = false,
    includeTransferStatus = false,
    omitConstraints = false,
  }: IGetExpensesQueries &
    PaginationParams & {
      project: Document | null;
      excludeEvents?: boolean;
      includeTransferStatus?: boolean;
      sort?: string;
    }): Promise<IESPagedResponse<IExpense>> {
    // isReversed check
    const isReversed = isReversedOffset(offset);

    const { sortField, direction } = fetchSortFieldAndDirection(sort, isReversed);
    const primaryDirection = MongoRepository.transformSortQueryParamIntoMongo(direction);
    const reverseDirection =
      primaryDirection === SortOrderMongo.DESC ? SortOrderMongo.ASC : SortOrderMongo.DESC;

    const realQuerySize = Number(limit === -1 ? 10000 : limit) + 1;
    const params: IPagedQuery = {
      offset,
      limit,
      isReversed,
      sortField: sortField || "dateTime",
    };
    const sortObject = {
      ...(params.sortField === "postedDateTime" && { dateTime: primaryDirection }),
      [SECONDARY_SORT_FIELD_NAME]: primaryDirection,
    };
    const { primarySortFieldName, addSortFieldStage } = MongoSortHelper.generateSortScript({
      sortProperty: params.sortField,
      primaryDirection,
      isReversed,
    });
    const isSortFieldETOrCC = sortField === "expenseType" || sortField === "costCenter";
    let secondarySortFieldName: "expenseTypeName" | "costCenterName" | undefined = undefined;
    if (isSortFieldETOrCC) {
      secondarySortFieldName = sortField === "expenseType" ? "expenseTypeName" : "costCenterName";
    }
    const offsetQuery =
      offset &&
      MongoRepository.parseOffset({
        offset,
        sortField: params.sortField!,
        direction: primaryDirection,
        primarySortFieldName: primarySortFieldName!,
      });

    viewQuery._deleted = null;

    if (!_.isNil(viewQuery?.$and) && _.isEmpty(viewQuery.$and)) {
      delete viewQuery.$and;
    }
    if (!_.isNil(viewQuery?.$or) && _.isEmpty(viewQuery.$or)) {
      delete viewQuery.$or;
    }
    if (filterQuery) {
      if (!_.isNil(filterQuery.$and) && _.isEmpty(filterQuery.$and)) {
        delete filterQuery.$and;
      }
      if (!_.isNil(filterQuery.$or) && _.isEmpty(filterQuery.$or)) {
        delete filterQuery.$or;
      }
      if (_.isEmpty(filterQuery)) {
        // eslint-disable-next-line no-param-reassign
        filterQuery = null;
      }
    }

    const sortStage: Document[] = [
      ...addSortFieldStage.map((stage) => ({ $addFields: { [primarySortFieldName]: stage } })),
      {
        $sort: {
          ...(primarySortFieldName === "postedDateTime"
            ? { isTransactionSettled: reverseDirection }
            : {}),
          ...(isSortFieldETOrCC
            ? {
                [primarySortFieldName]: SortOrderMongo.ASC, // Rank always ascending
                [secondarySortFieldName!]: primaryDirection, // Name sorted as per specified order
              }
            : {
                [primarySortFieldName]: primaryDirection,
              }),
          ...sortObject,
        },
      },
    ];
    const transferStatusStage = includeTransferStatus ? this.getTransferStatusStage() : [];
    const excludeForReportStage: Document[] = excludeEvents ? [{ $project: { events: 0 } }] : [];
    const groupSplitStage: Document[] = this.groupSplitStage(filterQuery);
    const hasGroupSplitStage = !!groupSplitStage?.length;
    const offsetLimitStage: Document[] = [
      ...(offsetQuery ? [{ $match: { $or: offsetQuery } }] : []),
      { $limit: realQuerySize },
      ...excludeForReportStage,
      ...(hasReimbursementFilters ? [] : transferStatusStage),
    ];

    const baseAggregation: Document[] = [
      {
        $match: omitConstraints ? viewQuery : this.addConstraintsToFilter(viewQuery),
      },
      ...(hasReimbursementFilters ? transferStatusStage : []),
      ...groupSplitStage,
    ];

    const countAggregation: Document[] | null =
      (includeTransferStatus && hasReimbursementFilters) || hasGroupSplitStage || hasRegexpFilters
        ? null
        : [...baseAggregation, { $count: "count" }];

    const aggregation: Document[] = [
      ...baseAggregation,
      ...sortStage,
      ...(countAggregation ? offsetLimitStage : []),
      {
        $facet: {
          totalCount: [{ $count: "count" }],
          items: countAggregation ? [{ $match: {} }] : offsetLimitStage,
        },
      },
    ];

    return await this.queryFormattedExpenses({
      countAggregation,
      aggregation,
      params,
      realQuerySize,
      project,
      primarySortFieldName,
      secondarySortFieldName,
      spanName,
    });
  }

  public formatPagedResponse(
    ctx: IContext,
    {
      query,
      results: initialResults,
      totalCount,
      realQuerySize,
    }: {
      query: IPagedQuery;
      realQuerySize: number;
      results: IExpense[];
      totalCount: number;
    },
  ): IESPagedResponse<IExpense> {
    if (!initialResults?.length) {
      return {
        items: [],
        totalCount: 0,
        // @ts-expect-error TS2322
        offset: null,
        // @ts-expect-error TS2322
        backOffset: null,
      };
    }

    const haveOffsetInQuery = query.offset || false;
    const { isReversed, sortField } = query;

    let offset: string | null = null;
    let backOffset: string | null = null;
    let lastItemShift = 1;
    let firstItemShift = 0;
    // We expect results in reversed order when going backwards, reversing them again to make it look like usual results
    const results = isReversed ? [...initialResults].reverse() : initialResults;

    if (results.length === realQuerySize) {
      if (isReversed) {
        // @ts-expect-error TS2345
        offset = this.buildOffset(sortField, results.at(-1));

        if (haveOffsetInQuery) {
          // @ts-expect-error TS2345
          backOffset = this.buildOffset(sortField, results[1]);
          firstItemShift = 1;
          lastItemShift = 0;
        }
      } else {
        // @ts-expect-error TS2345
        offset = this.buildOffset(sortField, results.at(-2));

        if (haveOffsetInQuery) {
          // @ts-expect-error TS2345
          backOffset = this.buildOffset(sortField, results[0]);
        }
      }
      // We have our requested size + 1, it's not a last page
      ctx.logger.verbose("More items are available", { offset, totalCount });
    } else {
      lastItemShift = 0;

      if (results.length !== 0) {
        if (isReversed) {
          // @ts-expect-error TS2345
          offset = this.buildOffset(sortField, results.at(-1));
        } else {
          if (haveOffsetInQuery) {
            // @ts-expect-error TS2345
            backOffset = this.buildOffset(sortField, results[0]);
          }
        }
      }
      ctx.logger.verbose("No more items are available", { count: results.length, totalCount });
    }

    const formattedResults = Array.from({
      length: results.length - lastItemShift - firstItemShift,
    }) as IExpense[];
    // Removing last item from the response because we are requesting one extra item to check for last page
    // Should be a bit faster then forEach and push
    for (let i = firstItemShift; i < results.length - lastItemShift; i++) {
      _.unset(results[i], PRIMARY_SORT_FIELD_NAME);
      // @ts-expect-error TS2532
      delete results[i].events;
      formattedResults[i - firstItemShift] = results[i]!;
    }
    return {
      items: formattedResults,
      totalCount,
      offset: offset!,
      backOffset: backOffset!,
    };
  }

  private buildOffset(originalSortField: string, expense: IExpense): string {
    let sortField = PRIMARY_SORT_FIELD_NAME;

    if (originalSortField === "dateTime") {
      sortField = originalSortField;
    }

    if (originalSortField === "merchantName") {
      sortField = "merchant.name";
    }

    if (originalSortField === "lastName") {
      sortField = "userLastName";
    }

    if (originalSortField === "firstName") {
      sortField = "userFirstName";
    }

    let sortFieldValue: any = _.get(expense, sortField) ?? _.get(expense, originalSortField);

    if (originalSortField === "expenseType" || originalSortField === "costCenter") {
      const nameField = originalSortField === "expenseType" ? "expenseTypeName" : "costCenterName";
      const rankField = originalSortField === "expenseType" ? "expenseTypeRank" : "costCenterRank";
      const nameValue = _.get(expense, nameField) ?? "";
      const rankValue = _.get(expense, rankField);
      sortFieldValue = {
        rank: rankValue,
        name: nameValue,
      };
    }

    if (originalSortField === "postedDateTime") {
      sortFieldValue = {
        postedDateTime: expense.postedDateTime ?? null,
        dateTime: expense.dateTime ?? null,
      };
    }

    if (originalSortField === "amount") {
      sortFieldValue = expense.amount ?? 0;
    }

    if (!sortFieldValue && sortFieldValue != 0) {
      this.ctx.logger.verbose(
        `Missing sort field value = ${sortFieldValue} for expenseID ${expense.ID}, by sort field = ${sortField} (${originalSortField})`,
      );
    }

    let offset = _.get(expense, "ID");

    if (_.isObject(sortFieldValue) && Object.keys(sortFieldValue).length) {
      const keys = Object.keys(sortFieldValue);
      for (let i = keys.length - 1; i >= 0; i--) {
        // @ts-expect-error TS2538
        const v = sortFieldValue[keys[i]];
        offset = `${_.isNil(v) ? "" : v}|${offset}`;
      }
    } else {
      offset = `${sortFieldValue}|${offset}`;
    }

    return offset;
  }

  private async generateGetExpensesQueryPrivate(
    params: GetExpensesPrivateParams,
  ): Promise<IGetExpensesQueries> {
    const { filter, isOOP, orgID, status, statusOOP, view } = params;
    const viewQuery: Filter<Document> = {
      "_id.orgID": transformToMongoID(orgID),
    };
    viewQuery.$and = [];
    const queries: IGetExpensesQueries = {
      spanName: `forExternalServices.${view}`,
      filterQuery: null,
      viewQuery,
    };
    if (view === SearchExpensesViewName.Reminders) {
      if (status && !statusOOP) {
        viewQuery.$and.push({
          status: { $in: status.split(",") },
        });
      }

      if (statusOOP && !status) {
        viewQuery.$and.push({
          status: { $in: statusOOP.split(",") },
        });
      }

      if (status && statusOOP) {
        const combinedStatus: string[] = _.uniq(`${status},${statusOOP}`.split(","));
        viewQuery.$and.push({
          status: { $in: combinedStatus },
        });
      }

      // By default remove the OOP expense that match the statuses unsubmitted,readyToSubmit
      if (!statusOOP) {
        viewQuery.$and.push(readyToViewOnExpenseHub);
      }
    } else {
      // By default remove the OOP expense that match the statuses unsubmitted,readyToSubmit
      const statusFilters: Filter<Document>[] = [];
      if (isOOP === undefined && status && status === statusOOP) {
        statusFilters.push({ status: { $in: status.split(",") } });
      } else {
        if (statusOOP && (isOOP === undefined || !!isOOP === true)) {
          statusFilters.push({ isOOP: true, status: { $in: statusOOP.split(",") } });
        }
        if (isOOP === undefined || !!isOOP === false) {
          const cardExpensesFilter: Filter<Document> = { isOOP: false };
          if (status) {
            cardExpensesFilter.status = { $in: status.split(",") };
          }
          statusFilters.push(cardExpensesFilter);
        }
      }
      if (statusFilters.length) {
        viewQuery.$and.push(statusFilters.length > 1 ? { $or: statusFilters } : statusFilters[0]!);
      }

      viewQuery.isTransactionSettled = true;
    }

    if (filter) {
      const nameIDMaps = await getNameIDMaps(filter, this.ctx.user.orgID, this.ctx);
      this.addFiltersToQueries({ filter, queries, nameIDMaps });
    }
    this.ctx.logger.verbose("MongoDB queries", { queries: stringifyMongo(queries) });

    return queries;
  }

  private async generateGetMyExpensesQuery(
    params: GetMyExpensesRequestOptions,
  ): Promise<IGetExpensesQueries> {
    const { orgID, userID, filter, isPersonal, status, expensesFor } = params;
    const viewQuery: Filter<Document> = {
      "_id.orgID": transformToMongoID(orgID),
      "user.userID.ID": expensesFor?.length ? { $in: expensesFor } : userID,
    };
    const queries: IGetExpensesQueries = {
      spanName: "myExpenses",
      viewQuery,
      filterQuery: null,
    };

    if (filter) {
      const nameIDMaps = await getNameIDMaps(filter, this.ctx.user.orgID, this.ctx);
      this.addFiltersToQueries({ filter, queries, nameIDMaps });
    }
    if (isPersonal) {
      viewQuery.isPersonal = isPersonal;
    }

    if (status) {
      viewQuery.$or = [
        {
          status: {
            $in: status.split(","),
          },
        },
      ];
      if (status.includes("rejected")) {
        viewQuery.$or.push({
          ...this.addReadyToPostStatusQueryByApproveOrReject("rejected"),
        });
      }
      if (status.includes("approved")) {
        viewQuery.$or.push({
          ...this.addReadyToPostStatusQueryByApproveOrReject("approved"),
        });
      }
    }

    return queries;
  }

  public async getBaseFiltersQuery({
    view,
    filter,
    orgID,
    status,
    orgDwollaCustomerInfo,
  }: {
    filter: string | undefined;
    orgID: string;
    status: string | undefined;
    view: ViewName;
    orgDwollaCustomerInfo?: IDwollaFields;
  }): Promise<IGetExpensesQueries> {
    const baseViewQuery: Filter<Document> = viewQueries[view];
    const queries: IGetExpensesQueries = {
      spanName: `expenseHub.${view}`,
      viewQuery: {
        ...baseViewQuery,
        ...getFlagQueriesByFilter(filter),
        "_id.orgID": transformToMongoID(orgID),
      },
      filterQuery: null,
    };

    const { viewQuery } = queries;
    // Temporary remove isPersonal and flags.group.type from filter if they are part of audit-cleared or flagged view
    // Later when audit-cleared and flagged filters will be sent via viewName by all clients,
    // and when clients no longer send isPersonal and flags.group.type conditions as part of filter, we can remove this
    // eslint-disable-next-line no-param-reassign
    filter = filter?.replace(/(?:isPersonal|flags\.group\.type)\[\w*\]:.*?(?:;+|$)/g, (x) =>
      viewQuery.$and ? "" : x,
    );
    viewQuery.$and ??= [];

    if (status) {
      switch (view) {
        case ViewName.InsightsReviewed:
        case ViewName.FMReviewed: {
          // baseViewQuery already has { status: { $in: ["approved", "rejected"] } } filter
          // if both statuses selected, no need to add another filter.
          // I only one status requested, we replace the status filter
          if (REVIEWED_NOT_ARCHIVED_STATUSES.includes(status as ExpenseStatusType)) {
            viewQuery.status = status;
          }
          break;
        }
        case ViewName.FMArchived: {
          // archived expenses are all either approved or rejected
          // if both statuses selected, no need to add another filter.
          if (REVIEWED_NOT_ARCHIVED_STATUSES.includes(status as ExpenseStatusType)) {
            viewQuery.$and.push({
              $or: [
                this.addReadyToPostStatusQueryByApproveOrReject(status as "approved" | "rejected"),
                {
                  status: "readyToPost",
                  approvedDateTime: { $exists: false },
                  rejectedDateTime: { $exists: false },
                  "approvers.status": status === "approved" ? { $ne: "rejected" } : "rejected",
                },
              ],
            });
          }
          break;
        }
        case ViewName.FMAll: {
          let statuses = status.split(",") as ExpenseStatusType[];
          /* Include Expenses from "Unsubmitted" expense hub tab
           * Converting to MongoDB query it means:
           * { $or: [
           *   { status: { $in: ["unsubmitted", "pendingSettlement", "readyToSubmit"] },
           *   { status: "submitted", isTransactionSettled: false }
           * ] }
           */
          const includeUnsubmitted = statuses.includes("unsubmitted");
          if (includeUnsubmitted) {
            statuses.push("pendingSettlement", "readyToSubmit");
          }

          /* Include Expenses from "In Review" expense hub tab
           * Converting to MongoDB query it means:
           * { status: "submitted", isTransactionSettled: true }
           */
          const includeInReview = statuses.includes("submitted");

          // if In Review expenses are requested without Unsubmitted expenses
          // then we can not unconditionally include all "submitted" expenses
          // We need to remove "submitted" from list of statuses
          // and add more specific condition instead
          if (includeInReview && !includeUnsubmitted) {
            statuses = statuses.filter((item) => item !== "submitted");
          }

          /* Include Approved Expenses from "Reviewed" and "Archived" expense hub tabs
           * Converting to MongoDB query it means:
           * { $or: [
           *   { status: "approved" },
           *   // archived, definitive approval exists
           *   { status: "readyToPost", approvedDateTime: { $exists: true } }
           *   // archive, neither definitively approved or rejected, approval chain does not include rejection
           *   {
           *     status: "readyToPost",
           *     approvedDateTime: { $exists: false },
           *     rejectedDateTime: { $exists: false },
           *     "approvers.status": { $ne: "rejected" }
           *   }
           * ] }
           * Above assumes that approvedDateTime can not be null
           */
          const includeApproved = statuses.includes("approved");

          /* Include Approved Expenses from "Reviewed" and "Archived" expense hub tabs
           * Converting to MongoDB query it means:
           * { $or: [
           *   { status: "approved" },
           *   // archived, definitive rejection exists
           *   { status: "readyToPost", approvedDateTime: { $exists: true } }
           *   // archive, neither definitively approved or rejected, approval chain includes rejection
           *   {
           *     status: "readyToPost",
           *     approvedDateTime: { $exists: false },
           *     rejectedDateTime: { $exists: false },
           *     "approvers.status": "rejected"
           *   }
           * ] }
           * Above assumes that approvedDateTime can not be null
           */
          const includeRejected = statuses.includes("rejected");

          // "readyToPost" expenses are either approved or rejected
          // Any archived expense that is not specifically rejected is considered approved
          // So if both kinds of expenses are requested
          // we can just include all expenses with "readyToPost" status
          if (includeApproved && includeRejected) {
            statuses.push("readyToPost");
          }

          const orQuery: Filter<Document> = {};
          orQuery.$or = [{ status: { $in: statuses } }];

          // if only one of In Review and Unsubmitted expenses was requested
          // Add separate condition for "submitted" expenses, including only
          // isTransactionSettled true/false respectively
          if (includeInReview !== includeUnsubmitted) {
            orQuery.$or.push({
              $and: [{ isTransactionSettled: includeInReview }, { status: "submitted" }],
            });
          }

          // if only one kind of "Approved" and "Rejected" expenses was requested
          // Add conditions specific to this kind of "readyToPost" expenses
          // instead of all "readyToPost"
          if (includeApproved !== includeRejected) {
            const approvalStatus = includeApproved ? "approved" : "rejected";
            orQuery.$or.push(this.addReadyToPostStatusQueryByApproveOrReject(approvalStatus), {
              status: "readyToPost",
              approvedDateTime: { $exists: false },
              rejectedDateTime: { $exists: false },
              "approvers.status": includeApproved ? { $ne: "rejected" } : "rejected",
            });
          }
          viewQuery.$and.push(orQuery);
          break;
        }
      }
    }

    if (filter) {
      const nameIDMaps = await getNameIDMaps(filter, this.ctx.user.orgID, this.ctx);
      this.addFiltersToQueries({ filter, queries, nameIDMaps, orgDwollaCustomerInfo });
    }
    this.ctx.logger.verbose("Queries to perform", { queries: stringifyMongo(queries) });
    return queries;
  }

  // Find filter and  move it up in aggregation pipeline before unwind.
  // In many cases this will make $unwind/$group stages unnecessary (significantly increasing performance)
  // TODO: Improve logic that parses filters to move any conditions, that are only applicable to parent expense, away from filterQuery
  private moveFilterUp(
    property: MongoPaths<IMongoExpense>,
    queries: IGetExpensesQueries,
    isFieldSupportedInParentAndNestedQuery?: boolean,
  ) {
    if (!queries.filterQuery?.$and) {
      return;
    }

    const filters = queries?.filterQuery?.$and?.find(
      ({ $or }) =>
        $or?.[0]?.[property] &&
        ($or[1]?.[`splitsOriginal.${property}`] || $or.every((item) => item[property])),
    )?.$or;
    if (filters) {
      /*
        We use the isFieldSupportedInParentAndNestedQuery flag when we want to pre-filter expenses by a specific field,
        while still applying it in the filterQuery as a fine-grained filter.
        This ensures that all filters are matched against the same split.
      */
      if (!isFieldSupportedInParentAndNestedQuery) {
        queries.filterQuery.$and = queries.filterQuery?.$and?.filter(
          ({ $or }) => !$or?.[0]?.[property],
        );
      }
      queries.viewQuery.$and ??= [];
      queries.viewQuery.$and.push(
        !!filters[1]?.[`splitsOriginal.${property}`] || filters.length === 1
          ? filters[0]!
          : { $or: filters },
      );
    }
  }

  public addFiltersToQueries({
    filter,
    queries,
    nameIDMaps,
    orgDwollaCustomerInfo,
  }: {
    filter: string;
    nameIDMaps: object;
    queries: IGetExpensesQueries;
    orgDwollaCustomerInfo?: IDwollaFields;
  }): void {
    const topLevelFieldNames: MongoPaths<IMongoExpense>[] = [
      "amount",
      "approvers.user.name",
      "isMileage",
      "isOOP",
      "isTransactionSettled",
      "merchant.name",
      "approvedDateTime",
      "dateTime",
      "lockedDateTime",
      "postedDateTime",
      "rejectedDateTime",
      "status",
      "user.name",
      "user.userID.ID",
      "splits.costCenter.ID.ID",
      "splits.expenseType.ID.ID",
      "flags.type",
    ];
    const parentAndNestedFields = new Set(["splits.costCenter.ID.ID", "splits.expenseType.ID.ID"]);

    const matchIterator = filter.matchAll(/([a-zA-Z0-9._-]*)\[(\w*)\]:(.*?)(;+|$)/g);
    const parsedFilters: IParsedFiltersMap = [...matchIterator].reduce(
      (acc, [, property, operator, value]) => (
        (acc[property!] = {
          property,
          operator,
          value,
        }),
        acc
      ),
      {},
    );

    const bubbleFilter = parsedFilters.bubbles;
    delete parsedFilters.bubbles;

    queries.filterQuery ??= {};
    queries.filterQuery.$and ??= [];
    this.addParsedFiltersToQuery(Object.values(parsedFilters), queries.filterQuery, nameIDMaps);

    if (!_.isEmpty(queries.filterQuery.$and)) {
      topLevelFieldNames.forEach((fieldName) => {
        this.moveFilterUp(fieldName, queries, parentAndNestedFields.has(fieldName));
      });
    }

    queries.hasRegexpFilters = filter.includes("[contains]");
    queries.hasReimbursementFilters = this.addBubbleFiltersToQuery(
      bubbleFilter,
      queries.filterQuery,
      orgDwollaCustomerInfo,
    );
  }

  public addParsedFiltersToQuery(
    filters: IParsedFilter[],
    query: Filter<Document>,
    nameIDMaps: object,
  ) {
    const allFields: IFilter[] = [];

    filters.forEach((filter) => {
      let filterProperty = filter.property.toLowerCase().split(".")[0]!;

      const nameIDMap = nameIDMaps[filterProperty];
      let replaceOperator = true;
      if (nameIDMap) {
        replaceOperator = true;
        const valuesAsIDs: string[] = [];
        const values = getFilterValuesArray(filter.value);
        _.forEach(values, function (value: string) {
          const valueLowerCase = typeof value === "string" ? value.toLowerCase() : value;
          if (filter.operator === "eq") {
            valuesAsIDs.push(nameIDMap[valueLowerCase]);
          } else if (filter.operator === "contains") {
            for (const entry in nameIDMap) {
              if (_.includes(entry, valueLowerCase)) {
                valuesAsIDs.push(nameIDMap[entry]);
              }
            }
          }
        });
        if (valuesAsIDs.join(",")?.length) {
          filter.value = valuesAsIDs.join(",");
        } else if (filter.operator === "contains" && values?.length > 1) {
          filter.value = values.join(",");
          replaceOperator = false;
        } else {
          filter.value = values?.[0];
          replaceOperator = false;
        }
      }

      const propertyMap = {
        costcentername: "splits.costCenter.ID.ID",
        expensetypename: "splits.expenseType.ID.ID",
        userfullname: "user.userID.ID",
        costcenterid: "splits.costCenter.ID.ID",
        expensetypeid: "splits.expenseType.ID.ID",
        userid: "user.userID.ID",
        userID: "user.userID.ID",
        expenseTypeID: "splits.expenseType.ID.ID",
        costCenterID: "splits.costCenter.ID.ID",
        approvers: "approvers.user.name",
        expenseid: "_search.ID",
      };

      const property: string = propertyMap[filterProperty];

      const replaceExceptions = [propertyMap.approvers, propertyMap.expenseid];

      if (property && replaceOperator) {
        filterProperty = property.toLowerCase();
        filter.property = property;
        // Overriding operator because it can be `contains` and we don't want it in here
        if (!replaceExceptions.includes(property)) {
          filter.operator = "eq";
        }
      }

      switch (filter.operator) {
        case "eq": {
          let values: (string | MongoUUID)[] = getFilterValuesArray(filter.value);

          if (
            filter.property.includes("expenseType.ID.ID") ||
            filter.property.includes("splits.expenseType.ID.ID") ||
            filter.property.includes("costCenter.ID.ID") ||
            filter.property.includes("splits.costCenter.ID.ID") ||
            filter.property === "_id.ID"
          ) {
            values = values.filter((item) => uuid.validate(item)).map((item) => toMongoUUID(item));
          }

          if (!values.length) {
            if (
              (filter.value === null || filter.value === "null") &&
              (filter.property.includes("expenseType.ID.ID") ||
                filter.property.includes("splits.expenseType.ID.ID") ||
                filter.property.includes("costCenter.ID.ID") ||
                filter.property.includes("splits.costCenter.ID.ID"))
            ) {
              let noSplitsProp: string | undefined;
              let splitsProp: string | undefined;
              if (filter.property.includes("expenseType")) {
                noSplitsProp = "expenseTypeID";
                splitsProp = "expenseType.ID.ID";
              } else if (filter.property.includes("costCenter")) {
                noSplitsProp = "costCenterID";
                splitsProp = "costCenter.ID.ID";
              }
              allFields.push({
                operator: "$null",
                property: filter.property,
                value: null,
                noSplitsProp,
                splitsProp,
              });
              break;
            } else if (filter.property !== "_id.ID") {
              this.ctx.logger.warn("No valid values for eq operator", { filter });
              break;
            }
          }

          if (filter.property.includes("customFields")) {
            const fieldProp = filter.property.split("_")?.length > 1 ? "fieldID" : "property";
            const splittedArr =
              fieldProp === "fieldID" ? filter.property.split("_") : filter.property.split(".");
            const fieldId = splittedArr.at(-1);

            const idValues = values
              .filter((item) => uuid.validate(item))
              .map((value) => ({
                valueID: value,
              }));

            const objToAdd: IFilter = {
              property: "splits.customFields",
              operator: "$elemMatch",
              value: {
                [fieldProp]: fieldId,
                $or: idValues.length
                  ? idValues
                  : getFilterValuesArray(filter.value).map((item) => ({ value: item })),
              },
            };
            allFields.push(objToAdd);
            break;
          }

          allFields.push({
            operator: "$in",
            property: filter.property,
            value: _.cloneDeep(values),
          });

          break;
        }
        case "neq": {
          const values = getFilterValuesArray(filter.value);

          allFields.push({
            operator: "$nin",
            property: filter.property,
            value: _.cloneDeep(values),
          });

          break;
        }
        case "gt": {
          const values = splitFilterValues(filter.value);
          const filterField = {
            operator: "$gt",
            property: filter.property,
            value: _.cloneDeep({
              $gt: MongoRepository.getRangeValue(filter.property, values[0]),
            }),
            path: filterProperty,
          };
          allFields.push(filterField);
          break;
        }
        case "lt": {
          const values = splitFilterValues(filter.value);
          const filterField: IFilter = {
            operator: "$lt",
            property: filter.property,
            value: _.cloneDeep({
              $lt: MongoRepository.getRangeValue(filter.property, values[0]),
            }),
          };
          allFields.push(filterField);
          break;
        }
        case "range": {
          const values = splitFilterValues(filter.value);
          const filterField: IFilter = {
            operator: "$range",
            property: filter.property,
            value: _.cloneDeep({
              $gte: MongoRepository.getRangeValue(filter.property, values[0]),
              $lte: MongoRepository.getRangeValue(filter.property, values[1]),
            }),
          };
          allFields.push(filterField);
          break;
        }
        case "contains": {
          let objToAdd: IFilter;
          const mapper: Record<string, string> = {
            userFullName: "user.name",
          };
          const mappedProp = mapper[filter.property] ?? filter.property;
          const mainProp = filter.property.includes("customFields") ? "value" : mappedProp;
          const values = (filter.value as string).split(",").map((value) => ({
            [mainProp]: {
              $regex: _.escapeRegExp(prepareFilterValue(value)),
              $options: "i",
            },
          }));

          if (filter.property.includes("customFields")) {
            const fieldProp = filter.property.split("_")?.length > 1 ? "fieldID" : "property";
            const splittedArr =
              fieldProp === "fieldID" ? filter.property.split("_") : filter.property.split(".");
            const fieldId = splittedArr.at(-1);
            objToAdd = {
              property: "splits.customFields",
              operator: "$elemMatch",
              value: {
                [fieldProp]: fieldId,
                // assuming values is the array containing the regex conditions for 'value'
                ...(values.length === 1 ? values[0] : { $or: values }),
              },
            };
          } else {
            objToAdd = {
              operator: "$or",
              value: values,
            };
          }
          allFields.push(objToAdd);
          break;
        }
        default: {
          this.ctx.logger.warn("Unsupported filter operator:", { filterOperator: filter.operator });
        }
      }
    });
    _.uniqWith(allFields, (a, b) => _.isEqual(a, b)).forEach((item) => {
      MongoRepository.buildQuery(item, query);
    });
  }

  public addBubbleFiltersToQuery(
    bubbleFilter: IParsedFilter | undefined,
    query: Filter<Document>,
    orgDwollaCustomerInfo?: IDwollaFields,
  ): boolean {
    let hasReimbursementFilters = false;

    if (bubbleFilter) {
      this.ctx.logger.verbose("mongo bubbles");

      const values = getFilterValuesArray(bubbleFilter.value as string);

      const viewORQuery: Filter<Document> = {};
      viewORQuery.$or = [];

      const flagFilters = values.filter((value) => ["overdue", "policyViolation"].includes(value));
      if (flagFilters.length) {
        viewORQuery.$or.push({
          "flags.group.type": flagFilters.length > 1 ? { $in: flagFilters } : flagFilters[0],
        });
      }
      if (values.includes("split")) {
        viewORQuery.$or.push(flagQueries["bubbles-split"]);
      }
      if (values.includes("personal")) {
        viewORQuery.$or.push(flagQueries["bubbles-personal"]);
      }

      const reimbursementFilters = values.filter((value) => REIMBURSEMENT_STATUSES.has(value));
      hasReimbursementFilters = !!reimbursementFilters.length;
      const MAX_REIMBURSEMENT_FILTERS_COUNT = 8;
      const MAX_INDIRECT_REIMBURSEMENT_FILTERS_COUNT = 3;

      if (hasReimbursementFilters) {
        const { statuses, isTransferPendingExist, isUnpaidExist, isDeniedPaymentExist } =
          getReimbursementFilterValues(reimbursementFilters);

        const reimbursementFlagsQuery: Filter<Document> = {
          isOOP: true,
          "fields.reimbursement.isReimbursable": { $in: [true, null] },
        };
        reimbursementFlagsQuery.$or = [];
        if (statuses.length) {
          reimbursementFlagsQuery.$or.push({
            "fields.reimbursement.status": { $in: statuses },
          });
        }
        if (isTransferPendingExist) {
          reimbursementFlagsQuery.$or.push({
            "fields.reimbursement.status": { $eq: "Unpaid" },
            "fields.reimbursement.scheduledPaymentDateTime": { $ne: null },
          });
        }
        if (isUnpaidExist) {
          reimbursementFlagsQuery.$or.push({
            "fields.reimbursement.status": { $eq: "Unpaid" },
            "fields.reimbursement.scheduledPaymentDateTime": { $exists: false },
            rejectedDateTime: { $exists: false },
          });
        }
        if (isDeniedPaymentExist) {
          reimbursementFlagsQuery.$or.push({
            "fields.reimbursement.status": { $eq: "Unpaid" },
            "fields.reimbursement.scheduledPaymentDateTime": { $exists: false },
            rejectedDateTime: { $exists: true },
          });
        }

        const wasDirectPolicyEverSelected = orgDwollaCustomerInfo?.wasDirectPolicyEverSelected;
        const maxFiltersCount = wasDirectPolicyEverSelected
          ? MAX_REIMBURSEMENT_FILTERS_COUNT
          : MAX_INDIRECT_REIMBURSEMENT_FILTERS_COUNT;
        // If all statuses are selected - include "legacy" OOP expenses decorated only with reimbursable bubble.
        const isAllStatusesSelected = reimbursementFilters.length === maxFiltersCount;
        if (!reimbursementFlagsQuery.$or.length || isAllStatusesSelected) {
          delete reimbursementFlagsQuery.$or;

          if (this.ctx.user.hasToggle("expenses.reimbursement.direct") && !isAllStatusesSelected) {
            const [, ...restStatuses] = REIMBURSEMENT_STATUSES;

            reimbursementFlagsQuery["fields.reimbursement.status"] = { $nin: restStatuses };
          }
        }

        viewORQuery.$or.push(reimbursementFlagsQuery);
      }

      if (viewORQuery.$or.length) {
        query.$and?.push(viewORQuery);
      }
    }
    return hasReimbursementFilters;
  }

  static getRangeValue(prop, value) {
    return ["postedDateTime", "dateTime", "approvedDateTime", "lockedDateTime"].includes(prop)
      ? new Date(new Date(value).toISOString())
      : Number.isNaN(Number.parseInt(value))
        ? value
        : Number(value);
  }

  static getSortProp(sortField = "dateTime"): string {
    const mapSortFieldToMongoField = {
      merchantName: "merchant.name",
      costCenter: "costCenter.name",
      expenseType: "expenseType.name",
      businessPurpose: "purpose",
      firstName: "user.firstName",
      lastName: "user.lastName",
    };
    return mapSortFieldToMongoField[sortField] ?? sortField;
  }

  static transformSortQueryParamIntoMongo(direction: SortOrderType): SortOrderMongo {
    return direction === SortOrderType.ASC ? SortOrderMongo.ASC : SortOrderMongo.DESC;
  }

  static transformSortValue(sortField: string, value: string, secondValue?: string) {
    switch (sortField) {
      case "postedDateTime":
      case "lockedDateTime":
      case "approvedDateTime":
      case "dateTime":
        return toDate(value) ?? null;
      case "amount":
        return Number(value ?? 0);
      case "id":
        return transformToMongoID(value);
      case "merchantName":
        return value;
      case "firstName":
      case "lastName":
        return value;
      default:
        if (secondValue) {
          return { rank: Number(value), value: secondValue };
        }
        return { rank: Number(value) };
    }
  }

  static parseOffset({
    offset,
    sortField,
    direction,
    primarySortFieldName,
  }: {
    direction: SortOrderMongo;
    offset: string;
    primarySortFieldName: string;
    sortField: string;
  }) {
    // take segments without reversed segment if this a 'previousOffset'
    const [primarySortValue, secondarySortValue, thirdSortValue] = offset
      .split("|")
      .filter((segment) => segment !== "reversed");
    let idSortValue = secondarySortValue;
    let secondValue = null;
    const isUndefined = primarySortValue === "undefined";

    if (thirdSortValue) {
      idSortValue = thirdSortValue;
      // @ts-expect-error TS2322
      secondValue = secondarySortValue;
    }
    // @ts-expect-error TS2345
    const transformedIdSortValue = MongoRepository.transformSortValue("id", idSortValue);
    const transformedPrimarySortValue = isUndefined
      ? null
      : // @ts-expect-error TS2345
        MongoRepository.transformSortValue(sortField, primarySortValue, secondValue);
    const sortOperator = direction === SortOrderMongo.ASC ? "$gt" : "$lt";

    if (sortField === "expenseType" || sortField === "costCenter") {
      // @ts-expect-error TS2339
      const rankValue = transformedPrimarySortValue?.rank;
      // @ts-expect-error TS2339
      const nameValue = transformedPrimarySortValue?.value;
      const nameField = sortField === "expenseType" ? "expenseTypeName" : "costCenterName";

      return [
        { [primarySortFieldName]: { $gt: rankValue } }, // Sort by rank is always ascending
        {
          [primarySortFieldName]: rankValue,
          [nameField]: { [sortOperator]: nameValue },
        },
        {
          [primarySortFieldName]: rankValue,
          [nameField]: nameValue,
          [SECONDARY_SORT_FIELD_NAME]: { [sortOperator]: transformedIdSortValue },
        },
      ];
    } else if (sortField === "postedDateTime") {
      const transformedSecondarySortValue = MongoRepository.transformSortValue(
        "dateTime",
        // @ts-expect-error TS2345
        secondValue,
      );
      const reverseSortOperator = direction === SortOrderMongo.ASC ? "$lt" : "$gt";
      const isTransactionSettledValue = !!transformedPrimarySortValue;
      return [
        {
          isTransactionSettled: { [reverseSortOperator]: isTransactionSettledValue },
        },
        {
          isTransactionSettled: isTransactionSettledValue,
          postedDateTime: { [sortOperator]: transformedPrimarySortValue },
        },
        {
          isTransactionSettled: isTransactionSettledValue,
          postedDateTime: transformedPrimarySortValue,
          dateTime: { [sortOperator]: transformedSecondarySortValue },
        },
        {
          isTransactionSettled: isTransactionSettledValue,
          postedDateTime: transformedPrimarySortValue,
          dateTime: transformedSecondarySortValue,
          [SECONDARY_SORT_FIELD_NAME]: { [sortOperator]: transformedIdSortValue },
        },
      ];
    } else {
      const queryOffset: Document[] = [
        { [primarySortFieldName]: { [sortOperator]: transformedPrimarySortValue } },
        {
          [primarySortFieldName]: transformedPrimarySortValue,
          [SECONDARY_SORT_FIELD_NAME]: { [sortOperator]: transformedIdSortValue },
        },
      ];

      if (isUndefined) {
        if (direction === SortOrderMongo.ASC) {
          queryOffset.push({ [primarySortFieldName]: { $ne: null } });
        }
      } else {
        if (direction === SortOrderMongo.DESC) {
          queryOffset.push(
            ...[{ [primarySortFieldName]: null }, { [primarySortFieldName]: { $exists: false } }],
          );
        }
      }

      return queryOffset;
    }
  }

  static buildQuery(item: IFilter, query) {
    const queryParam = ["$range", "$lt", "$gt"].includes(item.operator)
      ? item.value
      : {
          [item.operator]: item.value,
        };

    if (item.operator === "$regex") {
      queryParam.$options = "i";
    }

    if (!item.property) {
      query.$and.push(queryParam);
    } else if (item.property === "_id.ID") {
      query.$and.push({
        [item.property]: queryParam,
      });
    } else if (item.operator === "$null") {
      query.$and.push({
        $or: [
          {
            $and: [
              {
                $or: [{ areSplitsInDraft: { $ne: false } }, isNotASplit],
              },
              { [item.noSplitsProp ?? item.property]: null },
            ],
          },
          {
            $and: [
              { areSplitsInDraft: { $ne: true } },
              isASplit,
              {
                $or: [
                  { [`splitsOriginal.${item.splitsProp}`]: null },
                  { [`splitsOriginal.${item.splitsProp}`]: { $exists: false } },
                ],
              },
            ],
          },
        ],
      });
    } else {
      query.$and.push({
        $or: [
          {
            [item.property]: queryParam,
          },
          {
            [`splitsOriginal.${item.property}`]: queryParam,
          },
        ],
      });
    }
  }

  public async getSpenderKPI({
    isEA,
    viewID,
    filter,
    approvalStatus,
    uniqueStatuses,
    includeTransferStatus = false,
  }: PropsSpenderKPI): Promise<ResultSpenderKPI> {
    const queries: IGetExpensesQueries = {
      spanName: "spendKPI",
      viewQuery: {},
      filterQuery: {},
      hasReimbursementFilters: false,
    };

    if ([SpendKPIViewType.Flagged, SpendKPIViewType.AuditCleared].includes(viewID)) {
      queries.filterQuery!.$and = [flagQueries[`${viewID}-kpi`]];
      // Temporary remove isPersonal and flags.group.type from filter if they are part of audit-cleared or flagged view
      // Later when audit-cleared and flagged filters will be sent via viewName by all clients,
      // and when clients no longer send isPersonal and flags.group.type conditions as part of filter, we can remove this
      // eslint-disable-next-line no-param-reassign
      filter = filter?.replace(/(?:isPersonal|flags\.group\.type)\[\w*\]:.*?(?:;+|$)/g, "");
    }

    if (isEA && this.ctx.user.ID) {
      queries.viewQuery.approvers = {
        $elemMatch: {
          "user.userID.ID": this.ctx.user.ID,
          status: approvalStatus ? { $in: approvalStatus.split(",") } : "pending",
        },
      };
    }

    if (!isEA) {
      queries.viewQuery = this.addConstraintsToFilter(queries.viewQuery);
    }

    if (filter) {
      const nameIDMaps = await getNameIDMaps(filter, this.ctx.user.orgID, this.ctx);
      this.addFiltersToQueries({ filter, queries, nameIDMaps });
    }

    const transferStatusStage =
      queries.hasReimbursementFilters && includeTransferStatus ? this.getTransferStatusStage() : [];

    const baseQuery = MongoSpenderKPI.getBaseQuery({
      orgID: this.ctx.user.orgID,
      statuses: uniqueStatuses,
      transferStatusStage,
      ...queries,
    });

    this.ctx.logger.verbose(`viewID = ${viewID} MongoSpenderKPI query`, {
      baseQuery: stringifyMongo(baseQuery),
    });
    return MongoSpenderKPI.getResponseBody({
      baseQuery,
      ctx: this.ctx,
      spanName: queries.spanName,
      viewID,
    });
  }

  public async getMyExpenses(params: GetMyExpensesRequestOptions): Promise<IExpense[]> {
    const { offset, limit, includeTransferStatus, sort, returnOnlyIDs } = params;
    const queries = await this.generateGetMyExpensesQuery(params);
    const project = returnOnlyIDs
      ? { postedDateTime: 1, dateTime: 1, isOOP: 1, isMileage: 1 }
      : null;
    const res = await this.getExpenses({
      ...queries,
      offset,
      limit,
      project,
      sort,
      includeTransferStatus,
    });
    return res.items;
  }

  public async updateCustomFieldValue(listItem: { ID: string; name: string }, orgID: string) {
    const mongo = new MongoExpense(this.ctx);

    this.ctx.logger.info("updateCustomFieldValue orgID", { orgID });

    await mongo.updateMany(
      {
        "_id.orgID": toMongoUUID(orgID),
        status: { $ne: "readyToPost" },
        "splits.customFields.valueID": listItem.ID,
      },
      { $set: { "splits.$[].customFields.$[field].value": listItem.name } },
      { arrayFilters: [{ "field.valueID": listItem.ID }] },
    );
  }

  getSummaryPivotBaseFacet(pivotTypeFilter: PivotTypeFilter) {
    const notSplits: Filter<Document>[] = [
      {
        $match: {
          $and: [
            {
              $or: [{ areSplitsInDraft: { $ne: false } }, isNotASplit],
            },
          ],
        },
      },
      {
        $group: {
          _id: "$_id",
          amount: {
            $first: "$amount",
          },
          orgID: {
            $first: "$splits.ID.orgID",
          },
        },
      },
      {
        $group: {
          _id: "$orgID",
          amount: {
            $sum: "$amount",
          },
          expenseCount: {
            $count: {},
          },
        },
      },
    ];
    const splits: Filter<Document>[] = [
      {
        $match: {
          $and: [
            {
              areSplitsInDraft: {
                $ne: true,
              },
            },
            isASplit,
          ],
        },
      },
      {
        $group: {
          _id: "$splits.ID",
          splits: {
            $first: "$splits",
          },
          orgID: {
            $first: "$splits.ID.orgID",
          },
        },
      },
      {
        $group: {
          _id: "$orgID",
          amount: {
            $sum: "$splits.amount",
          },
          expenseCount: {
            $count: {},
          },
        },
      },
    ];

    if (this.ctx.user.hasRole("insightsViewer") && !this.hasDirectExpensesAccess()) {
      const accessibleCCs = _.get(this.ctx.user.insightsViewerOf, "costCenters", []).map(
        // @ts-expect-error TS2339
        (cc) => cc.ID,
      );
      notSplits[0]!.$match.$and.push({
        costCenterID: { $in: accessibleCCs },
      });

      splits[0]!.$match.$and.push({
        "splits.costCenter.ID.ID": { $in: accessibleCCs.map((item) => transformToMongoID(item)) },
      });
    }

    if (pivotTypeFilter && ["costcenter", "expensetype"].includes(pivotTypeFilter.pivotType)) {
      let etFilterNotSplits;
      let etFilterSplits;

      switch (pivotTypeFilter.pivotType) {
        case "costcenter":
          if (_.isEqual(pivotTypeFilter.itemID, "null")) {
            etFilterNotSplits = {
              $or: [{ costCenterID: null }, { costCenterID: { $exists: false } }],
            };
            etFilterSplits = { "splits.costCenter.ID.ID": { $exists: false } };
          } else {
            etFilterNotSplits = { costCenterID: pivotTypeFilter?.itemID };
            etFilterSplits = {
              "splits.costCenter.ID.ID": transformToMongoID(pivotTypeFilter?.itemID),
            };
          }
          break;
        case "expensetype":
          if (_.isEqual(pivotTypeFilter.itemID, "null")) {
            etFilterNotSplits = {
              $or: [{ expenseTypeID: null }, { expenseTypeID: { $exists: false } }],
            };
            etFilterSplits = { "splits.expenseType.ID.ID": { $exists: false } };
          } else {
            etFilterNotSplits = { expenseTypeID: pivotTypeFilter?.itemID };
            etFilterSplits = {
              "splits.expenseType.ID.ID": transformToMongoID(pivotTypeFilter?.itemID),
            };
          }
          break;
      }

      notSplits[0]!.$match.$and.push(etFilterNotSplits);
      splits[0]!.$match.$and.push(etFilterSplits);
    }
    return { notSplits, splits };
  }

  getSpendByPivotTypeQuery(filter: string, pivotType: string, orgID: string) {
    const [, from, to] = `${filter};`.match(/postedDateTime\[range\]:(.*?),(.*?);/) ?? [];
    const mainQuery: Document[] = [
      {
        $match: {
          "_id.orgID": transformToMongoID(orgID),
          isTransactionSettled: true,
          _deleted: null,
          rejectedDateTime: { $exists: false },
          ...readyToViewOnInsightsReport,
          ...(from && {
            postedDateTime: {
              $gte: toDate(from),
              $lte: toDate(to),
            },
          }),
        },
      },
    ];

    mainQuery.push({
      $unwind: {
        path: "$splits",
        includeArrayIndex: "splitIndex",
        preserveNullAndEmptyArrays: true,
      },
    });
    if (pivotType.includes("customFields")) {
      const notSplits: Filter<Document>[] = [
        {
          $match: {
            "splits.customFields": {
              $elemMatch: {
                property: pivotType.replace("customFields.", ""),
                value: { $ne: null },
              },
            },
          },
        },
        {
          $match: {
            $or: [{ areSplitsInDraft: { $ne: false } }, isNotASplit],
          },
        },
        {
          $project: {
            _id: 1,
            amount: 1,
            merchant: 1,
            "splits.customFields": {
              $filter: {
                input: "$splits.customFields",
                as: "field",
                cond: {
                  $eq: ["$$field.property", pivotType.replace("customFields.", "")],
                },
              },
            },
          },
        },
        {
          $group: {
            _id: "$_id",
            amount: { $first: "$amount" },
            customFields: { $first: "$splits.customFields" },
            avatarURI: { $first: "$merchant.logoUri" },
          },
        },
        {
          $group: {
            _id: "$customFields.value",
            ID: { $first: "$customFields.value" },
            amount: { $sum: "$amount" },
            expenseCount: { $count: {} },
            avatarURI: { $first: "$avatarURI" },
          },
        },
      ];
      const splits: Filter<Document>[] = [
        {
          $match: {
            "splits.customFields": {
              $elemMatch: {
                property: pivotType.replace("customFields.", ""),
                value: { $ne: null },
              },
            },
          },
        },
        {
          $match: { $and: [{ areSplitsInDraft: { $ne: true } }, isASplit] },
        },
        {
          $project: {
            _id: 1,
            amount: 1,
            merchant: 1,
            "splits.amount": 1,
            "splits.ID": 1,
            "splits.customFields": {
              $filter: {
                input: "$splits.customFields",
                as: "field",
                cond: {
                  $eq: ["$$field.property", pivotType.replace("customFields.", "")],
                },
              },
            },
          },
        },
        {
          $group: {
            _id: "$splits.ID",
            ID: { $first: "$_id.ID" },
            amount: { $first: "$splits.amount" },
            customFields: { $first: "$splits.customFields" },
            avatarURI: { $first: "$merchant.logoUri" },
          },
        },
        {
          $group: {
            _id: "$customFields.value",
            ID: { $first: "$customFields.value" },
            amount: { $sum: "$amount" },
            expenseCount: { $count: {} },
            avatarURI: { $first: "$avatarURI" },
          },
        },
      ];
      // eslint-disable-next-line @typescript-eslint/naming-convention
      const AllCount: Filter<Document>[] = [
        {
          $group: {
            _id: "$splits.ID",
            ID: { $first: "$_id.ID" },
            amount: { $first: "$amount" },
          },
        },
        {
          $group: {
            _id: "$ID",
            amount: { $first: "$amount" },
            expenseCount: { $count: {} },
          },
        },
      ];

      if (this.ctx.user.hasRole(RoleCode.insightsViewer) && !this.ctx.user.hasRole(RoleCode.FM)) {
        const accessibleCCs = _.get(
          this.ctx.user.insightsViewerOf,
          "costCenters",
          [] as IUserCostCenter[],
        ).map((cc) => cc.ID);

        notSplits.unshift({
          $match: {
            costCenterID: { $in: accessibleCCs },
          },
        });

        splits.unshift({
          $match: {
            "splits.costCenter.ID.ID": {
              $in: accessibleCCs.map((item) => transformToMongoID(item)),
            },
          },
        });

        AllCount.unshift({
          $match: {
            $or: [
              {
                $or: [{ areSplitsInDraft: { $ne: false } }, isNotASplit],
                costCenterID: { $in: accessibleCCs },
              },
              {
                areSplitsInDraft: { $ne: true },
                ...isASplit,
                "splits.costCenter.ID.ID": {
                  $in: accessibleCCs.map((item) => transformToMongoID(item)),
                },
              },
            ],
          },
        });
      }

      mainQuery.push({ $facet: { notSplits, splits, AllCount } });
      return mainQuery;
    } else {
      const facet: Filter<Document> = {
        $facet: {
          notSplits: [
            {
              $match: {
                $and: [
                  {
                    $or: [
                      {
                        areSplitsInDraft: { $ne: false },
                      },
                      isNotASplit,
                    ],
                  },
                ],
              },
            },
          ],
          splits: [
            {
              $match: {
                $and: [
                  {
                    areSplitsInDraft: { $ne: true },
                  },
                  isASplit,
                ],
              },
            },
          ],
        },
      };

      if (this.ctx.user.hasRole(RoleCode.insightsViewer) && !this.ctx.user.hasRole(RoleCode.FM)) {
        const accessibleCCs = _.get(this.ctx.user.insightsViewerOf, "costCenters", []).map(
          // @ts-expect-error TS2339
          (cc) => cc.ID,
        );

        if (accessibleCCs?.length) {
          facet.$facet.notSplits.push({
            $match: {
              costCenterID: { $in: accessibleCCs },
            },
          });

          facet.$facet.splits.push({
            $match: {
              "splits.costCenter.ID.ID": {
                $in: accessibleCCs.map((item) => transformToMongoID(item)),
              },
            },
          });
        }
      }

      if (filter.includes("merchant.ID[eq]")) {
        const merchantID = filter
          ?.split(";")
          ?.find((item) => item?.includes("merchant.ID[eq]"))
          ?.replace("merchant.ID[eq]:", "");
        const merchantFilter = { "merchant.ID": merchantID };
        facet.$facet.notSplits[0].$match.$and.push(merchantFilter);
        facet.$facet.splits[0].$match.$and.push(merchantFilter);
      }
      if (filter.includes("userID[eq]")) {
        const userID = filter
          ?.split(";")
          ?.find((item) => item?.includes("userID[eq]"))
          ?.replace("userID[eq]:", "");
        const userFilter = { "user.userID.ID": userID };
        facet.$facet.notSplits[0].$match.$and.push(userFilter);
        facet.$facet.splits[0].$match.$and.push(userFilter);
      }
      if (filter.includes("expenseTypeID[eq]")) {
        if (filter.includes("expenseTypeID[eq]:null")) {
          const etFilterNotSplits = {
            $or: [{ expenseTypeID: null }, { expenseTypeID: { $exists: false } }],
          };
          const etFilterSplits = { "splits.expenseType.ID.ID": { $exists: false } };
          facet.$facet.notSplits[0].$match.$and.push(etFilterNotSplits);
          facet.$facet.splits[0].$match.$and.push(etFilterSplits);
        } else {
          const etID = filter
            ?.split(";")
            ?.find((item) => item?.includes("expenseTypeID[eq]:"))
            ?.replace("expenseTypeID[eq]:", "");
          const etFilterNotSplits = { expenseTypeID: etID };
          // @ts-expect-error TS2345
          const etFilterSplits = { "splits.expenseType.ID.ID": transformToMongoID(etID) };
          facet.$facet.notSplits[0].$match.$and.push(etFilterNotSplits);
          facet.$facet.splits[0].$match.$and.push(etFilterSplits);
        }
      }
      if (filter.includes("costCenterID[eq]")) {
        if (filter.includes("costCenterID[eq]:null")) {
          const ccFilterNotSplits = {
            $or: [{ costCenterID: null }, { costCenterID: { $exists: false } }],
          };
          const ccFilterSplits = { "splits.costCenter.ID.ID": { $exists: false } };
          facet.$facet.notSplits[0].$match.$and.push(ccFilterNotSplits);
          facet.$facet.splits[0].$match.$and.push(ccFilterSplits);
        } else {
          const ccID = filter
            ?.split(";")
            ?.find((item) => item?.includes("costCenterID[eq]:"))
            ?.replace("costCenterID[eq]:", "");
          const ccFilterNotSplits = { costCenterID: ccID };
          // @ts-expect-error TS2345
          const ccFilterSplits = { "splits.costCenter.ID.ID": transformToMongoID(ccID) };
          facet.$facet.notSplits[0].$match.$and.push(ccFilterNotSplits);
          facet.$facet.splits[0].$match.$and.push(ccFilterSplits);
        }
      }
      if (filter.includes("customFields.")) {
        this.addCustomFieldsFiltersToQuery(
          filter,
          facet.$facet.notSplits[0].$match.$and,
          facet.$facet.splits[0].$match.$and,
        );
      }

      switch (pivotType) {
        case "merchant": {
          const merchantGroupQuery = {
            $group: {
              _id: "$merchant.ID",
              ID: { $first: "$merchant.ID" },
              label: { $first: "$merchant.name" },
              amount: { $sum: "$amount" },
              expenseCount: { $count: {} },
              avatarURI: { $first: "$avatarURI" },
            },
          };
          facet.$facet.notSplits.push(
            {
              $group: {
                _id: "$_id",
                amount: { $first: "$amount" },
                merchant: { $first: "$merchant" },
                avatarURI: { $first: "$merchant.logoUri" },
              },
            },
            merchantGroupQuery,
          );
          facet.$facet.splits.push(
            {
              $group: {
                _id: "$splits.ID",
                amount: { $first: "$splits.amount" },
                merchant: { $first: "$merchant" },
                avatarURI: { $first: "$merchant.logoUri" },
              },
            },
            merchantGroupQuery,
          );
          mainQuery.push(facet);
          break;
        }
        case "employee": {
          const employeeGroupQuery = {
            $group: {
              _id: "$user.userID.ID",
              ID: { $first: "$user.userID.ID" },
              amount: { $sum: "$amount" },
              expenseCount: { $count: {} },
              avatarURI: { $first: "$avatarURI" },
            },
          };
          facet.$facet.notSplits.push(
            {
              $group: {
                _id: "$_id",
                amount: { $first: "$amount" },
                user: { $first: "$user" },
                avatarURI: { $first: "$merchant.logoUri" },
              },
            },
            employeeGroupQuery,
          );
          facet.$facet.splits.push(
            {
              $group: {
                _id: "$splits.ID",
                amount: { $first: "$splits.amount" },
                user: { $first: "$user" },
                avatarURI: { $first: "$merchant.logoUri" },
              },
            },
            employeeGroupQuery,
          );
          mainQuery.push(facet);
          break;
        }
        case "expensetype": {
          facet.$facet.notSplits.push(
            {
              $group: {
                _id: "$_id",
                amount: { $first: "$amount" },
                expenseTypeID: { $first: "$expenseTypeID" },
                avatarURI: { $first: "$merchant.logoUri" },
              },
            },
            {
              $group: {
                _id: "$expenseTypeID",
                ID: { $first: "$expenseTypeID" },
                amount: { $sum: "$amount" },
                expenseCount: { $count: {} },
                avatarURI: { $first: "$avatarURI" },
              },
            },
          );
          facet.$facet.splits.push(
            {
              $group: {
                _id: "$splits.ID",
                amount: { $first: "$splits.amount" },
                expenseType: { $first: "$splits.expenseType" },
                avatarURI: { $first: "$merchant.logoUri" },
              },
            },
            {
              $group: {
                _id: "$expenseType.ID.ID",
                ID: { $first: "$expenseType.ID.ID" },
                amount: { $sum: "$amount" },
                expenseCount: { $count: {} },
                avatarURI: { $first: "$avatarURI" },
              },
            },
          );
          mainQuery.push(facet);
          break;
        }
        case "costcenter": {
          facet.$facet.notSplits.push(
            {
              $group: {
                _id: "$_id",
                amount: { $first: "$amount" },
                costCenterID: { $first: "$costCenterID" },
                avatarURI: { $first: "$merchant.logoUri" },
              },
            },
            {
              $group: {
                _id: "$costCenterID",
                ID: { $first: "$costCenterID" },
                amount: { $sum: "$amount" },
                expenseCount: { $count: {} },
                avatarURI: { $first: "$avatarURI" },
              },
            },
          );
          facet.$facet.splits.push(
            {
              $group: {
                _id: "$splits.ID",
                amount: { $first: "$splits.amount" },
                costCenter: { $first: "$splits.costCenter" },
                avatarURI: { $first: "$merchant.logoUri" },
              },
            },
            {
              $group: {
                _id: "$costCenter.ID.ID",
                ID: { $first: "$costCenter.ID.ID" },
                amount: { $sum: "$amount" },
                expenseCount: { $count: {} },
                avatarURI: { $first: "$avatarURI" },
              },
            },
          );
          mainQuery.push(facet);
          break;
        }
        default: {
          break;
        }
      }

      return mainQuery;
    }
  }

  async getAttendees(orgID: string, userID: string): Promise<IAttendee[]> {
    const aggregation: any = [
      {
        $match: {
          "_id.orgID": transformToMongoID(orgID),
          "user.userID.ID": userID,
          _deleted: null,
          "splits.attendees.0": { $exists: true },
        },
      },
      {
        $unwind: {
          path: "$splits",
        },
      },
      {
        $match: {
          "splits.attendees.0": { $exists: true },
        },
      },
      {
        $unwind: {
          path: "$splits.attendees",
        },
      },
      {
        $group: {
          _id: "$splits.attendees.fullName",
          fullName: { $first: "$splits.attendees.fullName" },
          relationship: { $first: "$splits.attendees.relationship" },
        },
      },
      {
        $sort: {
          fullName: SortOrderMongo.ASC,
        },
      },
      {
        $project: {
          _id: 0,
        },
      },
    ];

    const mongo = new MongoExpense(this.ctx);
    return mongo.aggregate<IAttendee>(aggregation, "attendee");
  }

  public async getStatusCodes(orgID: string): Promise<IStatusCodeResponse[]> {
    const queryForEA: Filter<Document>[] = [];
    if (this.ctx.user.hasRole(RoleCode.EA) && !this.hasDirectExpensesAccess()) {
      queryForEA.push({
        $elemMatch: {
          "approvers.user.userID.ID": this.ctx.user.ID,
          $or: [
            {
              "approvers.status": { $in: ["pending", "approved", "rejected", "skipped"] },
            },
            {
              status: {
                $in: REVIEWED_STATUSES,
              },
            },
          ],
        },
      });
    }
    const query = [
      {
        $match: {
          "_id.orgID": transformToMongoID(orgID),
        },
      },
      ...queryForEA,
      ...this.groupByStatusQuery,
    ];
    const mongo = new MongoExpense(this.ctx);
    const response = await mongo.aggregate<IStatusCodeResponse>(query, "statusCodes");
    return this.prepareStatusCodes(response);
  }

  public async getMyStatusCodes(orgID: string, userID: string): Promise<IStatusCodeResponse[]> {
    const mongo = new MongoExpense(this.ctx);
    const query: Document[] = [
      {
        $match: {
          "_id.orgID": transformToMongoID(orgID),
          "user.userID.ID": userID,
          _deleted: null,
        },
      },
      ...this.groupByStatusQuery,
    ];
    const response = await mongo.aggregate<IStatusCodeResponse>(query, "myStatusCodes");
    return this.prepareStatusCodes(response);
  }

  private prepareStatusCodes(codes: IStatusCodeResponse[]): IStatusCodeResponse[] {
    const res = [...codes];
    ALL_EXPENSE_STATUSES.forEach((code) => {
      if (!res.some((s) => s.code === code)) {
        res.push({
          code,
          count: 0,
        });
      }
    });

    return res;
  }

  async searchExpenses(
    params: SearchExpensesRequestOptions,
  ): Promise<IExpense[] | { ID: string }[]> {
    const { orgID, limit, expenseIDsOnly, dateRange, status, transactionID, filter } = params;
    const viewQuery: Filter<Document> = {
      "_id.orgID": transformToMongoID(orgID),
    };
    viewQuery.$and = [];

    const queries: IGetExpensesQueries = {
      spanName: "search",
      filterQuery: null,
      viewQuery,
    };

    const project = expenseIDsOnly ? { ID: 1 } : null;

    if (dateRange) {
      const dates = dateRange.split(",");

      if (dates.length === 2 && dates[0]) {
        const startDate = dates[0].trim();
        const endDate = dates[1]!.trim();
        this.ctx.logger.verbose("Parsing date range for search", {
          dateRange,
          startDate,
          endDate,
          startParsed: toDate(startDate),
          endParsed: toDate(endDate),
        });
        viewQuery.$and.push({
          postedDateTime: {
            $gte: toDate(startDate),
            $lte: toDate(endDate),
          },
        });
      }
    }

    if (status) {
      const statuses = status.split(",");
      viewQuery.$and.push({
        status: { $in: statuses },
      });
    }

    if (transactionID) {
      viewQuery.$and.push({
        transactionID,
      });
    }

    if (filter) {
      const nameIDMaps = await getNameIDMaps(filter, orgID, this.ctx);
      this.addFiltersToQueries({ filter, queries, nameIDMaps });
    }

    const res = await this.getExpenses({
      ...queries,
      limit: Number(limit === -1 ? 10000 : limit),
      project,
    });

    if (!res?.items) {
      return ApiResponse.ok([]) as unknown as IExpense[];
    }

    if (expenseIDsOnly) {
      this.ctx.logger.verbose("Mongo searchExpenses expenseIDsOnly result length", {
        length: res.items?.length,
      });

      return (
        res.items?.map((el) => ({
          ID: el.ID,
        })) || []
      );
    }
    this.ctx.logger.verbose("Mongo searchExpenses result length", { length: res.items?.length });
    return res.items;
  }

  private async getExpensesQueryForEAandIV({
    approvalStatus,
    prioritizeRole,
    filter,
    orgID,
    status,
  }: {
    orgID: string;
    approvalStatus?: string;
    filter?: string;
    prioritizeRole?: string;
    status?: string;
  }): Promise<{
    approversQuery: Filter<Document> | null;
    costCenterIDsQuery: Filter<Document> | null;
  }> {
    const { ctx } = this;
    let filterOnlyForIV = false;
    if (prioritizeRole === RoleCode.insightsViewer && ctx.user.hasRole(RoleCode.insightsViewer)) {
      filterOnlyForIV = true;
      let overrideFilter = filter; // Do not initialize to empty string here. Keep it null
      // If user is an Insights Viewer but not a FM then restrict response to only accessible cost centers

      if (ctx.user.hasRole(RoleCode.insightsViewer) && !this.hasDirectExpensesAccess()) {
        overrideFilter = overrideFilter || "";
        ctx.logger.verbose("The user is an Insights Viewer so override the query filter");
        // Extract the cost center IDs the user has access to for Insights

        const accessibleCCs = _.get(ctx.user.insightsViewerOf, "costCenters", []).map(
          // @ts-expect-error TS2339
          (cc) => cc.ID,
        );

        if (!_.isEmpty(accessibleCCs)) {
          // Extract the cost center IDs from the request filter
          const costCenterIDsFilter = filterGetPropertyArray(overrideFilter, "costCenterID");
          if (costCenterIDsFilter?.length) {
            // Select only the IDs in common
            const commonIDs = _.intersectionWith(
              accessibleCCs,
              costCenterIDsFilter,
              (a, b) => a === b.value,
            );
            const newFilter = `costCenterID[eq]:${commonIDs.join(",")}`;
            // eslint-disable-next-line no-useless-escape
            overrideFilter = overrideFilter.replace(/costCenterID\[\w*\]\:.*?\;|$/, newFilter); // costCenterID[eq]:1a2b3c
          } else {
            const newFilter = `costCenterID[eq]:${accessibleCCs.join(",")}`;
            const prependSeparator = overrideFilter.length ? ";" : "";
            overrideFilter = `${overrideFilter}${prependSeparator}${newFilter}`;
          }
        }
        ctx.logger.verbose("Override query filter with:", { overrideFilter });
      }
      // eslint-disable-next-line no-param-reassign
      filter = overrideFilter;
    }
    let costCenterIDs: string[] = [];
    let isEAUser = false;
    if (
      ((prioritizeRole === RoleCode.EA &&
        (ctx.user.hasRole(RoleCode.EA) || this.hasDirectExpensesAccess())) ||
        (ctx.user.hasRole(RoleCode.EA) && this.hasDirectExpensesAccess() === false)) &&
      filterOnlyForIV === false
    ) {
      isEAUser = true;
      const fullName = `${ctx.user.firstName} ${ctx.user.lastName}`;
      ctx.logger.verbose(
        `${fullName} is an approver. Adding specific cost centers IDs to find those expenses the user can approve or reject...`,
      );
      costCenterIDs = await CostCenters.getIDsForApprover(orgID, ctx.user.ID, ctx);
    }
    let approversQuery: Filter<Document> | null = null;

    if (isEAUser) {
      // if prioritizeRole is 'EA' then also returning expenses where current user is one of the approvers
      if (prioritizeRole === "EA") {
        const EACombinedQuery = {
          $and: [],
        };

        if (approvalStatus) {
          // @ts-expect-error TS2345
          EACombinedQuery.$and.push({
            approvers: {
              $elemMatch: {
                "user.userID.ID": ctx.user.ID,
                status: { $in: approvalStatus.split(",") },
              },
            },
          });
        }

        // adding approved/rejected expenses which became such after/before current user's approval
        if (status) {
          const EAStatusQuery: any = [
            {
              "approvers.user.userID.ID": ctx.user.ID,
              status: { $in: status.split(",") },
            },
          ];

          if (status.includes("rejected")) {
            EAStatusQuery.push({
              "approvers.user.userID.ID": ctx.user.ID,
              ...this.addReadyToPostStatusQueryByApproveOrReject("rejected"),
            });
          }

          if (status.includes("approved")) {
            EAStatusQuery.push({
              "approvers.user.userID.ID": ctx.user.ID,
              ...this.addReadyToPostStatusQueryByApproveOrReject("approved"),
            });
          }

          // @ts-expect-error TS2345
          EACombinedQuery.$and.push({
            $or: EAStatusQuery,
          });
        }

        if (EACombinedQuery.$and.length > 0) {
          approversQuery = EACombinedQuery;
        }
      } else {
        approversQuery = {
          "approvers.status": "pending",
          "approvers.user.userID.ID": ctx.user.ID,
        };
        if (costCenterIDs.length !== 0) {
          approversQuery = {
            $or: [
              {
                "splits.costCenter.ID.ID": {
                  $in: costCenterIDs.map((id) => transformToMongoID(id)),
                },
                ...isNotASplit,
              },
              approversQuery,
            ],
          };
        }
      }
      costCenterIDs = [];
    }

    let costCenterIDsQuery: Filter<Document> | null = null;
    if (costCenterIDs.length !== 0) {
      costCenterIDsQuery = {
        "splits.costCenter.ID.ID": { $in: costCenterIDs.map((id) => transformToMongoID(id)) },
        ...isNotASplit,
      };
    }

    return {
      approversQuery,
      costCenterIDsQuery,
    };
  }

  private addReadyToPostStatusQueryByApproveOrReject(status: "rejected" | "approved") {
    const dateTimePropName = status === "rejected" ? "rejectedDateTime" : "approvedDateTime";
    return {
      status: "readyToPost",
      [dateTimePropName]: {
        $exists: true,
      },
    };
  }

  public async getExpensesByParams({
    limit = DEFAULT_SIZE_LIMIT,
    offset,
    orgID,
    personal = false,
    spanName,
    status,
    statusOOP,
    userID,
    costCenterID,
    prioritizeRole,
    approvalStatus,
    filter,
    returnOnlyIDs = false,
    sort = `${DEFAULT_SORT_FIELD}|${SortOrderType.DESC}`,
    withoutCheckRoles,
    includeTransferStatus,
  }: GetExpensesParams): Promise<IExpense[]> {
    const { ctx } = this;

    try {
      const viewQuery: Filter<Document> = {
        ...getFlagQueriesByFilter(filter),
        "_id.orgID": transformToMongoID(orgID),
      };
      // Temporary remove isPersonal and flags.group.type from filter if they are part of audit-cleared or flagged view
      // Later when audit-cleared and flagged filters will be sent via viewName by all clients,
      // and when clients no longer send isPersonal and flags.group.type conditions as part of filter, we can remove this
      // eslint-disable-next-line no-param-reassign
      filter = filter?.replace(/(?:isPersonal|flags\.group\.type)\[\w*\]:.*?(?:;+|$)/g, (x) =>
        viewQuery.$and ? "" : x,
      );
      viewQuery.$and ??= [];
      const filterQuery: Filter<Document> | null = {};
      filterQuery.$and = [];
      const queries: IGetExpensesQueries = {
        spanName: spanName ?? "byParams",
        filterQuery,
        viewQuery,
      };

      if (!statusOOP && !withoutCheckRoles) {
        viewQuery.$and.push(
          prioritizeRole && prioritizeRole === RoleCode.insightsViewer
            ? readyToViewOnInsights
            : readyToViewOnExpenseHub,
        );
      }

      if (prioritizeRole && prioritizeRole === RoleCode.insightsViewer) {
        viewQuery.$and.push({
          $and: [
            {
              isOOP: false,
            },
            {
              rejectedDateTime: {
                $exists: false,
              },
            },
          ],
        });
      }

      if (prioritizeRole !== RoleCode.EA) {
        if (status && !statusOOP) {
          viewQuery.$and.push({
            status: {
              $in: status.split(","),
            },
          });
        }

        if (statusOOP && !status) {
          viewQuery.$and.push({
            status: {
              $in: statusOOP.split(","),
            },
          });
        }

        if (status && statusOOP) {
          const combinedStatus: string[] = _.uniq(`${status},${statusOOP}`.split(","));
          viewQuery.$and.push({
            status: {
              $in: combinedStatus,
            },
          });
        }
      }

      if (!withoutCheckRoles) {
        const { costCenterIDsQuery, approversQuery } = await this.getExpensesQueryForEAandIV({
          approvalStatus,
          prioritizeRole,
          filter,
          orgID,
          status,
        });

        if (approversQuery) {
          if (approversQuery.$or?.length) {
            filterQuery.$and.push(approversQuery);
          } else {
            viewQuery.$and.push(approversQuery);
          }
        }
        if (costCenterIDsQuery) {
          filterQuery.$and.push(costCenterIDsQuery);
        }
      }

      if (costCenterID) {
        filterQuery.$and.push({
          "splits.costCenter.ID.ID": transformToMongoID(costCenterID),
          ...isNotASplit,
        });
      }

      if (userID) {
        viewQuery.$and.push({
          "user.userID.ID": userID,
        });
      }

      if (personal) {
        filterQuery.$and.push({
          isPersonal: personal,
        });
      }

      if (filter) {
        const nameIDMaps = await getNameIDMaps(filter, orgID, ctx);
        this.addFiltersToQueries({ filter, queries, nameIDMaps });
      }

      const project = returnOnlyIDs ? ({ ID: 1, postedDateTime: 1, dateTime: 1 } as any) : null;
      if (returnOnlyIDs && prioritizeRole === RoleCode.EA) {
        project.approvers = 1;
        project.status = 1;
      }

      const omitConstraints =
        prioritizeRole === RoleCode.EA || prioritizeRole === RoleCode.insightsViewer;

      const expenses = await this.getExpenses({
        ...queries,
        offset,
        limit: Number(limit) === -1 ? 9999 : limit,
        project,
        sort,
        includeTransferStatus,
        omitConstraints,
      });
      return expenses?.items;
    } catch (e) {
      ctx.logger.error("Mongo getExpensesByParams error", {
        error: CIDError.exposeErrorProperties(e),
      });
      throw e;
    }
  }

  public async getPurposes(orgID: string, userID: string): Promise<IPurposesResponse> {
    const mongo = new MongoExpense(this.ctx);
    const query = [
      {
        $match: {
          "_id.orgID": transformToMongoID(orgID),
          "user.userID.ID": userID,
          _deleted: null,
        },
      },
      {
        $sort: {
          dateTime: SortOrderMongo.DESC,
        },
      },
      {
        $unwind: {
          path: "$splits",
          includeArrayIndex: "splitIndex",
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $match: {
          $and: [
            { "splits.purpose": { $ne: null } },
            { "splits.purpose": { $exists: true } },
            isNotASplit,
          ],
        },
      },
    ];

    const expenses = await mongo.aggregate<IExpense>(query, "purposes");

    const response = {
      suggested: [],
      recent: [],
    };

    expenses.forEach((expense) => {
      if (response.suggested.length < 3) this.addBusinessPurpose(response.suggested, expense);
      else return;
    });
    expenses.forEach((expense) => {
      if (response.recent.length < 25) this.addBusinessPurpose(response.recent, expense);
      else return;
    });

    return response;
  }

  private addBusinessPurpose(results, expense) {
    if (expense.splits.purpose && !_.includes(results, expense.splits.purpose))
      results.push(expense.splits.purpose);
  }

  private groupSplitStage(filterQuery) {
    return filterQuery
      ? [
          {
            $set: {
              splitsOriginal: "$splits",
            },
          },
          {
            $unwind: {
              path: "$splits",
              includeArrayIndex: "splitIndex",
              preserveNullAndEmptyArrays: true,
            },
          },
          ...(filterQuery
            ? [
                {
                  $match: filterQuery,
                },
              ]
            : []),
          {
           $group: {
              _id: "$_id",
              isOOP: {
                $first: "$isOOP",
              },
              isMileage: {
                $first: "$isMileage",
              },
              isTransactionSettled: {
                $first: "$isTransactionSettled",
              },
              hasReceipts: {
                $first: "$hasReceipts",
              },
              hasAutogeneratedReceipt: {
                $first: "$hasAutogeneratedReceipt",
              },
              requiresAttention: {
                $first: "$requiresAttention",
              },
              amount: {
                $first: "$amount",
              },
              currencyCode: {
                $first: "$currencyCode",
              },
              status: {
                $first: "$status",
              },
              transactionID: {
                $first: "$transactionID",
              },
              dateTime: {
                $first: "$dateTime",
              },
              approvedDateTime: {
                $first: "$approvedDateTime",
              },
              approvedBy: {
                $first: "$approvedBy",
              },
              lockedDateTime: {
                $first: "$lockedDateTime",
              },
              postedDateTime: {
                $first: "$postedDateTime",
              },
              rejectedDateTime: {
                $first: "$rejectedDateTime",
              },
              rejectedBy: {
                $first: "$rejectedBy",
              },
              submittedDateTime: {
                $first: "$submittedDateTime",
              },
              sentBackDateTime: {
                $first: "$sentBackDateTime",
              },
              lastEventDateTime: {
                $first: "$lastEventDateTime",
              },
              policyRanDateTime: {
                $first: "$policyRanDateTime",
              },
              areSplitsInDraft: {
                $first: "$areSplitsInDraft",
              },
              notReadyToSubmitReason: {
                $first: "$notReadyToSubmitReason",
              },
              user: {
                $first: "$user",
              },
              attendees: {
                $first: "$attendees",
              },
              receiptMetadata: {
                $first: "$receiptMetadata",
              },
              receiptAffidavit: {
                $first: "$receiptAffidavit",
              },
              approvers: {
                $first: "$approvers",
              },
              flags: {
                $first: "$flags",
              },
              relatedTransactions: {
                $first: "$relatedTransactions",
              },
              fields: {
                $first: "$fields",
              },
              merchant: {
                $first: "$merchant",
              },
              card: {
                $first: "$card",
              },
              sentBack: {
                $first: "$sentBack",
              },
              transactionData: {
                $first: "$transactionData",
              },
              merchantData: {
                $first: "$merchantData",
              },
              exportInfo: {
                $first: "$exportInfo",
              },
              purpose: {
                $first: "$purpose",
              },
              notes: {
                $first: "$notes",
              },
              customFields: {
                $first: "$customFields",
              },
              expenseTypeID: {
                $first: "$expenseTypeID",
              },
              costCenterID: {
                $first: "$costCenterID",
              },
              expenseTypeName: {
                $first: "$expenseTypeName",
              },
              costCenterName: {
                $first: "$costCenterName",
              },
              expenseTypeRank: {
                $first: "$expenseTypeRank",
              },
              costCenterRank: {
                $first: "$costCenterRank",
              },
              hasTravelRelatedMerchant: {
                $first: "$hasTravelRelatedMerchant",
              },
              comments: {
                $first: "$comments",
              },
              events: {
                $first: "$events",
              },
              splits: {
                $push: "$splits",
              },
            },
          },
        ]
      : [];
  }

  public async getExpenseTypeRecommender(
    mcc: string | undefined,
    merchantName: string,
  ): Promise<RecommendationOutput> {
    let isFM = true;
    try {
      const cuteMerchantName = _.escapeRegExp(merchantName);
      if (!mcc && !cuteMerchantName)
        throw new Error("Missing mcc or merchantname query parameter.");

      isFM = this.ctx.callerHasAdminAccess();
      if (isFM) {
        this.ctx.logger.verbose(
          "User already has the expenses Admin role and can get expenses for other users in the org.",
        );
      } else {
        this.ctx.user.roles = [...this.ctx.user.roles, RoleCode.FM];
        this.ctx.logger.verbose(
          "Temporarily elevating client's role to FM to get expenses for other users.",
          {
            roles: this.ctx.user.roles,
          },
        );
      }

      const { orgID, ID: userID } = this.ctx.user;

      const allExpenseTypes = await ExpenseTypes.get(
        orgID,
        {
          showDeleted: false,
          showHidden: true,
          includeGLCodes: false,
          sortByName: false,
        },
        this.ctx,
      );

      const expenseTypeNamesMap: Record<string, string> = allExpenseTypes?.reduce(
        (acc, item) => ((acc[item.ID] = item.name), acc),
        {},
      );

      const mongoInstance = new MongoInstance(this.ctx, "Center");
      const wrapper = await mongoInstance.getWrapper(
        "ExpenseTypeRecommenderData",
        new NullTransformer(this.ctx),
      );

      let activeMatches: RecommendationMatch[] = [];
      if (mcc) {
        const mccPipeline: Filter<Document>[] = [
          {
            $match: {
              "_id.orgID": transformToMongoID(orgID),
              "merchant.categoryCode": mcc,
            },
          },
          {
            $sort: {
              dateTime: SortOrderMongo.DESC,
            },
          },
          {
            $limit: 500,
          },
          {
            $addFields: {
              matchType: {
                $cond: {
                  if: {
                    $eq: ["$user.userID.ID", userID],
                  },
                  then: ExpenseMatchType.MccAndUser,
                  else: ExpenseMatchType.Mcc,
                },
              },
              scope: {
                $cond: {
                  if: {
                    $eq: ["$user.userID.ID", userID],
                  },
                  then: "Spender has other",
                  else: "Other spenders in the organization have",
                },
              },
              match: {
                $cond: {
                  if: {
                    $regexMatch: {
                      input: "$merchant.name",
                      regex: cuteMerchantName,
                      options: "i",
                    },
                  },
                  then: "merchant and mcc",
                  else: "mcc",
                },
              },
            },
          },
          {
            $group: {
              _id: {
                ID: "$expenseType.ID.ID",
                matchType: "$matchType",
              },
              scope: { $first: "$scope" },
              match: { $first: "$match" },
              expenseCount: { $count: {} },
              dateTime: { $max: "$dateTime" },
            },
          },
          {
            $addFields: {
              sortField: {
                $cond: {
                  if: {
                    $eq: ["$_id.matchType", ExpenseMatchType.MccAndUser],
                  },
                  then: "$dateTime",
                  else: "$expenseCount",
                },
              },
            },
          },
          {
            $sort: {
              "_id.matchType": SortOrderMongo.DESC,
              sortField: SortOrderMongo.DESC,
              dateTime: SortOrderMongo.DESC,
            },
          },
        ];
        const matches = await Trace.span(
          {
            name: "mongo.expenseTypeRecommendation.byMcc",
            tags: {
              mongo_method_params: JSON.stringify(mccPipeline),
            },
          },
          () => wrapper.aggregateArray<RecommendationMatch>(mccPipeline),
        );
        matches.forEach((match) => {
          match.ID = fromMongoUUID(match._id.ID);
          match.matchType = match._id.matchType;
        });
        activeMatches = matches.filter((match) => expenseTypeNamesMap[match.ID]);
      }

      if (!activeMatches.length && cuteMerchantName) {
        const namePipeline: Filter<Document>[] = [
          {
            $match: {
              "_id.orgID": transformToMongoID(orgID),
              "merchant.name": { $regex: cuteMerchantName, $options: "i" },
            },
          },
          {
            $sort: {
              dateTime: SortOrderMongo.DESC,
            },
          },
          {
            $limit: 500,
          },
          {
            $addFields: {
              matchType: {
                $cond: {
                  if: {
                    $eq: ["$user.userID.ID", userID],
                  },
                  then: ExpenseMatchType.MerchantAndUser,
                  else: ExpenseMatchType.Merchant,
                },
              },
              scope: {
                $cond: {
                  if: {
                    $eq: ["$user.userID.ID", userID],
                  },
                  then: "Spender has other",
                  else: "Other spenders in the organization have",
                },
              },
              match: "merchant",
            },
          },
          {
            $group: {
              _id: {
                ID: "$expenseType.ID.ID",
                matchType: "$matchType",
              },
              scope: { $first: "$scope" },
              match: { $first: "$match" },
              expenseCount: { $count: {} },
              dateTime: { $max: "$dateTime" },
            },
          },
          {
            $addFields: {
              sortField: {
                $cond: {
                  if: {
                    $eq: ["$_id.matchType", ExpenseMatchType.MerchantAndUser],
                  },
                  then: "$dateTime",
                  else: "$expenseCount",
                },
              },
            },
          },
          {
            $sort: {
              "_id.matchType": SortOrderMongo.DESC,
              sortField: SortOrderMongo.DESC,
              dateTime: SortOrderMongo.DESC,
            },
          },
        ];
        const matches = await Trace.span(
          {
            name: "mongo.expenseTypeRecommendation.byMerchantName",
            tags: {
              mongo_method_params: JSON.stringify(namePipeline),
            },
          },
          () => wrapper.aggregateArray<RecommendationMatch>(namePipeline),
        );
        activeMatches.forEach((match) => {
          match.ID = fromMongoUUID(match._id.ID);
          match.matchType = match._id.matchType;
        });
        activeMatches = matches.filter((match) => expenseTypeNamesMap[match.ID]);
      }

      let recommendation: RecommendationOutput;
      if (activeMatches[0]) {
        const [{ matchType }] = activeMatches;
        const resultExpenseTypes = activeMatches.filter((match) => match.matchType === matchType);
        recommendation = {
          expenseTypes: resultExpenseTypes.map((match) => ({
            ID: match.ID,
            count: match.expenseCount,
            lastUsed: fromDate(match.dateTime) ?? undefined,
            name: expenseTypeNamesMap[match.ID]!,
          })),
          reason: `${resultExpenseTypes[0]?.scope} expenses for the same ${resultExpenseTypes[0]?.match}.`,
        };
      } else {
        recommendation = Recommendation.getRecomendationFromMapping(
          this.ctx,
          mcc,
          new ExpenseTypeCollection(allExpenseTypes),
        );
      }

      const status = recommendation.expenseTypes?.length ? "SUCCESS" : "FAIL";
      this.ctx.logger.verbose(
        `ES: ExpenseTypeRecommender: ${status}, reason: ${recommendation.reason}`,
        { expenseTypes: recommendation.expenseTypes },
      );

      return recommendation;
    } catch (err) {
      this.ctx.logger.error("Unexpected error getting expense type recommendations.", {
        error: CIDError.exposeErrorProperties(err),
      });

      return {
        expenseTypes: null,
        reason: typeof err === "string" ? err : "Failed to get recommended expense types.",
      };
    } finally {
      // Revert promotion to FM
      if (!isFM) {
        this.ctx.user.roles = this.ctx.user.roles.filter((r) => r !== (RoleCode.FM as string));
      }
    }
  }

  public async mergeExpenseTypeRecommenderData({
    days,
    orgs,
  }: MergeExpenseTypeRecommenderDataOptions): Promise<void> {
    try {
      const from = days ? Time.DateTime.now().minus({ days }).toJSDate() : null;
      // 15 minutes - 10 seconds
      // to return before lambda times out.
      const timeout = 890000;

      const mongo = new MongoExpense({
        ...this.ctx,
        queryConfig: async <T extends object>(key) => {
          const config = await this.ctx.queryConfig<T>(key);
          if (key.startsWith("mongodb")) {
            (config as IMongoConfig).clientOptions ??= {};
            (config as IMongoConfig).clientOptions!.maxIdleTimeMS = timeout;
            (config as IMongoConfig).clientOptions!.socketTimeoutMS = timeout;
          }
          return config;
        },
      });
      const mergeETRecommenderDataQuery = [
        {
          $match: {
            status: "readyToPost",
            _deleted: null,
            "splits.0.expenseType.ID.ID": { $ne: null },
            ...(days ? { dateTime: { $gte: from } } : {}),
            ...(orgs ? { "_id.orgID": { $in: orgs } } : {}),
          },
        },
        {
          $project: {
            _id: 1,
            dateTime: 1,
            merchant: 1,
            expenseType: { $first: "$splits.expenseType" },
            user: 1,
          },
        },
        { $merge: { into: "ExpenseTypeRecommenderData" } },
      ];

      const wrapper = await mongo.getWrapper();
      await wrapper.aggregateArray(mergeETRecommenderDataQuery, {
        maxTimeMS: timeout,
        maxAwaitTimeMS: timeout,
      });
      this.ctx.logger.info("Successfully merged expense type recommender data", {
        from,
        days,
        orgs,
      });
    } catch (err) {
      this.ctx.logger.error("Unexpected error merging expense type recommender data.", {
        error: CIDError.exposeErrorProperties(err),
      });
    }
  }

  public async getExpenseOffsetByID(expenseID: string, orgID: string, sort: string): Promise<any> {
    const { sortField, direction } = fetchSortFieldAndDirection(sort, false);
    const mongo = new MongoExpense(this.ctx);
    // TODO Get raw expense, so that we don't have to transform sort field
    const res = (await mongo.getById(expenseID)) as IExpense;
    this.ctx.logger.verbose(`Found ${res ? 1 : 0} expenses by ID ${expenseID}`, { res });
    if (!res) return;

    // @ts-expect-error TS2345
    if (["merchantName"].includes(sortField)) {
      const mapSortFieldToMongoField = {
        merchantName: "merchant.name",
      };
      // @ts-expect-error TS2538
      const sortProperty = mapSortFieldToMongoField[sortField] ?? sortField;

      res[PRIMARY_SORT_FIELD_NAME] = _.get(res, sortProperty)?.toUpperCase();
    } else if (sortField === "expenseType" || sortField === "costCenter") {
      const nameField = sortField === "expenseType" ? "expenseTypeName" : "costCenterName";
      const rankField = sortField === "expenseType" ? "expenseTypeRank" : "costCenterRank";
      const nameValue = _.get(res, nameField) ?? "";
      const rankValue = _.get(res, rankField);

      res[PRIMARY_SORT_FIELD_NAME] = {
        rank: rankValue,
        name: nameValue.toUpperCase().trim(),
      };
    } else if (
      // @ts-expect-error TS2345
      !["postedDateTime", "dateTime", "amount", "merchantName", "attendees"].includes(sortField)
    ) {
      const mapSortFieldToMongoField = {
        businessPurpose: "purpose",
      };
      // @ts-expect-error TS2538
      const sortProperty = mapSortFieldToMongoField[sortField] ?? sortField;

      const fieldValues = [
        ...new Set(
          (_.isEmpty(res.splits) ? [res] : res.splits).map((split) =>
            String(_.get(split, sortProperty)),
          ),
        ),
      ];
      this.ctx.logger.verbose(`Generating ${sortField} offset from values on splits`, {
        fieldValues,
      });
      res[PRIMARY_SORT_FIELD_NAME] = MongoSortHelper.generatePrimaryOffset(fieldValues, direction);
    } else if (sortField === "attendees") {
      const fieldValues = [
        ...new Set(
          (_.isEmpty(res.splits) ? [res] : res.splits)
            .flatMap((split) => split.attendees)
            // @ts-expect-error TS18048
            .map((x) => x.fullName),
        ),
      ];
      this.ctx.logger.verbose("Generating offset from values on splits", {
        fieldValues,
        sortField,
      });
      // @ts-expect-error TS2345
      res[PRIMARY_SORT_FIELD_NAME] = MongoSortHelper.generatePrimaryOffset(fieldValues, direction);
    }
    return this.buildOffset(sortField || "dateTime", res);
  }

  public async getExpensesByTripsIds(
    orgID: string,
    tripsIds: string[],
  ): Promise<ITripsRelatedExpenses> {
    const mongo = new MongoExpense(this.ctx);
    const getExpenseByTripsIdsAggregation = [
      {
        $match: {
          $and: [
            {
              "_id.orgID": transformToMongoID(orgID),
            },
            {
              "fields.travel.tripID": { $in: tripsIds },
            },
          ],
        },
      },
      {
        $group: {
          _id: "$fields.travel.tripID",
          statuses: { $push: "$status" },
          expenseCount: { $count: {} },
          spent: { $sum: "$amount" },
          bookingTypes: { $addToSet: "$fields.travel.booking.type" },
        },
      },
    ];
    const result = await mongo.aggregate<ITripExpenses & { _id: string }>(
      getExpenseByTripsIdsAggregation,
      "byTripsIds",
    );
    return result.reduce((acc, { _id, ...expense }) => {
      const expenseData = { ...expense, ID: _id };
      acc[_id] = expenseData;
      return acc;
    }, {});
  }

  async getReimbursementExpensesByOrgID(
    ctx: IContext,
    {
      orgID,
      status,
      userID,
      targetDateTime = null,
    }: {
      orgID: string;
      status: string[];
      targetDateTime: string | null;
      userID: string | null;
    },
  ): Promise<TUserWithReimbursementExpenses[]> {
    // set starting search date to 1 month before current date (temporary)
    const targetStartDate = new Date();
    targetStartDate.setMonth(targetStartDate.getMonth() - 1);
    const targetStartDateTime: string = targetStartDate.toISOString();
    ctx.logger.verbose("Getting reimbursement expenses from mongo", {
      orgID,
      status,
      userID,
      targetDateTime,
      targetStartDateTime,
    });
    const mongo = new MongoExpense(this.ctx);
    const constraintsFilter = this.addConstraintsToFilter({});

    const transferStatusStage = this.getTransferStatusStage();
    const getExpensesByOrgIdAndAggregate = [
      {
        $match: {
          "_id.orgID": transformToMongoID(orgID),
          approvedDateTime: { $exists: 1 },
          isOOP: true, // only OOP expenses
          "fields.reimbursement.isReimbursable": true, // only reimbursable expenses
          // Make sure the expense is scheduled in the past
          ...(!!targetDateTime &&
            !!targetStartDateTime && {
              "fields.reimbursement.scheduledPaymentDateTime": {
                $lte: targetDateTime,
                $gte: targetStartDateTime,
              },
            }),
          // if userID is provided, the query will only consider expenses for that user
          ...(!!userID && { "user.userID.ID": userID }),
          // apply read constraints
          ...(!!constraintsFilter && constraintsFilter),
        },
      },
      ...transferStatusStage,
      {
        // This stage has to be after the transfer status stage to ensure that the status is correct
        $match: {
          "fields.reimbursement.status": status.length > 1 ? { $in: status } : status[0],
        },
      },
      {
        $group: {
          _id: "$user.userID.ID",
          userID: { $first: "$user.userID.ID" },
          orgID: { $first: "$user.userID.orgID" },
          expenses: {
            $push: {
              ID: "$_id.ID",
              currencyCode: "$currencyCode",
              amount: "$amount",
              reimbursementStatus: "$fields.reimbursement.status",
            },
          },
        },
      },
      {
        $project: { _id: 0, userID: 1, orgID: 1, expenses: 1 },
      },
    ];

    ctx.logger.info("GetReimbursements Aggregate pipeline:", {
      orgID,
      getExpensesByOrgIdAndAggregate: stringifyMongo(getExpensesByOrgIdAndAggregate),
    });

    return await mongo.aggregate<TUserWithReimbursementExpenses>(
      getExpensesByOrgIdAndAggregate,
      "reimbursementByOrgID",
    );
  }

  private getTransferStatusStage() {
    const isFM = this.ctx.callerHasAdminAccess();
    return [
      {
        $lookup: {
          from: "DwollaTransfer",
          localField: "_id",
          foreignField: "expenses.ID",
          as: "transfer",
          let: {
            sentBackOn: "$sentBackDateTime",
          },
          pipeline: [
            {
              $match: {
                expiresOn: null, // null means this is temporarily initialized but not final
                retriedByTransferID: null, // null means this is not a retry (final data available in another record)
                $expr: { $gte: ["$createdDateTime", "$$sentBackOn"] },
              },
            },
            {
              $project: {
                _id: 0,
                transferID: "$_id.ID",
                paymentDateTime: {
                  $dateToString: {
                    date: "$paymentDateTime",
                  },
                },
                status: 1,
                createdDateTime: 1,
                errorMessage: "$errorDetails.description",
                sentBackDateTime: "$$sentBackOn",
              },
            },
          ],
        },
      },
      {
        $addFields: {
          // the end result should be an array of zero or one elements. Here, grab the only element
          // in the array.
          transfer: {
            $arrayElemAt: ["$transfer", 0],
          },
        },
      },
      {
        $addFields: {
          "fields.reimbursement.status": {
            $cond: [
              {
                $or: [
                  // if this expense is part of a transfer that is paid, then it is paid no matter what
                  {
                    $in: [
                      "$transfer.status",
                      [
                        ReimbursementStatus.paidDirect,
                        ReimbursementStatus.paidIndirect,
                        ReimbursementStatus.paymentError,
                        ReimbursementStatus.paymentCancelled,
                      ],
                    ],
                  },

                  // if the created date is greater than the sendback date
                  {
                    $gt: ["$transfer.createdDateTime", "$sentBackDateTime"],
                  },
                ],
              },
              "$transfer.status", // if the above conditional is true, use the transfer status
              "$fields.reimbursement.status", // otherwise, use the status on the expense (which should be unpaid)
            ],
          },
          "fields.reimbursement.transferID": "$transfer.transferID",
          "fields.reimbursement.paymentDateTime": {
            $ifNull: ["$fields.reimbursement.paymentDateTime", "$transfer.paymentDateTime"],
          },
          "fields.reimbursement.errorMessage": isFM
            ? "$transfer.errorMessage"
            : {
                $cond: {
                  if: { $not: ["$transfer.errorMessage"] },
                  then: "$transfer.errorMessage", // this will be undefined. (MongoDB does not support directly setting it to undefined) https://github.com/meteor/meteor/issues/1646#issuecomment-29682964
                  else: { $literal: "An error occurred processing this payment." },
                },
              },
        },
      },
      {
        $project: {
          transfer: 0,
        },
      },
    ];
  }

  async getLastWeekExpensesByOrg(orgID: string) {
    const dateFrom = Time.addMilliseconds(Time.now(), -(1000 * 7 * 24 * 60 * 60));
    const dateTo = Time.now();
    const params = {
      orgID,
      limit: 10000,
      filter: `postedDateTime[range]:${dateFrom},${dateTo}`,
      spanName: "lastWeekByOrg",
    };
    return await this.getExpensesByParams(params);
  }

  async getPendingSettleExpenseIDs(
    param: IStaleAuthorizedParams,
  ): Promise<{ ID: string; orgID: string }[]> {
    const olderThan = moment().add(-param.daysOld, "days").toISOString();
    const pipeline: Document[] = [
      {
        $match: {
          isTransactionSettled: false,
          dateTime: {
            $lt: toDate(olderThan),
          },
          _deleted: null,
          ...(!!param.amount && { amount: { $lte: param.amount } }),
        },
      },
      { $project: { _id: 1 } },
    ];
    const mongo = new MongoExpense(this.ctx);
    const docs = await mongo.aggregate(pipeline, "pendingSettleIds");
    return docs.map((d) => ({
      ID: fromMongoUUID(d._id.ID),
      orgID: fromMongoUUID(d._id.orgID),
    }));
  }

  async getOnlyReimbursementPendingTransfersExpensesForReport(orgID: string) {
    const pipeline: Document[] = [
      {
        $match: {
          "_id.orgID": toMongoUUID(orgID),
          status: "approved",
          isOOP: true,
        },
      },
      {
        $lookup: {
          from: "Organization",
          localField: "_id.orgID",
          foreignField: "_id",
          as: "orgDetails",
          pipeline: [
            {
              $project: {
                name: 1,
                _id: 0,
              },
            },
          ],
        },
      },
      {
        $unwind: "$orgDetails",
      },
      {
        $lookup: {
          from: "DwollaTransfer",
          localField: "_id.ID",
          foreignField: "expenses.ID.ID",
          as: "transferDetails",
        },
      },
      {
        $match: {
          transferDetails: {
            $size: 0,
          },
        },
      },
      {
        $project: {
          _id: 0,
          expenseID: "$_id.ID",
          userID: "$user.userID.ID",
          amount: "$amount",
          submittedDateTime: "$submittedDateTime",
          approvedDateTime: "$approvedDateTime",
          expenseStatus: "$status",
          reimbursementStatus: "$fields.reimbursement.status",
          orgID: "$_id.orgID",
          orgName: "$orgDetails.name",
          transferScheduledPaymentDateTime: {
            $ifNull: ["$fields.reimbursement.scheduledPaymentDateTime", null],
          },
        },
      },
    ];

    const mongo = new MongoExpense(this.ctx);
    const result = await mongo.aggregate(pipeline, "onlyReimbursementPendingTransfersForReport");
    return result;
  }

  private buildCustomFieldsValueIDsMap(
    expense: IExpense,
    listItems: IListItem[] = [],
  ): Record<string, string> {
    const { customFields = {}, customFieldsValueIDs = {} } = expense ?? {};
    const newCustomFieldsValueIDsMap = {};
    for (const property in customFields) {
      const fieldID = property.split("_").at(-1);
      const fullProperty = `customFields.${property}`;

      const listItem = listItems.find(
        (item) =>
          (item.fieldProperty === fullProperty || item.fieldID === fieldID) &&
          item.name.toLowerCase() === customFields[property].toLowerCase(),
      );
      if (listItem) {
        newCustomFieldsValueIDsMap[property] = listItem.ID;
      }
    }
    return {
      ...customFieldsValueIDs,
      ...newCustomFieldsValueIDsMap,
    };
  }

  private addConstraintsToFilter(filter: Filter<Document>): Filter<Document> {
    const constraints = Constraints.getConstraintsData(this.ctx, "Expense");

    if (!constraints?.list?.length) {
      return filter;
    }

    return { ...filter, [constraints.field]: { $in: constraints.list } };
  }

  private hasDirectExpensesAccess(): boolean {
    return AccessChecker.callerHasAccess(this.ctx.user, {
      roles: [RoleCode.FM],
      permissions: [Permissions.expenses.read, Permissions.expenses.edit],
    });
  }
}
