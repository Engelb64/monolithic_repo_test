import _ from "lodash";
import { describe, expect, it } from "vitest";

import {
  CadenceCycleMonthDays,
  CadenceCycleWeekdays,
  CadenceFrequency,
  CardBehavior,
  CycleType,
  type IProfileLimits,
} from "..";
import { createProfileLimits, DEFAULT_PROFILE_LIMITS } from "../profileLimits";

const mockLimit = 9999;
const mockExpectedLimits: Partial<IProfileLimits> = {
  ...DEFAULT_PROFILE_LIMITS,
  cycleDollarLimit: _.toString(mockLimit / 100),
  dailyDollarLimit: _.toString(mockLimit / 100),
  transactionDollarLimit: _.toString(mockLimit / 100),
  cycleType: CycleType.monthly,
};

describe("Profile Limits", () => {
  it("should return the correct profile limits for CardBehavior.singleTransaction", () => {
    const profileLimits = createProfileLimits({
      cardLimit: mockLimit,
      cardBehavior: CardBehavior.singleTransaction,
    });

    expect(profileLimits).toEqual({
      ...mockExpectedLimits,
      cycleTransactionLimit: 1,
      cycleType: CycleType.neverReset,
    });
  });

  it("should return the correct profile limits for CardBehavior.standard", () => {
    const profileLimits = createProfileLimits({
      cardLimit: mockLimit,
      cardBehavior: CardBehavior.standard,
    });

    expect(profileLimits).toEqual(mockExpectedLimits);
  });

  it("should return the correct profile limits for CardBehavior.neverReset", () => {
    const profileLimits = createProfileLimits({
      cardLimit: mockLimit,
      cardBehavior: CardBehavior.neverReset,
    });

    expect(profileLimits).toEqual({
      ...mockExpectedLimits,
      cycleType: CycleType.neverReset,
    });
  });

  it("should throw an error generating profile limits for CardBehavior.customCycle with no cadence", () => {
    expect(() => {
      createProfileLimits({
        cardLimit: mockLimit,
        cardBehavior: CardBehavior.customCycle,
      });
    }).toThrowError(expect.objectContaining({ message: expect.stringContaining("no cadence") }));
  });

  it("should return the correct profile limits for CardBehavior.customCycle with daily cadence", () => {
    expect(() => {
      createProfileLimits({
        cardLimit: mockLimit,
        cardBehavior: CardBehavior.customCycle,
        cadence: CadenceFrequency.daily,
      });
    }).toThrowError(
      expect.objectContaining({ message: expect.stringContaining("not yet implemented") }),
    );
  });

  it("should return the correct profile limits for CardBehavior.customCycle with weekly cadence", () => {
    const cycleDay = CadenceCycleWeekdays.tuesday;
    const profileLimits = createProfileLimits({
      cardLimit: mockLimit,
      cardBehavior: CardBehavior.customCycle,
      cadence: cycleDay,
    });

    expect(profileLimits).toEqual({
      ...mockExpectedLimits,
      cycleDay,
      cycleType: CycleType.weekly,
    });
  });
  it("should return the correct profile limits for CardBehavior.customCycle with monthly cadence", () => {
    // eslint-disable-next-line prefer-destructuring
    const cycleDay = CadenceCycleMonthDays[6];
    const profileLimits = createProfileLimits({
      cardLimit: mockLimit,
      cardBehavior: CardBehavior.customCycle,
      cadence: cycleDay,
    });

    expect(profileLimits).toEqual({
      ...mockExpectedLimits,
      cycleDay,
    });
  });
});
