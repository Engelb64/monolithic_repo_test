import _ from "lodash";

import { CIDError } from "@core/common/src/classes/Errors";

import {
  CadenceCycleMonthDays,
  CadenceCycleWeekdays,
  CadenceFrequency,
  CardBehavior,
  CycleType,
  type IProfileLimits,
  type TCadence,
  type TCardBehaviorProfile,
  type TProfileCycle,
} from "./types";

export const DEFAULT_PROFILE_LIMITS: Partial<IProfileLimits> = {
  openCloseFlag: "O",
  productAvailableFlag: "Y",
  transactionQuantityLimit: 99,
  dailyQuantityLimit: 999,
  dailyTransactionLimit: 99,
  cycleQuantityLimit: 9999,
  cycleTransactionLimit: 999,
  cycleDay: "01",
};

/** Will be filled on demand from CadenceCycleWeekdays in cadenceToCycle() */
const CadenceCycleWeekdaySet = new Set<string>();

/** Will be filled on demand from CadenceCycleMonthDays in cadenceToCycle() */
const CadenceCycleMonthDaySet = new Set<string>();

/**
 * Returns a partial IProfileLimits with the expected values for the provided TCardBehavior.
 * Note: Handle CardBehavior.customCycle before calling this method.
 */
export const profileBehaviorToProfileLimitsMap = (
  behaviorProfile: TCardBehaviorProfile,
): Omit<IProfileLimits, "transactionDollarLimit" | "dailyDollarLimit" | "cycleDollarLimit"> => {
  const { cardBehavior, cadence } = behaviorProfile;
  switch (cardBehavior) {
    case CardBehavior.singleTransaction:
      return {
        ...DEFAULT_PROFILE_LIMITS,
        cycleType: CycleType.neverReset,
        cycleTransactionLimit: 1,
      };
    case CardBehavior.neverReset:
      return {
        ...DEFAULT_PROFILE_LIMITS,
        cycleType: CycleType.neverReset,
      };
    case CardBehavior.standard:
      return {
        ...DEFAULT_PROFILE_LIMITS,
        cycleType: CycleType.monthly,
      };
    case CardBehavior.customCycle:
      if (!cadence) {
        throw new CIDError(`Invalid ${CardBehavior.customCycle} behaviorProfile with no cadence`, {
          details: { behaviorProfile },
        });
      }
      return {
        ...DEFAULT_PROFILE_LIMITS,
        ...cadenceToCycle(cadence),
      };
    default:
      throw new CIDError(`Unexpected card behavior ${cardBehavior as string}`, {
        details: { behaviorProfile },
      });
  }
};

export const createProfileLimits = (behaviorProfile: TCardBehaviorProfile): IProfileLimits => {
  const limit = behaviorProfile.cardLimit;
  const limitDerivedValues: Pick<
    IProfileLimits,
    "transactionDollarLimit" | "dailyDollarLimit" | "cycleDollarLimit"
  > = {
    // Make sure to divide by 100 because Corpay expects values in dollars.
    // Also, ensure that daily/transaction limits are never greater than the cycle limit.
    cycleDollarLimit: _.toString(limit / 100),
    dailyDollarLimit: _.toString(Math.min(limit, behaviorProfile.dailyLimit ?? limit) / 100),
    transactionDollarLimit: _.toString(
      Math.min(limit, behaviorProfile.transactionLimit ?? limit) / 100,
    ),
  };
  const behaviorDerivedValues = profileBehaviorToProfileLimitsMap(behaviorProfile);
  return {
    ...limitDerivedValues,
    ...behaviorDerivedValues,
  };
};

/**
 * Converts a cadence value into the corresponding pair of cycle type/day.
 */
export const cadenceToCycle = (cadence: TCadence): TProfileCycle => {
  if (cadence === CadenceFrequency.never) {
    return {
      cycleType: CycleType.neverReset,
    };
  }
  if (cadence === CadenceFrequency.daily) {
    // TODO COR-3561: waiting on Corpay to know how to implement daily cadence
    throw new CIDError("Cadence of 'daily' is not yet implemented");
  }

  // Lazy load weekday set
  if (!CadenceCycleWeekdaySet.size) {
    Object.values(CadenceCycleWeekdays).forEach((s) => CadenceCycleWeekdaySet.add(s));
  }
  if (CadenceCycleWeekdaySet.has(cadence)) {
    return {
      cycleType: CycleType.weekly,
      cycleDay: cadence,
    };
  }

  // Lazy load month days set
  if (!CadenceCycleMonthDaySet.size) {
    Object.values(CadenceCycleMonthDays).forEach((s) => CadenceCycleMonthDaySet.add(s));
  }
  if (CadenceCycleMonthDaySet.has(cadence)) {
    return {
      cycleType: CycleType.monthly,
      cycleDay: cadence,
    };
  }
  throw new Error(`Unrecognized cadence: ${cadence as string}`);
};
