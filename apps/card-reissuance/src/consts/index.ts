import { CardProgramReissuanceScenarios } from "@core/cards-sdk";
import { CardReissuanceReminders } from "@core/common";
import { QUEUE_NAME } from "@core/nestjs-shared";

export const CARD_REISSUANCE_COMMUNICATIONS: QUEUE_NAME = "card-reissuance-communications";
export const CARD_REISSUANCE_CREATOR: QUEUE_NAME = "card-reissuance-creator";
export const CARDS_PROCESSOR_QUEUE: QUEUE_NAME = "cards-processor";
export const EMAIL_PROCESSOR_QUEUE: QUEUE_NAME = "emails-processor";
export const NOTIFICATIONS_PROCESSOR_QUEUE: QUEUE_NAME = "notifications-processor";
export * from "./reminders";
export * from "./types";

export const getTimeRange = ({
  from,
  plus,
  minus,
  expected,
}: {
  expected: number;
  from: number;
  minus: number;
  plus: number;
}): string => {
  const actual = from - expected;
  return `${actual - minus} to ${actual + plus} days`;
};

export const emailSupport = "support@getcenter.com";

const {
  setShippingPreference,
  approachingNewExpiration,
  cardWillRenew,
  cardRenewed,
  didReceiveCard,
} = CardProgramReissuanceScenarios;
const {
  EMAIL_SET_SHIPPING_PREFERENCE_SELECTION,
  EMAIL_SET_SHIPPING_PREFERENCE_REMINDER,
  EMAIL_NEW_EXPIRATION_DETECTED_MANAGERS,
  EMAIL_NEW_EXPIRATION_DETECTED_SPENDERS,
  PUSH_NEW_EXPIRATION_DETECTED,
  PUSH_DID_RECEIVE_CARD,
  EMAIL_CARDS_RENEWED,
  PUSH_APPROACHING_NEW_EXPIRATION_SPENDER_REMINDER,
  EMAIL_ADDRESS_VERIFICATION_ALL_VERIFIED,
  EMAIL_ADDRESS_VERIFICATION_SOME_VERIFIED,
  PUSH_CARD_RENEWAL_NOTIFICATION,
} = CardReissuanceReminders;
// used for testing as it's just the ballpark of the schedule for the reminders; the actual schedule will be determined by the config
export const remindersTestSchedule: Record<string, string[]> = {
  [setShippingPreference]: [
    EMAIL_SET_SHIPPING_PREFERENCE_SELECTION,
    EMAIL_SET_SHIPPING_PREFERENCE_REMINDER,
  ],
  [approachingNewExpiration]: [
    PUSH_APPROACHING_NEW_EXPIRATION_SPENDER_REMINDER,
    // Only 1 email will be sent among the following 3
    // [
    //   EMAIL_SHIPPING_CONFIRMATION_CENTRAL,
    //   EMAIL_SHIPPING_CONFIRMATION_INDIVIDUAL_VERIFIED,
    //   EMAIL_SHIPPING_CONFIRMATION_INDIVIDUAL_UNVERIFIED,
    // ],
  ],
  [cardWillRenew]: [
    EMAIL_ADDRESS_VERIFICATION_ALL_VERIFIED,
    EMAIL_ADDRESS_VERIFICATION_SOME_VERIFIED,
    PUSH_CARD_RENEWAL_NOTIFICATION,
  ],
  [cardRenewed]: [
    EMAIL_NEW_EXPIRATION_DETECTED_MANAGERS,
    EMAIL_CARDS_RENEWED,
    EMAIL_NEW_EXPIRATION_DETECTED_SPENDERS,
    PUSH_NEW_EXPIRATION_DETECTED,
  ],
  [didReceiveCard]: [PUSH_DID_RECEIVE_CARD],
};
