import { CardStatus } from "@core/cards-sdk";
import { wait } from "@core/common";

export const retryOperation = async (
  operation: () => Promise<any>, // The operation to retry
  onRetry: (ex: any) => boolean, // Callback, called on retry. Return false to abort retry, true to retry
  msDelay: number, // milliseconds delay before retry
  retries: number, // max number of retries. Total attempts is retries + 1
  // eslint-disable-next-line max-params
) => {
  try {
    return await operation();
  } catch (error) {
    if (retries > 0 && onRetry(error)) {
      await wait(msDelay);
      return await retryOperation(operation, onRetry, msDelay, retries - 1);
    }
    return Promise.reject(error);
  }
};

export function getCardStatus(
  cardStatus: string, // Comdata card status
  {
    cardBlockReasonCode,
    productAvailableFlag,
  }: {
    /**
     * Comdata profileLimits.productAvailableFlag.
     * Required in order to support `release-new-locking-mechanism` feature flag
     */
    productAvailableFlag: string | undefined;
    /** Comdata card block reason code */
    cardBlockReasonCode?: string;
  },
): CardStatus {
  const cardBlockReasonCodeNumber = cardBlockReasonCode
    ? Number.parseInt(cardBlockReasonCode)
    : null;

  switch (cardStatus) {
    case "A": // Active
      if (productAvailableFlag === "N") {
        return CardStatus.Inactive;
      }
      return CardStatus.Open;
    case "C": // Clear
      return CardStatus.Open;
    case "L": // Lost
      return CardStatus.Lost;
    case "S": // Stolen
      return CardStatus.Stolen;
    case "B": // Blocked
      switch (cardBlockReasonCodeNumber) {
        //case 1: // Comdata Automated Block - Unknown Reason
        //case 2: // Comdata Internal - Payee Opt Out
        //case 3: // Comdata Automated Block - Net Credit Remaining Rule
        //case 4: // Comdata Automated Block - Force Post - Under Card Rule
        //case 5: // Payment Limit Cap
        //case 6: // Overpayment
        //case 7: // Partial Payment
        //case 8: // Online Only
        case 9: // Security
        case 10: // Advisory Details Not Matching
          return CardStatus.FraudBlocked;
        //case 11: // Threshold
        //case 56: // VP Prefund Block
        //case 57: // VP Auto Block
        //case 100: // CR - Payee Opt Out
        //case 101: // CR - Incorrect Payee
        //case 102: // CR - Void Card
        //case 103: // CR - Duplicate Payment
        //case 104: // CR - Payment Reissued
        //case 200: // Vehicle Out of Service
        //case 201: // New Vehicle
        //case 203: // Vehicle Sold
        //case 204: // Vehicle Transferred
        //case 205: // Temporary Vehicle
        //case 300: // Card Damaged
        case 400: // New Cardholder
          return CardStatus.IssuedInactive;
        //case 401: // Cardholder Transfer
        //case 402: // Cardholder Leave
        //case 403: // Cardholder Vacation
        case 404: // Cardholder Termed
        case 405: // Cardholder Out of Service
        case 9000: // Expired Card Block
          return CardStatus.Closed;
        default:
          return CardStatus.Inactive;
      }
    case "X": // Closed
      return CardStatus.Closed;
    case "F": // Fraud
      return CardStatus.FraudBlocked;
    default:
      throw new Error(`unknown card statue ${cardStatus}`);
  }
}
