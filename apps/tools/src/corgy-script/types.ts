import type { IOrganization } from "@core/center-sdk";

export type IMappings = {
  cards: Record<string, { last4: string; token: string }>;
  costCenters: Record<string, string>;
  expenseTypes: Record<string, string>;
  fields: Record<string, string>;
  flags: Record<string, string>;
  glAccounts: Record<string, string>;
  users: Record<string, { ID: string; firstName: string; lastName: string; roles: string[] }>;
};

export type IOrgData = {
  env: string;
  org?: IOrganization;
  orgID?: string;
  slot?: string;
};

export type IOptions = {
  dest: IOrgData;
  src: IOrgData;
  copyExpenses?: boolean;
  expensesLimit?: number;
};

export type IFlag = {
  ID: string;
  description: string;
  group: {
    name: string;
    type: "policyViolation" | "overdue";
  };
  title: string;
  type:
    | "amountExceedsPolicy"
    | "exceedsAttendeeLimit"
    | "delinquentApproval"
    | "delinquentSubmission";
  oldID?: string;
};

export type IPolicy = {
  [key: string]: any;
  ID: string;
  name: string;
  oldID?: string;
};

export type { IOrganization } from "@core/center-sdk";
