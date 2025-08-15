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
  isRequiredHasTMCTravelOrg,
  l1OnlyForNonTravelOrg,
  notRequiredHasL1ExternalTravelOrg,
  notRequiredHasL1L2ExternalTravelOrgHasDataHotel,
  notRequiredHasTMCHasDataTravelOrg,
  notRequiredHasTMCHasNoDataTravelOrg,
} from "./baseRules";

export const hideIfNotLodging = {
  conditions: [
    {
      property: "fields.travel.booking.type",
      value: "hotel",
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

export const getLodgingRules = (propertyName) => [
  DISABLE_ON_SUBMITTED,
  l1OnlyForNonTravelOrg,
  hasL1AndHasL2NonTravelOrg(BookingType.hotel),
  hasL1AndHasTMCRuleNonTravel("field"),
  ...incompleteTransactionData(BookingType.hotel, false),
  hideIfNotLodging,
  // travel org
  ...incompleteTransactionData(BookingType.vehicleRental, false),
  isRequiredHasL1ExternalTravelOrg(propertyName),
  notRequiredHasL1ExternalTravelOrg(propertyName),
  isRequiredHasL1L2ExternalTravelOrg(propertyName),
  notRequiredHasL1L2ExternalTravelOrgHasDataHotel(propertyName),
  isRequiredHasTMCTravelOrg(propertyName),
  notRequiredHasTMCHasDataTravelOrg(propertyName),
  notRequiredHasTMCHasNoDataTravelOrg(propertyName),
  editable,
];
