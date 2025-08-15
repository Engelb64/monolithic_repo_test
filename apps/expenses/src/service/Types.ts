import type { TFilter } from "@core/api/src/cid-api-sort-filter";
import type {
  ExpenseStatusType,
  IBatchEvent,
  IDwollaFields,
  IExpense,
  TravelInsightsViewName,
} from "@core/center-sdk";
import type { IContext, RoleCode } from "@core/common";
import type { MongoUUID } from "@core/mongo";

export const EXPENSES_TABLE = "Expenses";

export type ITransactionNotification = {
  CorrelationID: string;
  Environment: string;
  TransactionID: string;
  OriginalCorrelationID?: string;
  ParentTransactionID?: string;
};

export type IElasticConfig = {
  elasticClusterUri: string;
  excludeFields: string[];
  indexName: string;
  rejectUnauthorized: boolean;
};

export type IMatchingExpenses = {
  correlationIDMatches: IExpense[];
  isUniqueFingerprint: boolean;
  isUniqueTxID: boolean;
  transactionIDMatch: IExpense;
};

export enum SpendKPIViewType {
  Unsubmitted = "unsubmitted-expenses",
  InReview = "in-review-expenses",
  AuditCleared = "audit-cleared",
  Flagged = "flagged-expenses",
  Delinquent = "delinquent-expenses",
  Reviewed = "reviewed-expenses",
}

export type IExtendedExpense = {
  _sequence?: number;
} & IExpense;

export type PivotTypeFilter = {
  itemID: string;
  pivotType: string;
};

export type IAction = {
  ID: string;
  execute: (
    ctx: IContext,
    {
      orgID,
      entity,
      action,
      changes,
    }: {
      action: unknown;
      changes: IBatchEvent;
      entity: IExpense;
      orgID: string;
    },
  ) => Promise<void> | void;
  getText: (action: any) => string;
  text: string;
};

export type IUserWithExpenses = {
  expenses: IReimbursementExpense[];

  orgID: string;

  userID: string;
};

export type IReimbursementExpense = {
  ID: string;

  amount: number;

  currencyCode: string;
};

export type ExpenseTypeRequestParams = {
  includeGLCodes: boolean;
  showDeleted: boolean;
  showHidden: boolean;
  sortByName: boolean;
  visibilityRuleIDs?: string;
};

export enum NextExpensesRequestPage {
  ExpenseHub = "expensehub",
  MyApprovals = "myapprovals",
  MyExpenses = "myexpenses",
}

export type NextExpenseIDsRequestParams = {
  expenseID: string;
  limit: number;
  pageName: NextExpensesRequestPage;
  searchParams: {
    [param: string]: any;
    approvalStatus?: string;
    costCenterID?: string;
    delegateOf?: string;
    filter?: string;
    personal?: boolean;
    prioritizeRole?: string;
    sort?: string;
    status?: string;
    statusOOP?: string;
    suppressEvents?: string;
    transactionID?: string;
    useElastic?: string;
    userID?: string;
    viewName?: string;
  };
};

export enum SortOrderType {
  ASC = "asc",
  DESC = "desc",
}

export enum SortOrderMongo {
  ASC = 1,
  DESC = -1,
}

export enum RuleType {
  ApprovalRules = "approval",
  FlagRules = "flags",
  MappingRules = "mapping",
}

type ISpendKPIItem = { amount: number; expenseCount: number };
export type ISpendByPivotTypeItem = ISpendKPIItem & {
  ID: string;
  avatarURI: string | null;
  label?: string;
};

export type ISpendKPIFacet = {
  notSplits: [ISpendKPIItem];
  splits: [ISpendKPIItem];
};

export type ISpendByPivotTypeFacet = {
  AllCount: [ISpendKPIItem];
  notSplits: [ISpendByPivotTypeItem];
  splits: [ISpendByPivotTypeItem];
};

export type ResultSpenderKPI = {
  statusCode: number;
  responseBody?: {
    ID: string;
    amount: number;
    currencyCode: "USD";
    expenseCount: number;
    transactionCount: number;
  };
};

export type PropsSpenderKPI = {
  viewID: SpendKPIViewType;
  approvalStatus?: string;
  filter?: string;
  includeTransferStatus?: boolean;
  isEA?: boolean;
  prioritizeRole?: string;
  statusOOPFilters?: TFilter[];
  uniqueStatuses?: string[];
};

export enum ViewName {
  FMAll = "fm-all",
  FMArchived = "fm-archived",
  FMInReview = "fm-inreview",
  FMReviewed = "fm-reviewed",
  FMUnsubmitted = "fm-unsubmitted",
  InsightsAll = "insights-all",
  InsightsArchived = "insights-archived",
  InsightsInReview = "insights-inreview",
  InsightsReviewed = "insights-reviewed",
  InsightsUnsubmitted = "insights-unsubmitted",
  // Following are not used ATM but will be used eventually
  // EADone = "ea-done",
  // EATodo = "ea-todo",
  // SPDone = "sp-done",
  // SPTodo = "sp-todo",
}

export enum SearchExpensesViewName {
  InsightsReport = "insights-report",
  Reminders = "reminders",
  Report = "report",
}

export type PaginationParams = {
  limit: number;
  offset?: string;
};

type BaseParams = PaginationParams & {
  orgID: string;
  filter?: string;
  includeTransferStatus?: boolean;
  orgDwollaCustomerInfo?: IDwollaFields;
  returnOnlyIDs?: boolean;
  sort?: string;
  status?: string;
};

export type ExpenseHubParams = {
  view: ViewName;
} & BaseParams;

export type GetExpensesPrivateParams = {
  isOOP?: boolean;
  statusOOP?: string;
  view?: SearchExpensesViewName | TravelInsightsViewName;
} & BaseParams;

export type GetExpensesParams = {
  approvalStatus?: string;
  costCenterID?: string;
  personal?: boolean;
  prioritizeRole?: RoleCode;
  spanName?: string;
  statusOOP?: string;
  userID?: string;
  withoutCheckRoles?: boolean;
} & BaseParams;

export type GetMyExpensesRequestOptions = {
  expensesFor: string[];
  isPersonal: boolean;
  userID: string;
} & BaseParams;

export type IStatusCodeResponse = {
  code: ExpenseStatusType;
  count: number;
};

export type SearchExpensesRequestOptions = {
  dateRange: string;
  expenseIDsOnly: boolean;
  filter: string;
  limit: number;
  orgID: string;
  status: string;
  transactionID: string;
};

export type IPurposesResponse = {
  recent: string[];
  suggested: string[];
};

export enum PurposesResultTypes {
  Recent = "recent",
  Suggested = "suggested",
}

export type RecommendationExpenseType = {
  ID: string;
  name: string;
  count?: number;
  lastUsed?: string | Date;
};

export type RecommendationOutput = {
  expenseTypes: RecommendationExpenseType[] | null;
  orgID?: string;
  reason?: string;
};

export enum ExpenseMatchType {
  User = 1,
  Merchant = 2,
  MerchantAndUser = 3,
  Mcc = 4,
  MccAndUser = 5,
}

export type RecommendationMatch = {
  _id: { ID: MongoUUID; matchType: ExpenseMatchType };
  ID: string;
  dateTime: Date;
  expenseCount: number;
  match: string;
  matchType: ExpenseMatchType;
  scope: string;
};

export type IExpenseDetails = {
  ID: string;
  dateTime: string;
  expenseTypeID: string;
  expenseTypeName: string;
  matchType: ExpenseMatchType;
  merchant: {
    categoryCode: string;
    name: string;
    ID?: string;
    logoUri?: string;
    rawName?: string;
  };
  orgID: string;
  userID: string;
  splits?: any[];
};

export type IStaleAuthorizedParams = {
  daysOld: number;
  amount?: number;
  featureFlag?: string;
};

export type IReceiptEvent = {
  bookingID: string;
  expenseID: string;
  key: string;
};

export type IUpdateUserNameParams = {
  firstName: string;
  fullName: string;
  lastName: string;
  orgID: string;
  userID: string;
};

export type MergeExpenseTypeRecommenderDataOptions = {
  days?: number;
  orgs?: string[];
};
