import type { IEvaluation } from "@core/rule-builder";

import type { RuleType } from "./RuleType";

export type IPolicyRuleRecord = {
  effectiveDateTime: string;
  endDateTime: string;
  evaluation: IEvaluation;
  events: any[];
  status: string;
  type: RuleType;
  uiRepresentation?: any;
} & IPolicyRecord;

export type IPolicyRecord = {
  ID: string;
  createdDateTime: string;
  creator: string;
  description: string;
  isDeleted: boolean;
  orgID: string;
};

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
