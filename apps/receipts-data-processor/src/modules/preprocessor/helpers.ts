import {
  IForExDetails,
  IItemSummary,
  ILevel2Airfare,
  ILevel2Data,
  ILevel2Rental,
  isAirfare,
  isFuel,
  isHotel,
  ISmartReceiptsRecord,
  isRail,
  ISummaryProduct,
  isVehicleRental,
  MerchantSummary,
  ReceiptType,
  ReceiptTypes,
} from "@core/center-sdk";
import { ContextDto } from "@core/nestjs-shared";

import { SmartReceiptsSchema } from "../dynamodb/dynamodb.repository";
import {
  allowedNonTravelMerchants,
  disallowedMCCsRegex,
  disallowedMerchantNameRegex,
  invalidProductDescriptionRegex,
  validFuelDescriptionsRegex,
  validZoomDescriptionRegex,
} from "../rules/consts";

export function matchAgainstRegexPatterns(input: string, patterns: RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(input));
}

export function countMatches(strings: string[], patterns: RegExp[]): number {
  return strings.reduce((count, str) => {
    const matches = matchAgainstRegexPatterns(str, patterns);
    return count + (matches ? 1 : 0);
  }, 0);
}

// as per PRD: if there is a 1 Misc item but all other line items are descriptive, then its fine to generate the fuel receipt
export const isValidFuelDescription = (description: string): boolean => {
  return matchAgainstRegexPatterns(description, validFuelDescriptionsRegex);
};

// as per PRD: if there is a 1 non-description line item (ex: Misc) paired with all others being descriptive, its fine
export const hasGoodEnoughDescriptions = (
  descriptions: IItemSummary[] | ISummaryProduct[],
  receiptType: ReceiptType,
): boolean => {
  const descriptionsArray = descriptions.map((item) => item.description);
  const matchesOnBadDesc =
    receiptType === ReceiptTypes.FUEL
      ? descriptionsArray.length - countMatches(descriptionsArray, validFuelDescriptionsRegex)
      : countMatches(descriptionsArray, invalidProductDescriptionRegex);
  return (
    (matchesOnBadDesc < 2 && descriptions.length > 1) ||
    (descriptions.length === 1 && !matchesOnBadDesc)
  );
};

// as per PRD: If it has one of the good descriptions then its safe to create even if other items are not descriptive
export const hasGoodZoomDescriptions = (
  descriptions: IItemSummary[] | ISummaryProduct[],
): boolean => {
  const descriptionsArray = descriptions.map((item) => item.description);
  const matchesOnGoodDesc = countMatches(descriptionsArray, validZoomDescriptionRegex);
  return matchesOnGoodDesc >= 1;
};

export const hasDisallowedMerchant = (
  merchantData: MerchantSummary,
  isTravelRelated: boolean,
): boolean => {
  const hasBlockedMerchant =
    matchAgainstRegexPatterns(merchantData.name, disallowedMerchantNameRegex) ||
    matchAgainstRegexPatterns(merchantData.categoryCode ?? "", disallowedMCCsRegex) ||
    (merchantData.categoryCode === "4722" && merchantData.name !== "Spotnana Trip Fee"); // aggregators should be blacklisted except spotnana fe

  const hasAllowedMerchant = isTravelRelated
    ? true
    : allowedNonTravelMerchants.some(
        (e) => e.name.test(merchantData.name) && e.mcc === merchantData.categoryCode,
      );

  return hasBlockedMerchant || !hasAllowedMerchant;
};

export const getReceiptTypeByMerchantCategoryCode = (mcc): ReceiptType => {
  const types = {
    hasHotel: isHotel(mcc),
    hasFuel: isFuel(mcc),
    hasAirfare: isAirfare(mcc),
    hasRail: isRail(mcc),
    hasVehicleRental: isVehicleRental(mcc),
  };
  const initialValue = 0;
  const sum: number = Object.values(types).reduce(
    (accumulator: number, currentValue) => (accumulator + (currentValue ? 1 : 0)) as number,
    initialValue,
  );
  if (sum > 1) {
    throw new Error("Multiple receipt types detected");
  }
  const { hasFuel, hasAirfare, hasVehicleRental } = types;
  if (hasAirfare) {
    return ReceiptTypes.AIRFARE;
  } else if (hasFuel) {
    return ReceiptTypes.FUEL;
  } else if (hasVehicleRental) {
    return ReceiptTypes.VEHICLE_RENTAL;
  } else {
    return ReceiptTypes.GENERAL;
  }
};

export const getReceiptTypeByL2Data = (level2: ILevel2Data): ReceiptType => {
  const [hasL2Airfare] = validatedAndGetLevel2Data(level2, "airfare");
  const [hasL2VehicleRental] = validatedAndGetLevel2Data(level2, "rental");

  if (hasL2Airfare) {
    return ReceiptTypes.AIRFARE;
  } else if (hasL2VehicleRental) {
    return ReceiptTypes.VEHICLE_RENTAL;
  } else {
    return ReceiptTypes.GENERAL;
  }
};

export const mergeNewSmartReceiptsRecordToOld = (
  ctx: ContextDto,
  oldData: SmartReceiptsSchema | null | undefined,
  newData: ISmartReceiptsRecord,
): ISmartReceiptsRecord => {
  const newDataHasValidDescriptions = newData?.receiptData?.items
    ? hasGoodEnoughDescriptions(
        newData?.receiptData?.items,
        newData?.receiptType ?? ReceiptTypes.GENERAL,
      )
    : false;
  const oldDataHasValidDescriptions = oldData?.receiptData?.items
    ? hasGoodEnoughDescriptions(
        oldData?.receiptData?.items,
        oldData?.receiptType ?? ReceiptTypes.GENERAL,
      )
    : false;

  const mergedData = oldData ?? newData;
  if (
    !oldDataHasValidDescriptions &&
    newDataHasValidDescriptions &&
    newData?.receiptData?.items &&
    mergedData?.receiptData
  ) {
    const receiptItems = newData.receiptData.items;
    mergedData.receiptData.items = receiptItems;
  }

  return mergedData;
};

export const validatedAndGetLevel2Data = (
  level2Data,
  propertyName,
): [boolean, ILevel2Airfare | ILevel2Rental | IForExDetails] => {
  return [level2Data && Array.isArray(level2Data[propertyName]), level2Data[propertyName]];
};

export const convertToDollars = (num: number): number => {
  return num / 100;
};
