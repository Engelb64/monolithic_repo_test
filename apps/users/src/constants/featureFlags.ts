export const FEATURE_FLAGS = {
  // User management flags
  AUTO_CLOSE_CARDS_ON_DEACTIVATION: "auto-close-cards-on-deactivation",
  
  // Default approver flags
  RELEASE_EFFECTIVE_APPROVER: "release-effective-approver",
  RELEASE_SPOTNANA_DEFAULT_APPROVER: "release-spotnana-default-approver",
  RELEASE_SPOTNANA_BULK_DEFAULT_APPROVER: "release-spotnana-bulk-default-approver",
  
  // Card management flags
  RELEASE_CARD_REISSUANCE_BACKEND: "release-card-reissuance-backend",
  RELEASE_BULK_ADMIN_LOCK_AND_ONE_TIME_CARD_ENHANCEMENTS: "release-bulk-admin-lock-and-one-time-card-enhancements",
  RELEASE_SCHEDULED_CARD_LIMITS: "release-scheduled-card-limits",
  RELEASE_ADVANCED_MCC_CONTROLS: "release-advanced-mcc-controls",
  
  // User profile flags
  RELEASE_MANAGE_PHONE_NUMBERS: "release-manage-phone-numbers",
  RELEASE_EMAIL_CHANGE: "release-email-change",
} as const;

export type FeatureFlag = typeof FEATURE_FLAGS[keyof typeof FEATURE_FLAGS];
