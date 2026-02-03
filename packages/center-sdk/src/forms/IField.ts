import type { IEvaluation } from "@core/rule-builder";

/**
 * Expenses currently/primarily store only the value of a selection in customFields,
 * but other types (e.g. Trips) are able to store more detailed information about a
 * user's value selection.
 */
export type IFieldValue = {
  // IField.ID
  fieldID: string;
  // IListItem.ID, if appropriate
  listItemID?: string;
  value?: string | number | boolean;
};

export enum FieldUIType {
  list = "input-dropdown-list",
  listSearch = "input-dropdown-list-search",
  toggle = "input-toggle",
  textField = "input-text-field",
  numericField = "input-numeric-field",
  currencyField = "input-currency-field",
  dateField = "input-date-field",
  object = "input-object",
  dateRange = "date-range",
  route = "input-route-field",
  concatenated = "concatenated-field",
  button = "button",
  splits = "splits-field",
}

export enum FieldValueType {
  string = "string",
  int = "int",
  float = "float",
  bool = "bool",
  array = "array",
}

export enum DistanceModeType {
  Calculated = "Calculate by route",
  Manually = "Enter manually",
}

export enum CanBeUsedOnType {
  Export = "export",
  ExpenseDetails = "expenseDetails",
  RuleCondition = "ruleCondition",
  ApprovalRule = "approvalRule",
  VisibilityRule = "visibilityRule",
  SearchCriteria = "searchCriteria",
  Insights = "insights",
  MappingConfiguration = "mappingConfiguration",
}

export enum ValuesDataSource {
  formsResponse = "formsResponse",
  separateAPI = "separateAPI",
}
export type StandardField = {
  limit?: number;
  values?: any[];
} & Partial<Omit<IFieldRecord, "values">>;

type ActionParams = Record<string, string>;

export type ActionDefinition = {
  type: string;
  body?: any;
  bodyParams?: ActionParams[];
  method?: string;
  path?: string;
  pathParams?: ActionParams[];
  service?: string;
};

export type IAction = {
  canBeUsedOn: CanBeUsedOnType[];
  description: string;
  isDeleted: boolean;
  isUserDefined: boolean;
  name: string;
  status: Status;
  ID?: string;
  createdDateTime?: string;
  creatorID?: string;
  definition?: ActionDefinition;
  definitionParams?: string[];
  isCenterManaged?: boolean;
  orgID?: string;
  property?: string;
  rules?: any;
  type?: FormFieldItemType.ACTION;
  uiType?: FieldUIType.button;
};

export type StandardAction = {
  action: IAction;
  formFieldItem?: {
    name: string;
    type: string;
  };
} & Partial<IFieldRecord>;

export type IFieldRecord = {
  checkParent?: boolean;
  decorations?: Partial<IField>;
  definitionParams?: string[];
  // Center managed fields should not appear in usual FM Admin interface
  isCenterManaged?: boolean;
  isInteractive?: boolean;
  rules?: IFormFieldEvaluation[];
  valuesDataSource?: ValuesDataSource;
} & IFormOrFieldRecord &
  IField;
export type IFormFieldEvaluation = {
  ID: string;
} & IEvaluation;

export enum Status {
  Active = "active",
  Draft = "draft",
}

export enum FormFieldItemType {
  FIELD = "Field",
  FORM = "Form",
  SECTION = "Section",
  EXPORT_FORM = "ExportForm",
  ACTION = "Action",
  MESSAGE = "Message",
}
export type IFormOrFieldRecord = {
  ID: string;
  canBeUsedOn: CanBeUsedOnType[];
  createdDateTime: string;
  creatorID: string;
  isDeleted: boolean;
  isUserDefined: boolean;
  name: string;
  orgID: string;
  status: Status;
  type: FormFieldItemType;
  isCenterManaged?: boolean;
};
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
  uiType: FieldUIType;
  defaultValue?: any;
  externalID?: string;
  mappingRuleID?: string;
  offset?: string;
  totalValuesSize?: number;
  useMultiSetMap?: boolean;
  valueType?: FieldValueType;
  values?: IListItem[];
  visibilityRuleFields?: string[];
  visibilityRules?: IFieldEvaluation[];
};

export type IFieldEvaluation = {
  ID: string;
  listItems: string[];
} & IEvaluation;

export type IListItemInput = {
  ID: string;
  isDeleted: boolean;
  name: string;
  externalID?: string;
  glCodeID?: string;
  lastExpenseTimeStamp?: string;
};

export type IListItem = {
  ID: string;
  createdDateTime: string;
  isDeleted: boolean;
  name: string;
  externalID?: string;
  fieldID?: string;
  fieldProperty?: string;
  ruleIDs?: string[];
  updatedDateTime?: string;
};

export type IListItemsFilter = {
  contains?: string;
  limit?: number | string;
  offset?: string;
  property?: string;
  ruleIDs?: string[];
  showCenterManagedFields?: boolean;
  showDeleted?: boolean;
  showHidden?: boolean;
};

export type ISearchListItemParams = {
  fieldID?: string;
  listItems?: string[];
  property?: string;
  ruleIDs?: string[];
};
