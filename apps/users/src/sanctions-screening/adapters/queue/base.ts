export type SanctionScreeningMessage = {
  eventType: "incremental_info_collected";
  orgID: string;
  timestamp: string;
  userID: string;
};
