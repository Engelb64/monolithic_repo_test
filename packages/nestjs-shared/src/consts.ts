export const VALIDATION_PIPE_OPTIONS = { transform: true, whitelist: true };
export const AUTHORIZER_AUTH_KEY = "Authorizer";
export const DYNAMO_DB_DOCUMENT_CLIENT = "DYNAMO_DB_DOCUMENT_CLIENT";
export type QUEUE_NAME =
  | "receipts-automation-generator"
  | "receipts-automation-data-processor"
  | "card-reissuance-communications"
  | "card-reissuance-creator"
  | "cards-processor"
  | "emails-processor"
  | "notifications-processor";
