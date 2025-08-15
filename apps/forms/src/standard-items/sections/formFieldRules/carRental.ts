import { BookingType } from "@core/center-sdk";
import { ConditionOperator, LogicalOperator } from "@core/rule-builder";

import {
  DISABLE_ON_SUBMITTED,
  editable,
  hasL1AndHasL2NonTravelOrg,
  hasL1AndHasTMCRuleNonTravel,
  incompleteTransactionData,
  isRequiredHasL1ExternalTravelOrg,
  isRequiredHasL1L2ExternalTravelOrg,
  isRequiredHasL1L2ExternalTravelOrgSpecial,
  isRequiredHasTMCTravelOrg,
  isRequiredHasTMCTravelOrgCarRentalHasData,
  l1OnlyForNonTravelOrg,
  notRequiredHasL1ExternalTravelOrg,
  notRequiredHasL1L2ExternalTravelOrgHasData,
  notRequiredHasL1L2ExternalTravelOrgHasNoData,
  notRequiredHasTMCHasDataTravelOrg,
  notRequiredHasTMCHasDataTravelOrgSpecialField,
  notRequiredHasTMCHasNoDataTravelOrg,
} from "./baseRules";

export const BASE_PREFIX = "fields.travel.booking.vehicleRental[*]";
export const specialCarRentalFields = [
  "fields.travel.booking.vehicleRental[*].renterName",
  "fields.travel.booking.vehicleRental[*].rentalAgreementNumber",
];

const isFieldSpecial = (propertyName) => specialCarRentalFields.includes(propertyName);

export const hideIfNotCarRental = {
  conditions: [
    {
      property: "fields.travel.booking.type",
      value: "vehicleRental",
      operator: ConditionOperator.NEQ,
    },
  ],
  if: LogicalOperator.All,
  actions: [
    {
      property: "isRequired",
      value: false,
      operator: "set",
    },
    {
      property: "isVisible",
      value: false,
      operator: "set",
    },
    {
      property: "isEnabled",
      value: false,
      operator: "set",
    },
  ],
};

export const getCarRentalRule = (propertyName) => [
  DISABLE_ON_SUBMITTED,
  hideIfNotCarRental,
  // non - travel org
  l1OnlyForNonTravelOrg,
  hasL1AndHasL2NonTravelOrg(BookingType.vehicleRental),
  hasL1AndHasTMCRuleNonTravel("field"),
  // travel org
  ...incompleteTransactionData(BookingType.vehicleRental, false),
  isRequiredHasL1ExternalTravelOrg(propertyName),
  notRequiredHasL1ExternalTravelOrg(propertyName),
  isFieldSpecial(propertyName)
    ? isRequiredHasL1L2ExternalTravelOrgSpecial(propertyName)
    : isRequiredHasL1L2ExternalTravelOrg(propertyName),
  notRequiredHasL1L2ExternalTravelOrgHasData(propertyName),
  notRequiredHasL1L2ExternalTravelOrgHasNoData(propertyName),
  isFieldSpecial(propertyName)
    ? isRequiredHasTMCTravelOrgCarRentalHasData(propertyName)
    : isRequiredHasTMCTravelOrg(propertyName),
  isFieldSpecial(propertyName)
    ? notRequiredHasTMCHasDataTravelOrgSpecialField(propertyName)
    : notRequiredHasTMCHasDataTravelOrg(propertyName),
  notRequiredHasTMCHasNoDataTravelOrg(propertyName),
  editable,
];
