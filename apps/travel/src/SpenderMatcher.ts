import {
  CardCompanyEnum,
  CreditCardAccessAccessTypeEnum,
  type TNormalizedBookerInfo,
  type TNormalizedPaymentInfos,
  type TNormalizedTravelerInfo,
} from "@core/tmcs";

import {
  compareManyStrings,
  flattenBookerNames,
  flattenCardNames,
  flattenTravelerNames,
  normalizeNameString,
} from "./TravelerMatcher";
import type { TNormalizedCard } from "./Types";

type TCardScore = {
  card: TNormalizedCard;
  isBooker: boolean;
  namesCompared: string[][];
  score: number;
  scoreType: "payment" | "booker" | "traveler";
};

type PaymentMatches = {
  /** the matched card */
  card: TNormalizedCard;
  /** booker owns the card */
  isBooker: boolean;
  /** card matched for a centralised-card paymentInfo record */
  isCentralPayment: boolean;
  /** name match score */
  score: number;
  /** debug */
  cardScores?: TCardScore[];
};

type TSpenderCardParams = {
  bookerInfo: TNormalizedBookerInfo[];
  orgCards: TNormalizedCard[];
  paymentInfos: TNormalizedPaymentInfos[];
  travelerInfo: TNormalizedTravelerInfo[];
  bookerUserID?: string | undefined;
};

/**
 * Correlate a PNR's paymentInfos records against all cards in an organization in order to
 * determine which cards were most likely to have been used to create the booking.
 *
 * This wraps matchAndScoreSpenderCards and removes all of the debugging data that isn't
 * needed for general use.
 *
 * Returns:
 * - null if no paymentInfos contain a possible Center card (e.g. none are MasterCard; definitely OOP)
 * - empty array if no matches (also almost certainly OOP)
 * - one or more matches, sorted with the most likely match first
 */
export function identifySpenderCards(params: TSpenderCardParams): TNormalizedCard[] | null {
  const matches = matchAndScoreSpenderCards(params);
  return matches?.filter(Boolean).map((m) => m!.card) || null;
}

/**
 * The backend for identifySpenderCards that produces additional debugging data so we can
 * measure changes in the algorithm.
 */
export function matchAndScoreSpenderCards({
  bookerUserID,
  bookerInfo,
  travelerInfo,
  paymentInfos,
  orgCards,
}: TSpenderCardParams): PaymentMatches[] | null {
  // Filter paymentInfos to remove any thing that definitely wasn't a Center card.
  const filteredPaymentInfos = paymentInfos?.filter((payment) => {
    if (!payment) {
      return false;
    }
    if (payment.company != CardCompanyEnum.MASTERCARD) {
      return false;
    }

    // Spotnana says that even though the address might refer to them, it could be
    // from a call-in booking where the user gave their own card info but for some
    // reason the agent put in Spotnana's address.
    // for (const line of payment.addressLines || []) {
    //   if (line && /\bspotnana\b/i.test(line)) {
    //     return false;
    //   }
    // }

    return true;
  });

  // No recognizable paymentInfos mean this is almost certainly OOP
  if (!paymentInfos.length) {
    return null;
  }

  // Normalize and flatten the user names from the list of cards
  const cardNames: Record<string, string[]> = {};
  for (const card of orgCards) {
    cardNames[card.ID] = flattenCardNames(card);
  }

  // Extract the names from the booker data
  const bookerNames = flattenBookerNames(bookerInfo);

  // Extract the names from the traveler data
  const travelerNames = flattenTravelerNames(travelerInfo);

  // We need to identify the most likely paymentInfo
  const matches: PaymentMatches[] = [];

  for (const paymentInfo of filteredPaymentInfos) {
    // Keep the linter happy. We've already filtered out blank values
    if (!paymentInfo) {
      continue;
    }

    const paymentInfoNames = paymentInfo.names.map(normalizeNameString).filter(Boolean);

    // Find all cards that match the last4 and expiration date for this paymentInfo
    const foundCards: TNormalizedCard[] = orgCards.filter(
      (card) =>
        card?.last4 &&
        card.last4 == paymentInfo.last4 &&
        card?.expirationYYMM &&
        card.expirationYYMM == paymentInfo.expirationYYMM,
    );

    // Skip to the next loop if no cards met the basic match criteria
    if (!foundCards.length) {
      continue;
    }

    const cardScores: TCardScore[] = [];
    for (const foundCard of foundCards) {
      if (!foundCard) {
        continue;
      }

      const namesFromCard = cardNames[foundCard.ID]!;

      // Keep track of the payment score but don't add it to the list, yet.
      // We only want to track one copy of the card's score.
      let paymentScore: TCardScore | undefined = undefined;
      if (paymentInfoNames.length) {
        paymentScore = {
          card: foundCard,
          // Weigh the paymentInfo score heavier than booker/traveler score
          score: 2 * compareManyStrings(namesFromCard, paymentInfoNames),
          isBooker: foundCard.cardholderID === bookerUserID,
          scoreType: "payment",
          namesCompared: [namesFromCard, paymentInfoNames],
        };
      }

      const bookerScore = compareManyStrings(
        namesFromCard,
        // We very occasionally get a booking where the only booker name is an agent, which will have
        // been excluded and resulted in a blank list. In that case, fall back to traveler names.
        bookerNames.length ? bookerNames : travelerNames,
      );

      // Keep track of the best score for this card.
      if (!paymentScore || bookerScore > paymentScore.score) {
        cardScores.push({
          card: foundCard,
          score: bookerScore,
          isBooker: foundCard.cardholderID === bookerUserID,
          scoreType: bookerNames.length ? "booker" : "traveler",
          namesCompared: [namesFromCard, bookerNames.length ? bookerNames : travelerNames],
        });
      } else {
        cardScores.push(paymentScore);
      }

      // Future algorithm considerations:
      // - If highest score is still low, swap the order of names (e.g. `last first`) and try again.
    }

    // This should be a no-op, but double check just in case (and keep the linter happy)
    if (!cardScores.length) {
      continue;
    }

    const isCentralPayment = paymentInfo.accessTypes.includes(
      CreditCardAccessAccessTypeEnum.CENTRALISED,
    );

    if (cardScores.length > 1) {
      // If this is a centralised payment card, we want to ignore the owner when sorting results and just prioritize the best score.
      cardScores.sort(
        isCentralPayment
          ? (a, b) => {
              return b.score - a.score;
            }
          : (a, b) => {
              return Number(b.isBooker) - Number(a.isBooker) || b.score - a.score;
            },
      );

      if (cardScores[0]!.score - cardScores[1]!.score <= 0.2) {
        // This hasn't shown up yet in test data. Would it make a difference?
        // Maybe we should prioritize non-booker?
      }
    } else {
      // If there is only a single card match, we can accept it regardless of the score because
      // we've already narrowed things down to last4+expiration.
    }

    const score = cardScores[0]!;
    matches.push({
      isCentralPayment,
      isBooker: score.isBooker,
      score: score.score,
      card: score.card,
      cardScores,
    });
  }

  if (matches?.length > 1) {
    matches.sort((a, b) => {
      // Arbitrary choice to prefer isCentralPayment over isBooker because the booker will always be
      // available to the change-of-ownership matching query. Maybe we should switch this around so
      // we simply deprioritize owner in general?
      return (
        b.score - a.score ||
        Number(b.isCentralPayment) - Number(a.isCentralPayment) ||
        Number(b.isBooker) - Number(a.isBooker)
      );
    });
  }

  return matches;
}
