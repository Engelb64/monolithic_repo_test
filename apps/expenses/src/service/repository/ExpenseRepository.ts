import type {
  IAttendee,
  IExpense,
  ITripsRelatedExpenses,
  TEventData,
  TUserWithReimbursementExpenses,
} from "@core/center-sdk";
import type { IContext } from "@core/common";
import type { EventStoreBase, IDBEventItem } from "@core/dynamodb";
import type { IESPagedResponse } from "@core/elastic";
import type { ApiResponse } from "@core/service";

import { Expenses } from "../Expenses";
import { Snapshots } from "../Snapshots";
import type {
  ExpenseHubParams,
  GetExpensesParams,
  GetExpensesPrivateParams,
  GetMyExpensesRequestOptions,
  IExtendedExpense,
  IPurposesResponse,
  IStaleAuthorizedParams,
  IStatusCodeResponse,
  IUpdateUserNameParams,
  MergeExpenseTypeRecommenderDataOptions,
  PropsSpenderKPI,
  RecommendationOutput,
  ResultSpenderKPI,
  SearchExpensesRequestOptions,
} from "../Types";

export abstract class ExpenseRepository {
  abstract get(expenseID: string): Promise<IExtendedExpense | null>;

  abstract update(expense: IExpense): Promise<void>;

  abstract updateUserName(params: IUpdateUserNameParams): Promise<void>;

  abstract delete(params: { expenseID: string; note: string }): Promise<void>;

  abstract deleteAllExpensesIn(params: { note: string; orgID: string }): Promise<void>;
  abstract deleteExpensesIn(params: {
    expenseIDs: string[];
    note: string;
    orgID: string;
  }): Promise<void>;

  abstract getByCorrelationID(orgID: string, correlationID: string): Promise<IExpense[]>;

  abstract handleEvents({
    events,
    snapshots,
    oldExpenses,
    skipRetry,
    changeStreamTime,
  }: {
    events: IDBEventItem[];
    snapshots: Partial<IExpense>[];
    changeStreamTime?: number;
    oldExpenses?: IExpense[];
    skipRetry?: boolean;
  }): Promise<IExpense[]>;

  abstract getExpensesForExternalServices(queryParams: GetExpensesPrivateParams);

  abstract getSpendByPivotType(filter: string, pivotType: string, orgID: string);

  abstract getSummaryByPivotTypeItem({
    filter,
    pivotType,
    itemID,
    orgID,
  }: {
    filter: string;
    itemID: string;
    orgID: string;
    pivotType: string;
  });

  abstract getExpenseHubExpenses(data: ExpenseHubParams): Promise<IExpense[]>;

  abstract getSpenderKPI(props: PropsSpenderKPI): Promise<ResultSpenderKPI | void>;

  abstract updateCustomFieldValue(
    listItem: { ID: string; name: string },
    orgID: string,
  ): Promise<void>;

  abstract getMyExpenses(params: GetMyExpensesRequestOptions): Promise<IExpense[]> | void;

  abstract getRawLastResponseExpenses(): IESPagedResponse<IExpense>;

  abstract getAttendees(orgID: string, userID: string): Promise<IAttendee[]>;

  abstract getStatusCodes(orgID: string): Promise<IStatusCodeResponse[]>;

  abstract getMyStatusCodes(orgID: string, userID: string): Promise<IStatusCodeResponse[]>;

  abstract searchExpenses(
    params: SearchExpensesRequestOptions,
  ): Promise<IExpense[] | { ID: string }[] | void>;

  abstract getExpenseOffsetByID(
    expenseID: string,
    orgID: string,
    sort: string,
  ): Promise<string | void>;

  abstract getExpenseTypeRecommender(
    mcc: string | undefined,
    merchantName: string | undefined,
  ): Promise<RecommendationOutput>;

  abstract mergeExpenseTypeRecommenderData(
    options: MergeExpenseTypeRecommenderDataOptions,
  ): Promise<void>;

  abstract getExpensesByParams(params: GetExpensesParams): Promise<IExpense[]>;

  abstract getPurposes(orgID: string, userID: string): Promise<IPurposesResponse>;

  abstract getExpensesByTripsIds(
    orgID: string,
    tripsIds: string[],
  ): Promise<ITripsRelatedExpenses | ApiResponse<string>>;

  abstract getLastWeekExpensesByOrg(orgID: string): Promise<IExpense[]>;

  abstract getPendingSettleExpenseIDs(
    param: IStaleAuthorizedParams,
  ): Promise<{ ID: string; orgID: string }[]>;

  async writeEventAndSnapshot({
    orgID,
    eventType,
    data,
    snapshot,
    oldExpense,
    skipRetry,
    deleteNote,
    changeStreamTime,
  }: {
    data: TEventData;
    eventType: string;
    orgID: string;
    changeStreamTime?: number;
    deleteNote?: string;
    oldExpense?: IExpense;
    skipRetry?: boolean;
    snapshot?: IExpense;
  }): Promise<IExpense | null> {
    const eventStore = this.ctx.params?.eventStoreClient as EventStoreBase<IExpense>;
    const event = eventStore.createEvent(eventType, orgID, data, undefined, deleteNote);
    const snapshots = await this.writeEventsAndSnapshots({
      events: [event],
      snapshots: snapshot ? [snapshot] : null,
      oldExpenses: oldExpense ? [oldExpense] : undefined,
      skipRetry,
      changeStreamTime,
    });
    return snapshots[0] ?? null;
  }

  async writeEventsAndSnapshots({
    events,
    snapshots,
    oldExpenses,
    skipRetry,
    changeStreamTime,
  }: {
    events: IDBEventItem<TEventData>[];
    changeStreamTime?: number;
    oldExpenses?: IExpense[];
    skipRetry?: boolean;
    snapshots?: Partial<IExpense>[] | null;
  }): Promise<IExpense[]> {
    const eventStore = this.ctx.params?.eventStoreClient as EventStoreBase<IExpense>;
    const eventStoreEvents: IDBEventItem[] = [];
    const orgIDs = new Set<string>();

    for (const e of events) {
      const event = eventStore.migrateEvent(e);
      event.skip = true;
      eventStoreEvents.push(event);
      const orgID = (e.data as Partial<IExpense>)?.orgID || e.key;
      orgIDs.add(orgID);
    }

    if (snapshots) {
      snapshots.forEach((s) => {
        Snapshots.trimExpenseAuditLog(s, this.ctx);
      });
    }
    // we fill cache before injectNames. It helps to reduce time between write snapshots in DynamoDB and Elastic
    await Expenses.fillCache(orgIDs, this.ctx);
    return this.handleEvents({
      events: eventStoreEvents,
      snapshots: snapshots!,
      oldExpenses,
      skipRetry,
      changeStreamTime,
    });
  }

  getReimbursementExpensesByOrgID(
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
    ctx.logger.verbose("Getting reimbursement expenses not from mongo", {
      orgID,
      status,
      userID,
      targetDateTime,
    });
    throw new Error("Getting reimbursement expenses is available only for mongo data");
  }

  setCtx(ctx: IContext) {
    this.ctx = ctx;
  }

  constructor(protected ctx: IContext) {}
}
