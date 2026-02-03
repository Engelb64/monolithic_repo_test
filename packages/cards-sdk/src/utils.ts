import {
  CadenceCycleWeekdays,
  CadenceFrequency,
  CycleType,
  type ICard,
  type IComdataCustomerID,
  type TCadence,
  type TCadenceFrequency,
  type TCardControls,
  type TCycleType,
} from "./types";

export const isSyntheticCardProgram = (comdataID: IComdataCustomerID | undefined): boolean => {
  return comdataID?.customerID?.startsWith("TEST-") ?? false;
};

export const isSyntheticCard = (card: { cardReferenceID?: string }): boolean => {
  return card?.cardReferenceID?.includes("TEST") ?? false;
};

export const amountAttributes: (keyof Omit<TCardControls, "ID">)[] = [
  "amount",
  "amountBalance",
  "amountHold",
  "amountUsed",
  "dailyAmountLimit",
  "dailyAmountLimitBalance",
  "dailyAmountLimitHold",
  "dailyAmountLimitUsed",
  "transactionAmountLimit",
];

export const pickCardControls = <T extends TCardControls>(
  controls: T,
  ID?: string,
): TCardControls =>
  amountAttributes.reduce((acc, key) => ((acc[key] = controls[key]), acc), {
    ID,
  } as TCardControls);

export const getCadenceFrequency = (cadence?: TCadence): TCadenceFrequency => {
  return cadence === CadenceFrequency.daily || cadence === CadenceFrequency.never
    ? cadence
    : cadence && cadence in CadenceCycleWeekdays
      ? CadenceFrequency.weekly
      : CadenceFrequency.monthly;
};

export const getCycleFrequencyText = (card: ICard, skipTotal = false): string => {
  const cycleTypeTextMap: Record<TCycleType, string> = {
    [CycleType.weekly]: "weekly",
    [CycleType.neverReset]: "total",
    [CycleType.monthly]: "monthly",
  };

  const cadenceFrequencyTextMap: Record<TCadenceFrequency, string> = {
    daily: CadenceFrequency.daily,
    weekly: CadenceFrequency.weekly,
    monthly: CadenceFrequency.monthly,
    never: skipTotal ? "" : "total",
  };

  return card.cadence
    ? cadenceFrequencyTextMap[getCadenceFrequency(card.cadence)]
    : cycleTypeTextMap[card.profileLimits?.cycleType ?? CycleType.monthly];
};
