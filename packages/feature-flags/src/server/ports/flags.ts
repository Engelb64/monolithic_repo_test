// See below for guidance on feature flag naming conventions
// https://docs.launchdarkly.com/guides/flags/flag-naming?site=launchDarkly#flag-kind-examples
export type FeatureFlags = {
  "allow-acx-logs": boolean;
  "allow-manually-trigger-erp-sync": boolean;
  "allow-sync-erp-updates-to-expenses": boolean;
  "configure-card-reissuance-timeline": {
    "email-address-verification-ending": BaseTimeLineField;
    "email-cards-renewed": BaseTimeLineField;
    "email-new-expiration-detected": BaseTimeLineField;
    "email-set-shipping-preference-reminder": BaseTimeLineField;
    "email-set-shipping-preference-selection": BaseTimeLineField;
    "email-shipping-confirmation": BaseTimeLineField;
    "event-end-card-reissuance-process": BaseTimeLineField;
    "event-start-card-reissuance-process": BaseTimeLineField;
    "push-approaching-new-expiration-spender": BaseTimeLineField;
    "push-approaching-new-expiration-spender-reminder": BaseTimeLineField;
    "push-card-renewal-notification": BaseTimeLineField;
    "push-did-receive-card": BaseTimeLineField;
    "push-new-expiration-detected": BaseTimeLineField;
    "ui-approaching-new-expiration-admin": BaseTimeLineField;
    "ui-approaching-new-expiration-spender": BaseTimeLineField;
    "ui-card-renewal-notification": BaseTimeLineField;
    "ui-did-receive-card": BaseTimeLineField;
    "ui-new-expiration-detected": BaseTimeLineField;
    "ui-set-shipping-preference-edit": BaseTimeLineField;
    "ui-set-shipping-preference-selection": BaseTimeLineField;
  };
  "configure-netsuite-append-list-item-with-id": boolean;
  "configure-netsuite-prepend-list-item-with-id": boolean;
  "configure-smart-receipts-confidence-target": boolean;
  "configure-smart-receipts-generation": boolean;
  "configure-smart-receipts-view": boolean;
  "configure-travel-automation-tolerances": {
    airfare: {
      /** Number of pennies below which an amount is considered an incidental, not an airfare expense */
      incidentalThresholdAmount: number;
      /** floating point percentage (0-1) offset for matching amount */
      percentageAmount: number;
      /** Number of days plus/minus for departure date */
      startDate: number;
      /** Number of days plus/minus for transaction date */
      transactionDate: number;
      /** Number of days plus/minus for departure date
       * @deprecated unused */
      departureDate?: number;
    };
    hotel: {
      /** Number of days plus/minus */
      endDate: number;
      /** Number of pennies below which an amount is considered an incidental, not a hotel expense */
      incidentalThresholdAmount: number;
      /** Number of days plus/minus */
      startDate: number;
      /** Number of days plus/minus */
      transactionDate: number;
      /** floating point percentage (0-1) offset for matching amount
       * @deprecated unused */
      percentageAmount?: number;
    };
    vehicleRental: {
      /** Number of days plus/minus for vehicle return date */
      endDate: number;
      /** Number of pennies below which an amount is considered an incidental, not a hotel expense */
      incidentalThresholdAmount: number;
      /** Number of days plus/minus for vehicle pick-up date */
      startDate: number;
      /** Number of days plus/minus for transaction date */
      transactionDate: number;
      /** Number of days plus/minus for vehicle return date
       * @deprecated replaced with endDate */
      dropOffDate?: number;
      /** floating point percentage (0-1) offset for matching amount
       * @deprecated unused */
      percentageAmount?: number;
      /** Number of days plus/minus for vehicle pick-up date
       * @deprecated replaced with startDate */
      pickUpDate?: number;
    };
  };
  "kill-switch-decommissioned-org": {
    enabled: boolean;
    message: string;
  };
  "kill-switch-disable-notifications": boolean;
  "kill-switch-user-access-blackout": boolean;
  "kill-switch-user-sanction-lock": boolean;
  "kill-switch-user-sanction-pending-verification": boolean;
  "migration-cognito-to-frontegg": "off" | "shadow" | "live" | "complete";
  "release-admin-lock": boolean;
  "release-advanced-card-controls-and-templates": boolean;
  "release-advanced-card-decline-notifications": boolean;
  "release-bulk-admin-lock-and-one-time-card-enhancements": boolean;
  "release-card-management-enhancements": boolean;
  "release-card-reissuance-backend": boolean;
  "release-card-reissuance-client": boolean;
  "release-custom-fields-drill-down": boolean;
  "release-effective-approver": boolean;
  "release-email-change": boolean;
  "release-entitlements": boolean;
  "release-frontegg-integration": boolean;
  "release-hr-connect": boolean;
  "release-list-item-description": boolean;
  "release-manage-phone-numbers": boolean;
  "release-manage-user-enablement": boolean;
  "release-manage-virtual-cards": boolean;
  "release-mfa": boolean;
  "release-new-locking-mechanism": boolean;
  "release-one-time-card": boolean;
  "release-receipt-viewer-enhancements": boolean;
  "release-require-traveler-on-expense": boolean;
  "release-scheduled-card-closure": boolean;
  "release-scheduled-card-limits": boolean;
  "release-scheduled-card-lock": boolean;
  "release-smart-receipts-toggle": boolean;
  "release-spotnana-bulk-default-approver": boolean;
  "release-spotnana-bulk-default-approver-email": boolean;
  "release-spotnana-default-approver": boolean;
  "release-travel-insights": boolean;
  "release-user-sanction-info-request": boolean;
  "release-user-sanction-lock": boolean;
  "release-user-sanctions-bridger-integration": boolean;
  "release-user-screening-timestamp": boolean;
  "release-user-unlock": boolean;
  "release-virtual-cards": boolean;
};

type BaseTimeLineField = {
  description: string;
  dismiss: ActionField;
  execute: ActionField & { isIndividualVerified?: boolean };
  roles: string[];
  type: "UI" | "email" | "push-notification";
};

type ActionField = {
  daysBeforeExpiration?: number;
  isAddressVerified?: boolean;
  isExpirationDateDetected?: boolean;
  isSelectionMade?: boolean;
};
export type FeatureFlag = keyof FeatureFlags;
