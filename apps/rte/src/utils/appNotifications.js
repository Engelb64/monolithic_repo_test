export const pollInterval = 5 * 60 * 1000; // 5 mins

// TODO: Need to add known notification subject codes to match with corresponding avatar icons (avatar gracefully falls back to generic icon if no match found)
export const AppNotificationSubjectCodes = {
  CardStatusChanged: "CARD_STATUS_CHANGED",
  ReplacementCardIssued: "REPLACEMENT_CARD_ISSUED",
};
