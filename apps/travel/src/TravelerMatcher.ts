import { compareTwoStrings } from "string-similarity";

import { BookingType, Users, type ILevel2Data } from "@core/center-sdk";
import { CIDError, type IContext, type IUser } from "@core/common";
import {
  BookerInfoRoleEnum,
  type TNormalizedBookerInfo,
  type TNormalizedTravelerInfo,
} from "@core/tmcs";

import type { TNormalizedCard } from "./Types";
import { extractUsersByTravelArranger } from "./Utils";

/** Any matches below this will NOT be considered for name matches */
const MIN_MATCHING_THRESHOLD = 0.9;

/** Confidences below this delta will be considered too close to count either as a match */
const MIN_CONFIDENCE_DELTA = 0.2;

/**
 * These are strings that often appear instead of a first-name value inside of airfare L2
 * "passenger name" fields that include a slash separator, e.g. "LASTNAME/FIRST CHECKED BAG".
 * We filter these out so they don't create false negatives on first-name checks.
 *
 * These strings are often truncated due to the length of certain surnames and limitations
 * of the L2 property.
 *
 * Exported only for use in unit tests
 */
export const airlineProductCodes = [
  "APD TAX DIFFERENCE",
  "AWARD ACCELERATOR",
  "BAG SUBSCRIPTION",
  "BASIC ECONOMY",
  "BUNDLE",
  "CARGO SHIPPING",
  "CHANGE FEE",
  "CHECK POINT",
  "CLUB SUBSCRIPTION",
  "CTO TRANSACTION",
  "DUFFEL BAG",
  "ECONOMY",
  "EXCESS BAGGAGE",
  "FARELOCK",
  "FIRST CHECKED",
  "GATE CHECK",
  "GROUP NAME",
  "INCABIN PET",
  "INFLIGHT",
  "MEDIA CHECKED",
  "MILEAGE",
  "MUSCIAL EQUIPMENT", // yes, there a typo in the L2 data
  "ONETIME PASS",
  "OTHER",
  "OVERSIZED",
  "OVERWEIGHT",
  "OWH - HEAVY",
  "PREFERRED ZONE",
  "PREMIER",
  "PREMIUM",
  "PRIORITY",
  "RESERVATIONS",
  "SECOND CHECKED",
  "SPECIAL SVCS",
  "SUSTAINABLE",
  "UNACCOMPANIED",
  "WI-FI",
  "WIFI DAY PASS",
].map(normalizeNameString);

type TConfidence = {
  /** Float from 0 to 1, with 1 == 100% confidence */
  confidence: number;
};

type TMatchResults = TConfidence & {
  userID: string | null;
};

type TScores = {
  first?: number;
  last?: number;
  noSpaces?: number;
};

type TScoreDetails = TConfidence & {
  scores: TScores;
  tokens: {
    center: TTokenizedCenterName;
    level2: TTokenizedL2Name;
  };
};

type TTokenizedCenterName = {
  first: string;
  last: string;
  noSpaces?: never;
};

type TTokenizedL2Name =
  | TTokenizedCenterName
  | {
      first?: never;
      last?: never;
      /**
       * L2 data occasionally uses FIRSTLAST or LASTFIRST that we can't split, so we have a special handler for this.
       */
      noSpaces?: string;
    };

/**
 * Match the requested level2Data against the spender and any users they are allowed to arrange travel for.
 */
export async function matchTravelerName({
  ctx,
  spenderUserID,
  level2Data,
  type,
}: {
  ctx: IContext;
  level2Data: ILevel2Data;
  spenderUserID: string;
  type: BookingType;
}): Promise<TMatchResults | undefined> {
  if (!spenderUserID) {
    throw new Error("Spender userID is required for traveler matching");
  }
  if (!level2Data) {
    throw new Error("level2Data is required for traveler matching");
  }

  let spender: IUser | undefined;
  try {
    spender = await Users.getByID_private(spenderUserID, ctx);
  } catch (err) {
    throw new CIDError("Error getting spender user by ID", {
      cause: err,
      details: {
        spenderUserID,
      },
    });
  }
  if (!spender) {
    throw new CIDError("Failed to retrieve spender by userID but got no error", {
      details: {
        spenderUserID,
      },
    });
  }

  // Get a tokenized name from the level2Data
  const l2Name = tokenizeL2DataName(level2Data, type);
  if (!l2Name) {
    return undefined;
  }

  const matches: TMatchResults[] = [];
  const seenIDs = new Set<string>();

  const delegateOf = spender.delegateOf || [];
  const travelArrangerOf = await extractUsersByTravelArranger(ctx, spender);

  for (const user of [spender, ...delegateOf, ...travelArrangerOf]) {
    if (!user) throw new Error("user is required for traveler matching");
    // Don't process the same user twice if they exist in multiple sources (it creates false negatives)
    if (seenIDs.has(user.ID)) {
      continue;
    }
    seenIDs.add(user.ID);

    const centerName = tokenizeCenterUserName(user);
    const results = compareNames(l2Name, centerName);

    // Keep track of the highest confidence
    if (results.confidence > MIN_MATCHING_THRESHOLD) {
      matches.push({
        userID: user.ID,
        confidence: results.confidence,
      });
    }
  }

  // Single match that meets threshold, we can return right away
  if (matches.length === 1 && matches[0] && matches[0].confidence > MIN_MATCHING_THRESHOLD) {
    return matches[0];
  } else if (matches.length > 1) {
    matches.sort((a, b) => b.confidence - a.confidence);
    // @ts-expect-error TS2532
    const highestMatchDifference = matches[0].confidence - matches[1].confidence;
    // In case where there is more than one high match we want to avoid matching
    if (
      matches[0] &&
      matches[0].confidence > MIN_MATCHING_THRESHOLD &&
      highestMatchDifference > MIN_CONFIDENCE_DELTA
    ) {
      return matches[0];
    }
  }

  // In future we can have an allowable users list returned with 'good enough' matches
  return { userID: null, confidence: 0 };
}

export function normalizeNameString(name?: string): string {
  if (!name) {
    return "";
  }
  return (
    name
      .normalize("NFKD")
      .replace(/\p{Diacritic}/gu, "")
      .replace(/ß/g, "ss")
      .replace(/\./g, " ") // Name sections often separated by periods not spaces
      .toLowerCase()
      // We've seen MR/MRS honorifics in L2 data. Beware adding more as risks becoming a
      // large rabbit hole of false positives if we decide to expand the list by a lot.
      .replace(/\b(mr|mr?s)\b/g, "")
      .replace(/[^a-z/,\s]+/g, "")
      .replace(/\s+/g, " ")
      .trim()
  );
}

function matchesAirlineProductCode(name: string): boolean {
  for (const code of airlineProductCodes) {
    if (name.startsWith(code) || code.startsWith(name)) {
      return true;
    }
  }
  return false;
}

/** Exported only for unit tests */
export function tokenizeCenterUserName({
  firstName,
  lastName,
}: {
  firstName: string;
  lastName: string;
}): TTokenizedCenterName {
  // For now assume center user has one first name and last name - we may want to consider comparing with
  // multiple in future.
  return {
    first: normalizeNameString(firstName),
    last: normalizeNameString(lastName),
  };
}

/** Exported only for unit tests */
export function tokenizeL2DataName(
  level2Data: ILevel2Data,
  type: BookingType,
): TTokenizedL2Name | undefined {
  let level2DataName = "";
  switch (type) {
    case BookingType.airfare:
      level2DataName = level2Data.airfare?.[0]?.passengerName ?? "";
      break;
    case BookingType.vehicleRental:
      level2DataName = level2Data.rental?.[0]?.renterName ?? "";
      break;
  }

  const normalizedName = normalizeNameString(level2DataName);
  if (!normalizedName) {
    return undefined;
  }

  // L2 with a slash is likely LAST/FIRST or something like LAST/WI-FI
  // However, we will compare the reverse of these when scoring
  if (normalizedName.includes("/")) {
    const splitName = normalizedName.split(/\s*\/\s*/);
    let first = splitName[1] ?? "";
    let last = splitName[0] ?? "";

    // Special checks for airfare that occasionally puts product codes into the name
    if (type === BookingType.airfare) {
      if (matchesAirlineProductCode(first)) {
        // Erase the firstName if it matches one of the non-name product codes
        first = "";
      } else if (matchesAirlineProductCode(last)) {
        // Assume that product code replaces the first name, not the surname
        last = first;
        first = "";
      }
    }

    return {
      first,
      last,
    };
  }

  // Comma seems to be: LAST, FIRST
  if (normalizedName.includes(",")) {
    const splitName = normalizedName.split(/\s*,\s*/);
    const first = splitName[1] ?? "";
    const last = splitName[0] ?? "";

    return {
      first,
      last,
    };
  }

  if (normalizedName.includes(" ")) {
    // Split names as `FIRST MIDDLE LAST` into `FIRST` and `MIDDLE LAST`
    const idx = normalizedName.indexOf(" ");
    return {
      first: normalizedName.slice(0, idx),
      last: normalizedName.slice(idx + 1),
    };
  }

  // handle matching differently if the name has no whitespace e.g. FIRSTNAMELASTNAME
  return {
    noSpaces: normalizedName,
  };
}

/** Exported only for unit tests */
export function compareNames(
  l2Name: TTokenizedL2Name,
  centerName: TTokenizedCenterName,
): TScoreDetails {
  // Special handling if the L2 data didn't include separate first/last name data.
  if (l2Name.noSpaces) {
    const scores = compareConcatonatedName(l2Name.noSpaces, centerName.first, centerName.last);
    return {
      confidence: scores.noSpaces ?? 0,
      tokens: {
        center: centerName,
        level2: l2Name,
      },
      scores,
    };
  }

  return compareNamesSimilarity(l2Name as TTokenizedCenterName, centerName);
}

/** Takes all names in a list of bookerInfo and returns the best variations for matching */
export function flattenBookerNames(bookerInfo: TNormalizedBookerInfo[]): string[] {
  const bookerNames = new Set<string>();
  for (const booker of bookerInfo) {
    // Skip agents and bad data.
    if (!booker || booker.role == BookerInfoRoleEnum.AGENT) {
      continue;
    }
    // Collect the remaining names into a set
    for (const name of booker.names || []) {
      if (name) {
        bookerNames.add(normalizeNameString(name));
      }
    }
  }
  return [...bookerNames];
}

/** Takes all names in a list of bookerInfo and returns the best variations for matching */
export function flattenTravelerNames(travelerInfo: TNormalizedTravelerInfo[]): string[] {
  const travelerNames = new Set<string>();
  for (const traveler of travelerInfo) {
    // Skip bad data.
    if (!traveler) {
      continue;
    }
    // Collect the remaining names into a set
    for (const name of traveler.names || []) {
      if (!name) {
        // Hello, linter!
        continue;
      }
      // How many variations can we make?
      travelerNames.add(normalizeNameString(name.preferred));
      travelerNames.add(normalizeNameString(`${name.given} ${name.family1}`));
      travelerNames.add(normalizeNameString(`${name.given} ${name.family2}`));
      travelerNames.add(normalizeNameString(`${name.given} ${name.family1} ${name.family2}`));
      travelerNames.add(normalizeNameString(`${name.given} ${name.family2} ${name.family1}`));
      travelerNames.add(normalizeNameString(`${name.given} ${name.middle} ${name.family1}`));
      travelerNames.add(normalizeNameString(`${name.given} ${name.middle} ${name.family2}`));
      travelerNames.add(
        normalizeNameString(`${name.given} ${name.middle} ${name.family1} ${name.family2}`),
      );
      travelerNames.add(
        normalizeNameString(`${name.given} ${name.middle} ${name.family2} ${name.family1}`),
      );
      travelerNames.add(normalizeNameString(`${name.given} ${name.family1} ${name.suffix}`));
      travelerNames.add(normalizeNameString(`${name.given} ${name.family2} ${name.suffix}`));
      travelerNames.add(
        normalizeNameString(`${name.given} ${name.family1} ${name.family2} ${name.suffix}`),
      );
      travelerNames.add(
        normalizeNameString(`${name.given} ${name.middle} ${name.family1} ${name.suffix}`),
      );
      travelerNames.add(
        normalizeNameString(`${name.given} ${name.middle} ${name.family2} ${name.suffix}`),
      );
      travelerNames.add(
        normalizeNameString(
          `${name.given} ${name.middle} ${name.family1} ${name.family2} ${name.suffix}`,
        ),
      );
    }
  }
  return [...travelerNames].filter(Boolean);
}

/** Takes both pairs of name data from a card record and returns the best variations for matching */
export function flattenCardNames(card: TNormalizedCard): string[] {
  const cardNames = new Set<string>([
    normalizeNameString(`${card.cardFirstName} ${card.cardLastName}`),
    normalizeNameString(`${card.cardholderFirstName} ${card.cardholderLastName}`),
  ]);
  return [...cardNames].filter(Boolean);
}

/**
 * Given two lists of one or more strings, returns the overall best score when
 * matching the values of the first list against the values of the second list.
 *
 * - Strings are normalized to be lower case and remove whitespace.
 * - Blank values will not match anything (including other blank values).
 */
export function compareManyStrings(
  strings1: string | string[],
  strings2: string | string[],
): number {
  let bestScore = 0;
  for (const string1 of typeof strings1 === "string" ? [strings1] : strings1) {
    const normalized1 = string1.replace(" ", "").toLowerCase();
    if (!normalized1) {
      continue;
    }
    for (const string2 of typeof strings2 === "string" ? [strings2] : strings2) {
      const normalized2 = string2.replace(" ", "").toLowerCase();
      // Empty strings won't match, so can be skipped
      if (!normalized2) {
        continue;
      }
      // Perfect match means we can stop searching and return 100%
      if (normalized2 == normalized1) {
        return 1;
      }
      // Keep track of the best score for the return value
      const score = compareTwoStrings(normalized1, normalized2);
      if (score > bestScore) {
        bestScore = score;
      }
    }
  }
  return bestScore;
}

/**
 * Compare two non-blank strings and return a score.
 *
 * The strings are normalized to lower case with no spaces, and the score will
 * be zero if either of them is blank.
 */
export function compareStrings(string1: string, string2: string): number {
  // If the inputs contain spaces, make sure to remove them before comparing
  const normalized1 = string1.replace(" ", "").toLowerCase();
  const normalized2 = string2.replace(" ", "").toLowerCase();
  // Force the score to zero if either string is blank
  if (!normalized1 || !normalized2) {
    return 0;
  }
  return normalized1 == normalized2 ? 1 : compareTwoStrings(normalized1, normalized2);
}

function compareConcatonatedName(
  concatenatedName: string,
  firstNameCenter: string,
  lastNameCenter: string,
): TScores {
  const centerFullName = firstNameCenter + lastNameCenter;
  const centerFullNameReversed = lastNameCenter + firstNameCenter;

  return centerFullName === concatenatedName || centerFullNameReversed === concatenatedName
    ? { noSpaces: 1 }
    : { noSpaces: 0 };
}

function compareNamesSimilarity(
  l2Name: TTokenizedCenterName,
  centerName: TTokenizedCenterName,
): TScoreDetails {
  // Note: We will fail to match any "names" that included airline product codes like "baggage" because
  // those strings have been erased and will eventually result in a 50% score or less. We need a better
  // way to support these scenarios.

  let compareFirstName = compareStrings(centerName.first, l2Name.first);
  let compareLastName = compareStrings(centerName.last, l2Name.last);

  // check the reverse to handle format variation FIRSTNAME/LASTNAME and LASTNAME/FIRSTNAME
  const reverseCompareFirstName = compareStrings(centerName.first, l2Name.last);
  const reverseCompareLastName = compareStrings(centerName.last, l2Name.first);

  // Swap a few values around if we got better scores from the reverse comparison
  if (compareFirstName + compareLastName < reverseCompareFirstName + reverseCompareLastName) {
    [l2Name.last, l2Name.first] = [l2Name.first, l2Name.last];
    compareFirstName = reverseCompareFirstName;
    compareLastName = reverseCompareLastName;
  }

  // Adjust the name scores up to the minimum threshold if the Center name starts with the L2 name.
  // This helps boost the cores of truncated L2 name data e.g. LASTNAME/FIRSTNA.
  if (
    compareFirstName < MIN_MATCHING_THRESHOLD &&
    l2Name.first &&
    centerName.first &&
    (centerName.first.startsWith(l2Name.first) || l2Name.first.startsWith(centerName.first))
  ) {
    compareFirstName = MIN_MATCHING_THRESHOLD;
  }
  if (
    compareLastName < MIN_MATCHING_THRESHOLD &&
    l2Name.last &&
    centerName.last &&
    (centerName.last.startsWith(l2Name.last) || l2Name.last.startsWith(centerName.last))
  ) {
    compareLastName = MIN_MATCHING_THRESHOLD;
  }

  return {
    confidence: (compareFirstName + compareLastName) / 2,
    scores: {
      first: compareFirstName,
      last: compareLastName,
    },
    tokens: {
      center: centerName,
      level2: l2Name,
    },
  };
}
