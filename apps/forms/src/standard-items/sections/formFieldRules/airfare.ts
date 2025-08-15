import { BookingType, TMCName } from "@core/center-sdk";
import { ConditionOperator, LogicalOperator } from "@core/rule-builder";

import { StandardRulesUtils as Rule } from "../../utils";
import {
  DISABLE_ON_SUBMITTED,
  editable,
  hasL1AndHasL2NonTravelOrg,
  incompleteTransactionData,
  isRequiredExternalOOPTravelOrgAirfare,
  notRequiredExternalOOPTravelOrgAirfare,
  notRequiredHasTMCHasDataTravelOrg,
  notRequiredHasTMCHasNoDataTravelOrg,
  TMC_NAME_PROPERTY,
  waitForL2,
} from "./baseRules";

export const BASE_PREFIX = "fields.travel.booking.airfare[*]";

//Disable edit fields (Spotnana Booking)
const notEditable = {
  actions: [
    {
      operator: "set",
      property: "isEnabled",
      value: false,
    },
    {
      operator: "set",
      property: "isRequired",
      value: false,
    },
  ],
  conditions: [
    {
      operator: ConditionOperator.EQ,
      property: TMC_NAME_PROPERTY,
      value: TMCName.spotnana,
    },
    {
      operator: ConditionOperator.NOTINCLUDES,
      property: "toggles",
      value: "travel.ui.editable",
    },
  ],
  if: LogicalOperator.All,
};

//Disable visibility if field empty
const disableEmptyFields = (propertyField) => ({
  actions: [
    {
      operator: "set",
      property: "isVisible",
      value: false,
    },
  ],
  conditions: [
    {
      operator: ConditionOperator.EQ,
      property: TMC_NAME_PROPERTY,
      value: TMCName.spotnana,
    },
    {
      operator: ConditionOperator.NOTEXISTS,
      property: `${BASE_PREFIX}.${propertyField}`,
      value: true,
    },
    {
      operator: ConditionOperator.NOTINCLUDES,
      property: "toggles",
      value: "travel.ui.editable",
    },
  ],
  if: LogicalOperator.All,
});

//External OOP
export const externalOOP = (propertyName) => ({
  actions: [
    {
      operator: "set",
      property: "isEnabled",
      value: true,
    },
    {
      operator: "set",
      property: "isVisible",
      value: true,
    },
  ],
  conditions: [
    Rule.hasTravelFieldRequired(`fieldsSection.${propertyName}.isRequired`),
    Rule.isExternalBooking(true),
    Rule.hasTMCBookingSource(false),
    Rule.hasL2BookingSource(true),
    {
      operator: ConditionOperator.EQ,
      property: "isOOP",
      value: true,
    },
  ],
  if: LogicalOperator.All,
});

//External CenterCard
export const cardExternalWithData = (propertyField) => ({
  actions: [
    {
      operator: "set",
      property: "isEnabled",
      value: false,
    },
    {
      operator: "set",
      property: "isRequired",
      value: false,
    },
    {
      operator: "set",
      property: "isVisible",
      value: true,
    },
  ],
  conditions: [
    {
      operator: ConditionOperator.NEQ,
      property: TMC_NAME_PROPERTY,
      value: TMCName.spotnana,
    },
    {
      operator: ConditionOperator.EQ,
      property: "isOOP",
      value: false,
    },
    {
      operator: ConditionOperator.EXISTS,
      property: `${BASE_PREFIX}.${propertyField}`.replace(/\*/g, "0"),
      value: true,
    },
    {
      operator: ConditionOperator.NOTINCLUDES,
      property: "toggles",
      value: "travel.ui.editable",
    },
  ],
  if: LogicalOperator.All,
});

export const cardExternalWithoutData = (propertyField) => ({
  actions: [
    {
      operator: "set",
      property: "isEnabled",
      value: false,
    },
    {
      operator: "set",
      property: "isRequired",
      value: false,
    },
    {
      operator: "set",
      property: "isVisible",
      value: false,
    },
  ],
  conditions: [
    {
      operator: ConditionOperator.NEQ,
      property: TMC_NAME_PROPERTY,
      value: TMCName.spotnana,
    },
    {
      operator: ConditionOperator.EQ,
      property: "isOOP",
      value: false,
    },
    {
      operator: ConditionOperator.NOTEXISTS,
      property: `${BASE_PREFIX}.${propertyField}`.replace(/\*/g, "0"),
      value: true,
    },
    {
      operator: ConditionOperator.NOTINCLUDES,
      property: "toggles",
      value: "travel.ui.editable",
    },
  ],
  if: LogicalOperator.All,
});

export const hideIfNotAirfare = {
  conditions: [
    {
      property: "fields.travel.booking.type",
      value: "airfare",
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

export const getAirfareRules = (propertyPref) => {
  return [
    DISABLE_ON_SUBMITTED,
    hasL1AndHasL2NonTravelOrg(BookingType.airfare),
    waitForL2(BookingType.airfare, false),
    ...incompleteTransactionData(BookingType.airfare, false),
    hideIfNotAirfare,
    notEditable,
    disableEmptyFields(propertyPref),
    externalOOP(propertyPref), //*** triggers */
    cardExternalWithData(propertyPref),
    cardExternalWithoutData(propertyPref),
    editable,
    isRequiredExternalOOPTravelOrgAirfare(`${BASE_PREFIX}.${propertyPref}`),
    notRequiredExternalOOPTravelOrgAirfare(`${BASE_PREFIX}.${propertyPref}`),
    notRequiredHasTMCHasDataTravelOrg(`${BASE_PREFIX}.${propertyPref}`),
    notRequiredHasTMCHasNoDataTravelOrg(`${BASE_PREFIX}.${propertyPref}`),
  ];
};
