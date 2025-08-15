import type { SQS } from "aws-sdk";
import type { z } from "zod";

import type { IContext } from "@core/common";
import { Validators } from "@core/service";

import type { globalPolicyRunConfigSchema } from "./schemas";

export enum RuleType {
  ApprovalRules = "approval",
  MappingRules = "mapping",
  FlagRules = "flags",
}

export enum ScheduledJobType {
  globalPolicyRun = "globalPolicyRun",
}

export type GlobalPolicyRunJobOptions = {
  type: ScheduledJobType;
  alias?: string;
  days?: number;
  orgs?: string[];
  rules?: RuleType[];
  status?: string;
};

export class GlobalPolicyRunJobValidator extends Validators.RequestValidator {
  constructor() {
    super({
      type: "object",
      properties: {
        type: { type: "string", enum: [ScheduledJobType.globalPolicyRun] },
        days: { type: "number" },
        status: { type: "string" },
        rules: {
          type: "array",
          items: {
            type: "string",
            enum: [RuleType.ApprovalRules, RuleType.MappingRules, RuleType.FlagRules],
          },
        },
        orgs: {
          type: "array",
          items: {
            type: "string",
          },
        },
        alias: { type: "string" },
      },
      required: ["type"],
    });
  }
}

export type GlobalPolicyRunConfig = z.infer<typeof globalPolicyRunConfigSchema>;

export type RunExpensePolicyInput = {
  expenseID: string;
  ruleTypes?: RuleType[];
};

export type WorkerOptions = {
  ctx: IContext;
  maxConcurrency: number;
  queue: SQS;
  queueURL: string;
};
