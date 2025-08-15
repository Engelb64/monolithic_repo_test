import type {
  ExpenseStatusType,
  FieldUIType,
  IOrganization,
  IExpense as TrueIExpense,
} from "@core/center-sdk";
import type { IEvaluation } from "@core/rule-builder";

import type { IFormFieldEvaluation } from "./Forms";
import type {
  CanBeUsedOnType,
  FormFieldItemType,
  IFormOrFieldRecord,
  SectionUIType,
  Status,
} from "./Snapshots";

export { FieldUIType } from "@core/center-sdk";

/**
 * Section names need to be unique, and a lot of code checks/updates values based on the name.
 * Enum prevents typos, and gives us a slightly easier update path if these ever need to be renamed.
 */
export enum SectionName {
  // Nested under of Booking
  AIRFARE = "Airfare",
  // Nested under Trip Details
  BOOKING = "Booking",
  CAR_RENTAL = "Car rental",
  LODGING = "Lodging",
  MILEAGE_DETAILS = "Mileage Details",
  OOP_TRANSACTION_DETAILS = "OOP Transaction Details",
  TRANSACTION_DETAILS = "Transaction Details",
  TRIP_DETAILS = "Trip Details",
}

export enum FlagSourceEnum {
  policy = "policy",
}

export enum Service {
  CostCenters = "costCenters",
  ExpenseTypes = "expenseTypes",
  Users = "users",
}

export type FlagGroup = {
  name: string;
  type: string;
};

export type IFlag = {
  ID: string;
  description: string;
  group: FlagGroup;
  source: FlagSourceEnum;
  title: string;
  type: string;
};

export type ApprovalStatusType =
  | "pending"
  | "approved"
  | "conditional"
  | "skipped"
  | "rejected"
  | "unsubmitted";

export type IApproverStatus = {
  dateTime: string;
  status: ApprovalStatusType;
  userID: string;
  userFullName?: string;
};

export type IExpense = {
  ID: string;
  amount: number;
  approvals: any[];
  costCenterID: string;
  currencyCode: string;
  dateTime: string;
  events: TrueIExpense["events"];
  expenseTypeID: string;
  flags: IFlag[];
  hasSplits: boolean;
  isASplit: boolean;
  // is Out of Pocket expense
  isPersonal: boolean;
  isTransactionSettled: boolean;
  merchant: {
    categoryCode: string;
    name: string;
    rawName: string; // untouched full NameAndLocation from issuer-processor
    ID?: string;
    logoUri?: string;
  };
  requiresAttention: boolean;
  splits: IExpense[];
  status: ExpenseStatusType;
  transactionID: string;
  userFullName: string;
  userID: string;
  approvedDateTime?: string;
  approvers?: IApproverStatus[];
  areSplitsInDraft?: boolean;
  attendees?: any[];
  card?: {
    referenceID: string;
    type: string;
    last4?: string;
  };
  costCenterName?: string;
  currentApprover?: {
    costCenter?: {
      ID: string;
      fullName: string;
    };
    user?: {
      ID: string;
      name: string;
    };
  };
  customFields?: Record<string, unknown>;
  expenseTypeName?: string;
  fieldsSection?: Record<string, IEvaluatedFormField>;
  formVersion?: string;
  hasReceipts?: boolean;
  isApproved?: boolean;
  isDraft?: boolean;
  isOOP?: boolean;
  lastEventTimeStamp?: string;
  lockedDateTime?: string;
  notReadyToSubmitReason?: string | null;
  notes?: string;
  ocrData?: any;
  orgID?: string;
  organization?: IOrganization;
  parent?: IExpense;
  // Back pointer from a split to the original expense.
  parentID?: string;
  policyID?: string;
  postedDateTime?: string;
  purpose?: string;
  receiptAffidavit?: {
    receiptAffidavitAvailable?: boolean;
    receiptAffidavitNotes?: string;
  };
  rejectedDateTime?: string;
  relatedTransactions?: any[];
  sentBackDateTime?: string;
  submittedDateTime?: string;
  toggles?: string[];
  userFirstName?: string;
  userLastName?: string;
} & TrueIExpense;

type IUpdatableFieldConfigValue = {
  defaultValue?: any;
  isEditable?: boolean;
};

export type IUpdatableFieldsConfig = Record<string, IUpdatableFieldConfigValue>;

export type IRuleListItem = {
  ID: string;
  conditions: Record<string, string[] | null>;
  set: Record<string, any>;
};

export type EvaluatedCondition = { ID: string; name: string } | string;
export type EvaluatedSet = EvaluatedCondition;

export type IEvaluatedRuleListItem = {
  ID: string;
  conditions: Record<string, EvaluatedCondition[] | null>;
  set: Record<string, EvaluatedSet>;
};

export type IListItemChanges = {
  ID: string;
  name: string;
  category?: string;
  description?: string;
  externalID?: string;
  glCodeID?: string;
  isDeleted?: boolean;
  lastExpenseTimeStamp?: string;
  ruleIDs?: string[];
};

export type IListItemCount = {
  deactivateItemsCount: number;
  totalCount: number;
  activateItemCount?: number;
};

export enum FieldDynamicDefaultValue {
  orgCurrencyCode = "organizations.currencyCode",
}

export enum FieldType {
  custom = "expenses.fields.custom",
  default = "policies.fields.default",
}

export enum FieldValueType {
  array = "array",
  bool = "bool",
  float = "float",
  int = "int",
  string = "string",
}

export enum RuleType {
  autoApproval = "expenses.approval.autoApprove",
  customApprovalRouting = "expenses.approval.setApprover.custom",
  defaultApprovalRouting = "expenses.approval.setApprover.default",
  mappingConfiguration = "expenses.mapping.mappingConfiguration",
}

export enum ValuesDataSource {
  formsResponse = "formsResponse",
  separateAPI = "separateAPI",
}

export type IField = {
  ID: string;
  canBeUsedOn: CanBeUsedOnType[];
  createdDateTime: string;
  creatorID: string;
  description: string;
  isDeleted: boolean;
  isUserDefined: boolean;
  name: string;
  property: string;
  status: Status;
  uiType: FieldUIType;
  characterLimit?: CharacterLimit;
  checkParent?: boolean;
  connectorDimension?: string;
  connectorID?: string;
  connectorTypeCode?: string;
  defaultValue?: any;
  // Values for decorations
  delimiter?: string;
  fieldIDs?: string[];
  formRefreshFields?: string[];
  importStartedDateTime?: string;
  importedDateTime?: string;
  isCenterManaged?: boolean;
  mappingRuleID?: string;
  offset?: string;
  parentOnly?: boolean;
  referenceID?: string;
  rules?: IFormFieldEvaluation[];
  rulesExceedsPayloadSize?: boolean;
  totalValuesSize?: number;
  updatedDateTime?: string;
  useMultiSetMap?: boolean;
  valueType?: FieldValueType;
  values?: IListItem[];
  valuesDataSource?: ValuesDataSource;
  visibilityRuleFields?: string[];
  visibilityRules?: IFieldEvaluation[];
};

type CharacterLimit = {
  end: number;
  start: number;
};

export type IFieldEvaluation = {
  ID: string;
  listItems: string[];
} & IEvaluation;

export type IListItemBase = {
  ID: string;
  name: string;
  description?: string;
  externalID?: string;
  ruleIDs?: string[];
};

export type IListItem = {
  createdDateTime: string;
  fieldID: string;
  isDeleted: boolean;
  archived?: boolean;
  glCodeID?: string;
} & IListItemBase;

export type IFieldRecord = {
  data?: IMessageData;
  decorations?: Partial<IField>;
  definitionParams?: string[];
  // Center managed fields should not appear in usual FM Admin interface
  isCenterManaged?: boolean;
  isInteractive?: boolean;
} & IFormOrFieldRecord &
  IField;

export type IEvaluatedFormField = {
  ID: string;
  isEnabled: boolean;
  isRequired: boolean;
  isUserDefined: boolean;
  isVisible: boolean;
  name: string;
  property: string;
  type: FormFieldItemType;
  uiType: FieldUIType;
  calculatedProperties?: ICalculatedAmountProperty[];
  checkParent?: boolean;
  customFieldValueID?: string;
  data?: IMessageData;
  defaultValue?: any;
  definitionParams?: string[];
  description?: string;
  isFieldValueValid?: boolean;
  isInteractive?: boolean;
  offset?: string;
  orgID?: string;
  referenceID?: string;
  rules?: IEvaluation[];
  totalValuesSize?: number;
  valueType?: string;
  values?: any[];
  valuesDataSource?: ValuesDataSource;
  visibilityRuleFields?: string[];
  visibilityRuleIDs?: string[];
  visibilityRules?: IFieldEvaluation[];
};

export type ICalculatedAmountProperty = {
  property: string;
  rate: number;
  rateCurrencyCode: string;
  value: any;
};

export type IListItemUpdatingResult = {
  appliedChanges: IListItemChanges[];
  notAppliedChanges: { changes: IListItemChanges; reason: string }[];
  updatedListItems?: IListItemChanges[];
};

export type ISection = {
  ID: string;
  canBeUsedOn: CanBeUsedOnType[];
  createdDateTime: string;
  creatorID: string;
  description: string;
  isDeleted: boolean;
  isUserDefined: boolean;
  name: string | SectionName;
  fields?: (IFormField | IFormSection | IFormMessage)[];
  isCenterManaged?: boolean;
  lockedFields?: string[];
  property?: string;
  sectionSelectionConditions?: IEvaluation[];
  uiType?: SectionUIType;
  updatedDateTime?: string;
  updaterID?: string;
};

export type ISectionRecord = {
  placeholderValue?: string;
  rules?: IFormFieldEvaluation[];
} & ISection &
  IFormOrFieldRecord;

export type IActionRecord = {
  canBeUsedOn: any[];
  description: string;
  isDeleted: boolean;
  isUserDefined: boolean;
  name: string;
  status: string;
  ID?: string;
  createdDateTime?: string;
  creatorID?: string;
  definition?: ActionDefinition;
  definitionParams?: string[];
  isCenterManaged?: boolean;
  lockedFields?: string[];
  orgID?: string;
  property?: string;
  rules?: any;
  type?: FormFieldItemType.ACTION;
  uiType?: string;
};

export type ActionDefinition = {
  type: string;
  body?: any;
  bodyParams?: ActionParams[];
  method?: string;
  path?: string;
  pathParams?: ActionParams[];
  service?: string;
};

export type IEvaluatedFormSection = {
  ID: string;
  createdDateTime: string;
  fields: IEvaluatedFieldType[];
  name: string;
  canBeUsedOn?: CanBeUsedOnType[];
  description?: string;
  isCenterManaged?: boolean;
  isDeleted?: boolean;
  isEnabled?: boolean;
  isRequired?: boolean;
  isUserDefined?: boolean;
  isVisible?: boolean;
  lockedFields?: string[];
  orgID?: string;
  referenceID?: string;
  status?: Status;
  type?: FormFieldItemType;
  uiType?: SectionUIType;
};

export type IEvaluatedAction = {
  ID: string;
  createdDateTime: string;
  definitionParams: string[];
  name: string;
  type: FormFieldItemType;
  description?: string;
  isEnabled?: boolean;
  isRequired?: boolean;
  isVisible?: boolean;
  lockedFields?: string[];
  orgID?: string;
  referenceID?: string;
  uiType?: FieldUIType;
};

export type IFormField = {
  ID: string;
  isRequired: boolean;
  isVisible: boolean;
  data?: IMessageData;
  decorations?: Partial<IField>;
  definitionParams?: string[];
  isEnabled?: boolean;
  isInline?: boolean;
  isInteractive?: boolean;
  isRuleManagementAllowedWhenLocked?: boolean;
  referenceID?: string;
  rules?: IFormFieldEvaluation[];
  type?: FormFieldItemType;
} & Partial<IField>;

export type IFormSection = {
  ID: string;
  isInline: boolean;
  isRequired: boolean;
  isVisible: boolean;
  referenceID: string;
  isEnabled?: boolean;
  rules?: IFormFieldEvaluation[];
} & Partial<ISection>;

export type IFormFieldTemplate = {
  rules?: IEvaluation[];
} & Omit<IFormField, "ID" | "rules">;

export type ISectionTemplate = {
  fields: IFormFieldTemplate[];
  ID?: string;
  uiType?: SectionUIType;
} & Omit<ISectionRecord, "ID" | "orgID" | "fields" | "uiType">;

export type IAction = {
  action: IActionRecord;
  formFieldItem?: {
    name: string;
    type: string;
  };
};

type ActionParams = Record<string, string>;

export type IMessage = {
  canBeUsedOn: CanBeUsedOnType[];
  createdDateTime: string;
  creatorID: string;
  data: IMessageData;
  isDeleted: boolean;
  isUserDefined: boolean;
  name: string;
  property: string;
  type: FormFieldItemType;
  valueType: FieldValueType;
  isCenterManaged?: boolean;
};

export type IMessageRecord = {
  rules?: IFormFieldEvaluation[];
} & IMessage &
  IFormOrFieldRecord;

export type IFormMessage = {
  ID: string;
  isEnabled: boolean;
  isInteractive: boolean;
  isRequired: boolean;
  isVisible: boolean;
  referenceID?: string;
  rules?: IFormFieldEvaluation[];
  type?: FormFieldItemType;
} & Partial<IMessage>;

export type IEvaluatedMessage = {
  ID: string;
  data: IMessageData;
  isEnabled: boolean;
  isInteractive: boolean;
  isRequired: boolean;
  isVisible: boolean;
  name: string;
  property: string;
  type?: FormFieldItemType;
  uiType?: string;
};

export type IMessageTemplate = {
  ID?: string;
} & Omit<IMessage, "ID">;

export type IMessageData = {
  title: string;
  subtitle?: string;
};

export type IEvaluatedFieldType =
  | IEvaluatedFormField
  | IEvaluatedFormSection
  | IEvaluatedMessage
  | IFormField
  | IFormSection;

export type SyncStandardFieldsResponse = {
  created: string[];
  failed: string[];
  updated: UpdateFieldsResponse[];
};

export type UpdateFieldsResponse = {
  fieldID: string;
  updates: Partial<IField>;
};

export type SyncStandardActionsResponse = {
  created: string[];
  failed: string[];
  updated: string[];
};

export type SyncStandardMessagesResponse = {
  created: string[];
  failed: string[];
  updated: string[];
};

export type SyncStandardItemsResponse = {
  actions: SyncStandardActionsResponse;
  fields: SyncStandardFieldsResponse;
  messages: SyncStandardMessagesResponse;
};
