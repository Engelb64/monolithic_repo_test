import {
  ConditionOperator,
  type ICondition,
  type IEvaluation,
  type LogicalOperator,
} from "@core/rule-builder";

import type { IRuleListItem } from "./rules";

export enum PolicyType {
  expense = "expense",
  merchant = "merchant",
}

export type IPolicy = {
  ID: string;
  // Note: legacy policies have a null value for "expense" but we should not write null values to new data
  name: string;
  orgID: string;
  ruleIDs: string[];
  type: PolicyType;
  updatedDateTime?: string;
};

export type IListItemsResponse<Type> = {
  items: Type[];
  // Back offset should not exist on first page or when number of items is less then limit
  backOffset?: string;
  // Offset, can be called forward offset too, should not exist on last page or when number of items is less then limit
  offset?: string;
  totalCount?: number;
};

export type IRuleItemsResponse = IListItemsResponse<IRuleListItem>;

export enum SourceOfFields {
  CostCenter = "costcenter",
  ExpenseType = "expensetype",
  GLCode = "generalledgeraccount",
  ListItem = "listitem",
  User = "user",
}

export enum ExpenseEventType {
  Create = "create",
  AddComment = "addComment",
  AddFlag = "addFlag",
  AdjustAmount = "adjustAmount",
  Batch = "batch",
  Approve = "approve",
  Lock = "lock",
  Post = "post",
  Reject = "reject",
  RemoveFlag = "removeFlag",
  SendBack = "sendBack",
  SetApprover = "setApprover",
  Settle = "settle",
  Submit = "submit",
  Update = "update",
  Delete = "delete",
  SendNotificationToApprover = "sendNotificationToApprover",
}

export enum SpecialValues {
  Blank = "[blank]",
  AnyValue = "[any value]",
}

export const AMOUNT_ACTION_OPTIONS = [
  {
    name: "Amount equal to zero",
    ID: ConditionOperator.EQ,
  },
  {
    name: "Amount greater than or equal to zero",
    ID: `${ConditionOperator.EQ},${ConditionOperator.GT}`,
  },
  {
    name: "Amount greater than zero",
    ID: ConditionOperator.GT,
  },
  {
    name: "Amount less than or equal to zero",
    ID: `${ConditionOperator.EQ},${ConditionOperator.LT}`,
  },
  {
    name: "Amount less than zero",
    ID: ConditionOperator.LT,
  },
];

export type ImportErrors = Record<number, string[]>;

export type ListItem = {
  fieldID: string;
  fieldProperty: string;
  values: { name: string }[];
};

export type ListItems = Record<string, ListItem>;

export enum ExpenseEvaluationRuleType {
  ApprovalRules = "approval",
  MappingRules = "mapping",
  FlagRules = "flags",
}

export enum TMCType {
  Center = "center",
  Spotnana = "spotnana",
}

export enum TravelPolicyRuleType {
  airfare = "airfare",
  vehicleRental = "vehicleRental",
  hotel = "hotel",
}

// TODO: interfaces will be updated in https://centerid.atlassian.net/browse/CV3-21225
export type IFlagAction = {
  ID: string;
  description: string;
  group: {
    name: string;
    type: string;
  };
  operator: string;
  text: string;
  title: string;
  type: string;
};

export type ITravelPolicyRule = {
  ID: string;
  actions: {
    flag: IFlagAction;
    operator: string;
  }[];
  conditions: ICondition[];
  description: string;
  if: LogicalOperator;
} & IEvaluation;

export type ITravelPolicyRuleGroup = {
  ID: string;
  name: string;
  orgID: string;
  rules: ITravelPolicyRule[];
  tmcType: TMCType;
  type: TravelPolicyRuleType;
  createdDateTime?: string;
  description?: string;
  updatedDateTime?: string;
};

export enum TravelPolicyType {
  Default = "DEFAULT",
  Group = "GROUP",
}

export type ITravelPolicy = {
  ID: string;
  description: string;
  name: string;
  orgID: string;
  sourceIDs: string[];
  tmcType: TMCType;
  type: TravelPolicyType;
  conditions?: ICondition[];
  createdDateTime?: string;
  updatedDateTime?: string;
};

export type IRule = {
  description: string;
} & IEvaluation;
export type IExpensePolicy = {
  ID: string;
  effectiveDateTime: string;
  form: IExpenseForm;
  isActive: boolean;
  name: string;
  orgID: string;
  rules: IRule[];
};

export type IExpensePolicyMap = {
  ID: string;
  effectiveDateTime: string;
  orgID: string;
  policyID: string;
  policyName: string;
  costCenterID?: string;
  expenseTypeID?: string;
  groupID?: string;
  isPersonal?: boolean;
};

export type ICalculatedProperty = {
  property: string;
  value: any;
  rate?: number;
  rateCurrencyCode?: number;
};

export type IReadyToSubmit = {
  isExpenseReadyToSubmit: boolean;
  ID?: string;
  notReadyToSubmitReasons?: string[];
};

export type IExpenseForm = {
  ID: string;
  fields: IFormField[];
  name: string;
  notReadyToSubmitReason: string;
  areSplitsReadyToSubmit?: IReadyToSubmit[];
  createdDateTime?: string;
};

export type IFormField = {
  description: string;
  property: string;
  required: boolean;
  type: string;
  calculatedProperties?: ICalculatedProperty[];
  defaultValue?: string;
  errors?: any[];
  hidden?: boolean;
  isFieldValueValid?: boolean;
  items?: {
    properties: object;
    type: string;
  };
  limit?: number;
  rate?: string;
  readOnly?: boolean;
  valueType?: string;
  values?: any[];
};
