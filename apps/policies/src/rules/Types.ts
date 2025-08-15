import type { IContext } from "@core/common";
import type { IAction, ICondition, IEvaluation, NullableValue } from "@core/rule-builder";

import type { IPolicyRecord } from "../Snapshots";

export enum RuleType {
  defaultApprovalRouting = "expenses.approval.setApprover.default",
  customApprovalRouting = "expenses.approval.setApprover.custom",
  autoApproval = "expenses.approval.autoApprove",
  mappingConfiguration = "expenses.mapping.mappingConfiguration",
  directReimbursable = "expenses.reimbursement.direct",
}

export type IPolicyRuleRecord = {
  effectiveDateTime: string;
  endDateTime: string;
  evaluation: IEvaluation;
  events: any[];
  status: string;
  type: RuleType;
  order?: number;
  uiRepresentation?: any;
  validatedDateTime?: string;
} & IPolicyRecord;

export type IPolicyRule = {
  createdDateTime: string;
  creator: string;
  description: string;
  effectiveDateTime: string;
  endDateTime: string;
  evaluation: IEvaluation;
  events: [];
  status: string;
  type: RuleType;
  uiRepresentation: any;
};

export type IConditions = Record<string, NullableValue<string[]>>;

export type IEvaluatedConditions = Record<string, NullableValue<{ ID: string; name: string }[]>>;
export type ISetValue = Record<string, any>;
export type ValidationErrorType = "duplicated" | "invalid";

export type RuleListItemBase = {
  ID: string;
  sortableValue?: string;
  validationErrors?: ValidationErrorType[];
};

export type IERuleListItemBase = {
  hashes: string[];
  orgID: string;
  ruleID: string;
};

export type IRuleListItem = {
  conditions: ICondition[];
  set: Partial<IAction>;
} & RuleListItemBase;

export type IRuleListItemView = {
  conditions: IConditions;
  set: ISetValue;
} & RuleListItemBase &
  Partial<IERuleListItemBase>;

export type IEvaluatedRuleListItem = {
  ID: string;
  conditions: IEvaluatedConditions;
  set: Record<string, any>;
  sortableValue?: string;
  validationErrors?: ValidationErrorType[];
};

export type IRuleItemsValidationResult = {
  hasInvalidRuleItems: boolean;
};

export type RuleValidator = (
  rule: IPolicyRuleRecord,
  onCreate: boolean,
  ctx: IContext,
) => Promise<IPolicyRuleRecord>;

export type WriteEventToEventStoreOptions = {
  timeStamp?: string;
};

export type CreateOptions = {
  timeStamp?: string;
};

export type IRuleRepository = {
  create({
    rule,
    policyID,
    orgID,
    ctx,
    skipEvent,
    opts,
    bulkOptions,
  }: {
    ctx: IContext;
    orgID: string;
    rule: IPolicyRuleRecord;
    bulkOptions?: {
      ruleIDs?: string[];
      skipPolicyWrite?: boolean | undefined;
    };
    opts?: CreateOptions;
    policyID?: string;
    skipEvent?: boolean;
  }): Promise<IPolicyRuleRecord>;
  delete({
    rule,
    updates,
    ctx,
    hardDelete,
  }: {
    ctx: IContext;
    rule: IPolicyRuleRecord;
    updates: Partial<IPolicyRuleRecord>;
    hardDelete?: boolean;
  }): Promise<boolean>;
  getByID(orgID: string, ruleID: string, ctx: IContext): Promise<IPolicyRuleRecord>;

  getByOrgID(orgID: string, ctx: IContext, showDeleted?: boolean): Promise<IPolicyRuleRecord[]>;
  getByType({
    orgID,
    type,
    ctx,
    showDeleted,
  }: {
    ctx: IContext;
    orgID: string;
    type: RuleType | null;
    showDeleted?: boolean;
  }): Promise<IPolicyRuleRecord[]>;

  getRulesOrderWithinType(ruleType: RuleType, orgID: string, ctx: IContext): Promise<string[]>;
  restore(
    rule: IPolicyRuleRecord,
    updates: Partial<IPolicyRuleRecord>,
    ctx: IContext,
  ): Promise<boolean>;
  setRulesOrder(orgID: string, ruleIDs: string[], ctx: IContext): Promise<void>;
  update({
    orgID,
    rule,
    updates,
    ctx,
    skipEvent,
  }: {
    ctx: IContext;
    orgID: string;
    rule: IPolicyRuleRecord;
    skipEvent: boolean;
    updates: Partial<IPolicyRuleRecord>;
  }): Promise<void>;
};

export type IRuleService = {
  create({
    ctx,
    body,
    policyID,
    orgID,
    skipEvent,
    opts,
  }: {
    body: IPolicyRuleRecord;
    ctx: IContext;
    orgID: string;
    skipEvent: boolean;
    opts?: CreateOptions;
    policyID?: string;
  }): Promise<IPolicyRuleRecord>;
  delete({
    rule,
    ctx,
    hardDelete,
  }: {
    ctx: IContext;
    rule: IPolicyRuleRecord;
    hardDelete?: boolean;
  }): Promise<boolean>;
  getByID(orgID: string, ruleID: string, ctx: IContext): Promise<IPolicyRuleRecord>;

  getByOrgID(orgID: string, ctx: IContext, showDeleted?: boolean): Promise<IPolicyRuleRecord[]>;
  getByType({
    orgID,
    type,
    ctx,
    showDeleted,
  }: {
    ctx: IContext;
    orgID: string;
    type: RuleType;
    showDeleted?: boolean;
  }): Promise<IPolicyRuleRecord[]>;

  getRulesOrderWithinType(ruleType: RuleType, orgID: string, ctx: IContext): Promise<string[]>;
  getUpdates(
    rule: IPolicyRuleRecord,
    requestBody: Partial<IPolicyRuleRecord>,
  ): Partial<IPolicyRuleRecord> | null;
  registerValidator(ruleType: RuleType, validator: RuleValidator): void;
  restore(rule: IPolicyRuleRecord, ctx: IContext): Promise<boolean>;

  setRulesOrder({
    orgID,
    ruleType,
    ruleIDs,
    ctx,
  }: {
    ctx: IContext;
    orgID: string;
    ruleIDs: string[];
    ruleType: RuleType;
  }): Promise<void>;

  update({
    ctx,
    orgID,
    rule,
    updates,
    skipEvent,
  }: {
    ctx: IContext;
    orgID: string;
    rule: IPolicyRuleRecord;
    skipEvent: boolean;
    updates: Partial<IPolicyRuleRecord>;
  }): Promise<void>;
  validateRule: RuleValidator;
};

export type IMappingConfigurationRuleService = {
  evaluateRuleDefaultValue(rule: IPolicyRuleRecord, ctx: IContext): Promise<IPolicyRuleRecord>;
} & IRuleService;

export type IApprovalRuleService = {
  removeUserID(data: any, ctx: IContext): Promise<void>;
  restoreUserID(data: any, ctx: IContext): Promise<void>;
} & IRuleService;

export type IRuleRepositoryProvider = {
  getDynamoDBRepository: () => IRuleRepository;
};

export type SearchParams = {
  listItems: string[];
  property: string;
};
