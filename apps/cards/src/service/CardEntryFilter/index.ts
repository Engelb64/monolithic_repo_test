import type _ from "lodash";

import {
  CardBehavior,
  CardFormat,
  CardStatus,
  type ICardEntry,
  type TCardBehavior,
} from "@core/cards-sdk";
import { RoleCode, type IUser } from "@core/common";

import type { Filter } from "./types";

// Create a map of lower case status to the actual status.
const cardStatusMap = Object.fromEntries(
  Object.values(CardStatus).map((status) => [status.toLowerCase(), status]),
);

// Create a map of lower case formats to the actual format.
const cardFormatMap = Object.fromEntries(
  Object.values(CardFormat).map((format) => [format.toLowerCase(), format]),
);

// Create a map of lower case behaviors to the actual behavior.
const cardBehaviorMap = Object.fromEntries(
  Object.values(CardBehavior).map((behavior) => [behavior.toLowerCase(), behavior]),
);

/**
 * Normalize a string of comma-separated status codes (which might have incorrect casing) to
 * a set of properly-cased CardStatus values.
 */
export function getNormalizedCardStatuses(rawStatuses?: string): Set<CardStatus> {
  return new Set(
    rawStatuses
      ?.toLowerCase()
      .trim()
      .split(/\s*,\s*/)
      .map((s) => cardStatusMap[s])
      .filter(Boolean) as CardStatus[], // cast because typescript doesn't recognize Boolean filtering out undefined
  );
}

/**
 * Normalize a string of comma-separated card formats (which might have incorrect casing) to
 * a set of properly-cased CardFormat values.
 */
export function getNormalizedCardFormats(rawFormats?: string): Set<CardFormat> {
  return new Set(
    rawFormats
      ?.toLowerCase()
      .trim()
      .split(/\s*,\s*/)
      .map((s) => cardFormatMap[s])
      .filter(Boolean) as CardFormat[], // cast because typescript doesn't recognize Boolean filtering out undefined
  );
}

/**
 * Normalize a string of comma-separated card behaviors (which might have incorrect casing) to
 * a set of properly-cased CardFormat values.
 */
export function getNormalizedCardBehaviors(rawBehaviors?: string): Set<TCardBehavior> {
  return new Set(
    rawBehaviors
      ?.toLowerCase()
      .trim()
      .split(/\s*,\s*/)
      .map((s) => cardBehaviorMap[s])
      .filter(Boolean) as TCardBehavior[], // cast because typescript doesn't recognize Boolean filtering out undefined
  );
}

/**
 * Most of these filters have been moved into the dynamodb query itself. However, this class still
 * exists for more complex filters that require data not available to dynamodb.
 */
export class CardEntryFilter {
  public static applyFilters(cards: ICardEntry[], ...filters: (Filter | false)[]): ICardEntry[] {
    const activeFilters = filters.filter(Boolean);
    return activeFilters.length
      ? cards.filter((card) => activeFilters.every((filter) => !filter || filter(card)))
      : cards;
  }

  public static guestCard(
    include: boolean,
    allUsers: _.Dictionary<Pick<IUser, "roles">>,
  ): Filter | false {
    if (include) {
      return false;
    }

    // Return a filter that will remove guest cards from the results
    return (card) => {
      const cardholder = allUsers[card.cardholderID];
      if (!cardholder) {
        return true;
      }

      return !cardholder.roles.includes(RoleCode.guestTraveler);
    };
  }
}
