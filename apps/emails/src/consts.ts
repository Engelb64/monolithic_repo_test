export const apiBaseURI = "/v3.0";

export const serviceAPIs = {
  COMMUNICATION_PREFERENCES: "communicationpreferences",
  EXPENSES: "expenses",
  USERS: "users",
  OAUTH: "oauth",
} as const;

export const services = {
  EXPENSES: "expenses",
} as const;

export const reminderTypes = {
  DELINQUENT: "delinquent",
  PENDING_APPROVAL: "pendingapproval",
  UNSUBMITTED: "unsubmitted",
} as const;

export const emailPriorityEnums = {
  HIGH: "high",
  NORMAL: "normal",
  LOW: "low",
} as const;
