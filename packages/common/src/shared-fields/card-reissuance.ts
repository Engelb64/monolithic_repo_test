import { AlertsSubjectCode } from "../interfaces/PushNotifications";

export const CardReissuanceReminders = {
  EMAIL_SET_SHIPPING_PREFERENCE_SELECTION: "email-set-shipping-preference-selection",
  EMAIL_SET_SHIPPING_PREFERENCE_REMINDER: "email-set-shipping-preference-reminder",
  PUSH_APPROACHING_NEW_EXPIRATION_SPENDER: "push-approaching-new-expiration-spender",
  EMAIL_SHIPPING_CONFIRMATION_CENTRAL: "email-shipping-confirmation-central",
  EMAIL_SHIPPING_CONFIRMATION_INDIVIDUAL_VERIFIED:
    "email-shipping-confirmation-individual-verified",
  EMAIL_SHIPPING_CONFIRMATION_INDIVIDUAL_UNVERIFIED:
    "email-shipping-confirmation-individual-unverified",
  PUSH_APPROACHING_NEW_EXPIRATION_SPENDER_REMINDER:
    "push-approaching-new-expiration-spender-reminder",
  EMAIL_ADDRESS_VERIFICATION_ALL_VERIFIED: "email-address-verification-all-verified",
  EMAIL_ADDRESS_VERIFICATION_SOME_VERIFIED: "email-address-verification-some-verified",
  PUSH_CARD_RENEWAL_NOTIFICATION: "push-card-renewal-notification",
  EMAIL_NEW_EXPIRATION_DETECTED_MANAGERS: "email-managers-new-expiration-detected",
  EMAIL_NEW_EXPIRATION_DETECTED_SPENDERS: "email-spenders-new-expiration-detected", // TODO: implement https://linear.app/centerid/issue/COR-3135
  PUSH_NEW_EXPIRATION_DETECTED: "push-new-expiration-detected", // TODO: implement https://linear.app/centerid/issue/COR-3135
  EMAIL_CARDS_RENEWED: "email-cards-renewed",
  PUSH_DID_RECEIVE_CARD: "push-did-receive-card",
  EVENT_START_CARD_REISSUANCE_PROCESS: "event-start-card-reissuance-process",
  EVENT_END_CARD_REISSUANCE_PROCESS: "event-end-card-reissuance-process",
} as const;

export const CARD_REISSUANCE_REMINDERS_LIST = Object.values(CardReissuanceReminders);
export const CARD_REISSUANCE_SUBJECTCODE_LIST = [
  AlertsSubjectCode.PushApproachingNewExpirationSpender,
  AlertsSubjectCode.PushCardRenewalNotification,
  AlertsSubjectCode.PushDidReceiveCard,
];

export type CardReissuanceEmailFields =
  | "accountCode"
  | "dateForSettingShippingPreference"
  | "dateForClosingCardsToPreventRenewal"
  | "timeFrameForReceivingVirtualCards"
  | "timeFrameForReceivingVirtualCardsFromReminder"
  | "dateForVerifyingShippingAddresses"
  | "dateExpiration"
  | "orgName"
  | "shippingAddressOrganization"
  | "emailSupport"
  | "timeFrameForReceivingPhysicalCards"
  | "userFirstName";

export const RequiredCardReissuanceFieldsByEmail: Record<string, CardReissuanceEmailFields[]> = {
  [CardReissuanceReminders.EMAIL_SET_SHIPPING_PREFERENCE_SELECTION]: [
    "userFirstName",
    "dateExpiration",
    "dateForSettingShippingPreference",
    "timeFrameForReceivingVirtualCards",
    "orgName",
  ],
  [CardReissuanceReminders.EMAIL_SET_SHIPPING_PREFERENCE_REMINDER]: [
    "userFirstName",
    "dateExpiration",
    "dateForSettingShippingPreference",
    "timeFrameForReceivingVirtualCardsFromReminder",
  ],
  [CardReissuanceReminders.EMAIL_SHIPPING_CONFIRMATION_INDIVIDUAL_VERIFIED]: [
    "userFirstName",
    "dateForClosingCardsToPreventRenewal",
    "dateForVerifyingShippingAddresses",
    "emailSupport",
  ],
  [CardReissuanceReminders.EMAIL_SHIPPING_CONFIRMATION_INDIVIDUAL_UNVERIFIED]: [
    "userFirstName",
    "dateForClosingCardsToPreventRenewal",
    "dateForVerifyingShippingAddresses",
    "emailSupport",
  ],
  [CardReissuanceReminders.EMAIL_SHIPPING_CONFIRMATION_CENTRAL]: [
    "userFirstName",
    "dateForClosingCardsToPreventRenewal",
    "shippingAddressOrganization",
    "emailSupport",
  ],
  [CardReissuanceReminders.EMAIL_ADDRESS_VERIFICATION_ALL_VERIFIED]: [
    "userFirstName",
    "emailSupport",
  ],
  [CardReissuanceReminders.EMAIL_ADDRESS_VERIFICATION_SOME_VERIFIED]: [
    "userFirstName",
    "emailSupport",
    "dateForVerifyingShippingAddresses",
  ],
  [CardReissuanceReminders.EMAIL_NEW_EXPIRATION_DETECTED_MANAGERS]: [
    "userFirstName",
    "emailSupport",
    "orgName",
  ],
  // not triggered by communication service
  [CardReissuanceReminders.EMAIL_NEW_EXPIRATION_DETECTED_SPENDERS]: [
    "userFirstName",
    "emailSupport",
  ],
  [CardReissuanceReminders.EMAIL_CARDS_RENEWED]: ["userFirstName", "emailSupport"],
};
