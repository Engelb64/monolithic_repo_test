import { isEqual } from "lodash";

import { BookingType, TMCName, UNSUBMITTED_STATUSES } from "@core/center-sdk";
import { Utils } from "@core/common";
import { ConditionOperator, LogicalOperator } from "@core/rule-builder";

import { StandardActionUtils as Action, StandardRulesUtils as Rule } from "../../utils";

export const TMC_NAME_PROPERTY = "fields.travel.booking.tmc.tmcName";

//Set field editable
export const editable = {
  actions: [
    {
      operator: "set",
      property: "isEnabled",
      value: true,
    },
  ],
  conditions: [
    {
      operator: ConditionOperator.INCLUDES,
      property: "toggles",
      value: "travel.ui.editable",
    },
  ],
  if: LogicalOperator.All,
};

export const waitForL2 = (
  bookingType: BookingType,
  isVisible = true,
  status = UNSUBMITTED_STATUSES,
) => ({
  ID: Utils.newID(),
  conditions: [
    {
      operator: ConditionOperator.INCLUDES,
      property: "toggles",
      value: "forms.travel.bookingMatching",
    },
    {
      property: "status",
      operator: ConditionOperator.OF,
      value: status,
    },
    {
      operator: ConditionOperator.EQ,
      property: "isOOP",
      value: false,
    },
    {
      property: "fields.travel.booking.type",
      operator: ConditionOperator.EQ,
      value: bookingType,
    },
    {
      property: "fields.travel.booking.sourceIDs",
      operator: ConditionOperator.NOTCONTAINSENTRY,
      value: { sourceName: TMCName.spotnana },
    },
    {
      property: "fields.travel.booking.transaction.hasLevel2",
      operator: ConditionOperator.EQ,
      value: false,
    },
  ],
  if: LogicalOperator.All,
  actions: [
    {
      property: "isVisible",
      value: isVisible,
      operator: "set",
    },
  ],
});

export const incompleteOOPTransaction = (isVisible = true) => ({
  // if forms.travel.bookingMatching && isOOP && (!hasTMCBookingSource && hasFullTransactionDetails && !external)
  ID: Utils.newID(),
  conditions: [
    Rule.hasFeatureFlagRule("forms.travel.bookingMatching", true),
    Rule.hasStatusOf(UNSUBMITTED_STATUSES, true),
    Rule.isOOP(true),
    Rule.hasTMCBookingSource(false),
    {
      property: "fields.travel.booking.isUnmanaged",
      operator: ConditionOperator.EQ,
      value: false,
    },
    {
      property: "amount",
      operator: ConditionOperator.GT,
      value: 0,
    },
    {
      property: "merchant.name",
      operator: ConditionOperator.EXISTS,
      value: true,
    },
    {
      property: "dateTime",
      operator: ConditionOperator.EXISTS,
      value: true,
    },
    Rule.hasBookingTypeNotOf([BookingType.none]),
    Rule.hasTravelRelatedMerchant(true),
  ],
  if: LogicalOperator.All,
  actions: [
    {
      operator: "set",
      property: "isVisible",
      value: isVisible,
    },
  ],
});

export const incompleteTransaction = (bookingType: BookingType, isVisible = true) => {
  // show if !isOOP && (!hasTMCBookingSource && !external ) -- verify hasLevel2 by bookingType
  const rule = {
    ID: Utils.newID(),
    conditions: [
      {
        operator: ConditionOperator.INCLUDES,
        property: "toggles",
        value: "forms.travel.bookingMatching",
      },
      {
        property: "status",
        operator: ConditionOperator.OF,
        value: UNSUBMITTED_STATUSES,
      },
      {
        operator: ConditionOperator.EQ,
        property: "isOOP",
        value: false,
      },
      {
        property: "fields.travel.booking.sourceIDs",
        operator: ConditionOperator.NOTCONTAINSENTRY,
        value: { sourceName: TMCName.spotnana },
      },
      {
        property: "fields.travel.booking.isUnmanaged",
        operator: ConditionOperator.EQ,
        value: false,
      },
      {
        property: "fields.travel.booking.type",
        value: bookingType,
        operator: ConditionOperator.EQ,
      },
    ],
    if: LogicalOperator.All,
    actions: [
      {
        operator: "set",
        property: "isVisible",
        value: isVisible,
      },
    ],
  };
  if (isEqual(bookingType, BookingType.airfare)) {
    rule.conditions.push({
      property: "fields.travel.booking.transaction.hasLevel2",
      operator: ConditionOperator.EQ,
      value: true,
    });
  }
  return rule;
};

export const hasL1AndHasL2NonTravelOrg = (bookingType) => ({
  // Do we use this for Spotnana org too?
  actions: [
    {
      property: "isEnabled",
      operator: "set",
      value: false, //!!(bookingType !== BookingType.hotel),
    },
    {
      operator: "set",
      property: "isRequired",
      value: false,
    },
    {
      property: "isVisible",
      operator: "set",
      value: !!(bookingType !== BookingType.hotel),
    },
  ],
  conditions: [
    {
      operator: ConditionOperator.NOTINCLUDES,
      property: "toggles",
      value: "forms.travel.bookingMatching",
    },
    {
      operator: ConditionOperator.NOTINCLUDES,
      property: "toggles",
      value: "forms.travel.bookingMatching",
    },
    {
      property: "fields.travel.booking.type",
      operator: ConditionOperator.OF,
      value: [BookingType.airfare, BookingType.vehicleRental, BookingType.hotel],
    },
    {
      property: "fields.travel.booking.transaction.hasLevel2",
      operator: ConditionOperator.EQ,
      value: true,
    },
    {
      property: "fields.travel.booking.tmc.hasTMC",
      operator: ConditionOperator.EQ,
      value: false,
    },
  ],
  if: LogicalOperator.All,
});

export const hasL1AndHasTMCRuleNonTravel = (fieldType) => {
  return {
    actions: [
      {
        property: "isEnabled",
        operator: "set",
        value: !!(fieldType === "section"),
      },
      {
        operator: "set",
        property: "isRequired",
        value: false,
      },
      {
        property: "isVisible",
        operator: "set",
        value: true,
      },
    ],
    conditions: [
      {
        operator: ConditionOperator.NOTINCLUDES,
        property: "toggles",
        value: "forms.travel.bookingMatching",
      },
      {
        property: "fields.travel.booking.type",
        operator: ConditionOperator.OF,
        value: [BookingType.airfare, BookingType.vehicleRental, BookingType.hotel],
      },
      {
        property: "fields.travel.booking.transaction.hasLevel2",
        operator: ConditionOperator.EQ,
        value: true,
      },
      {
        property: "fields.travel.booking.tmc.hasTMC",
        operator: ConditionOperator.EQ,
        value: true,
      },
    ],
    if: LogicalOperator.All,
  };
};
export const l1OnlyForNonTravelOrg = {
  actions: [
    {
      property: "isEnabled",
      operator: "set",
      value: false,
    },
    {
      operator: "set",
      property: "isRequired",
      value: false,
    },
    {
      property: "isVisible",
      operator: "set",
      value: true,
    },
  ],
  conditions: [
    {
      operator: ConditionOperator.NOTINCLUDES,
      property: "toggles",
      value: "forms.travel.bookingMatching",
    },
    {
      property: "fields.travel.booking.type",
      operator: ConditionOperator.OF,
      value: [BookingType.airfare, BookingType.vehicleRental, BookingType.hotel],
    },
    {
      property: "fields.travel.booking.sourceIDs",
      operator: ConditionOperator.NOTCONTAINSENTRY,
      value: { sourceName: TMCName.spotnana },
    },
    {
      property: "fields.travel.booking.sourceIDs",
      operator: ConditionOperator.CONTAINSENTRY,
      value: { sourceName: "level2", locked: true },
    },
    {
      property: "fields.travel.booking.tmc.hasTMC",
      operator: ConditionOperator.EQ,
      value: false,
    },
    {
      property: "fields.travel.booking.transaction.hasLevel2",
      operator: ConditionOperator.EQ,
      value: false,
    },
    {
      property: "fields.travel.booking.isUnmanaged",
      operator: ConditionOperator.EQ,
      value: false,
    },
  ],
  if: LogicalOperator.All,
};

export const incompleteTransactionData = (bookingType: BookingType, isVisible = true) => [
  incompleteOOPTransaction(isVisible),
  incompleteTransaction(bookingType, isVisible),
];

export const DISABLE_ON_SUBMITTED = {
  actions: [
    {
      property: "isEnabled",
      operator: "set",
      value: false,
    },
    {
      property: "isRequired",
      operator: "set",
      value: false,
    },
  ],
  conditions: [
    {
      property: "status",
      operator: ConditionOperator.NOF,
      value: UNSUBMITTED_STATUSES,
    },
  ],
  if: LogicalOperator.All,
};

// Rules below are only applicable for travelOrgs -- or orgs w/ TMC integration

export const TMC_ORG_L1 = {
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
    {
      operator: ConditionOperator.NEQ,
      property: "isOOP",
      value: true,
    },
    Rule.hasTMCBookingSource(false),
    Rule.hasL2BookingSource(false),
    {
      operator: ConditionOperator.NEQ,
      property: TMC_NAME_PROPERTY,
      value: TMCName.spotnana,
    },
    Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
  ],
  if: LogicalOperator.All,
};

export const TMC_ORG_L1_L2 = {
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
    {
      operator: ConditionOperator.NEQ,
      property: "isOOP",
      value: true,
    },
    Rule.hasTMCBookingSource(false),
    Rule.hasL2BookingSource(true),
    {
      operator: ConditionOperator.NEQ,
      property: TMC_NAME_PROPERTY,
      value: TMCName.spotnana,
    },
    Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
  ],
  if: LogicalOperator.All,
};

/**
 * Applicable for external bookings without L2 (card or OOP)
 * when the field isRequired=true, make it editable
 * @param propertyName
 */
export const isRequiredHasL1ExternalTravelOrg = (propertyName) => ({
  actions: [Action.shouldBeVisible(true), Action.shouldBeEnabled(true)],
  conditions: [
    Rule.hasTravelFieldRequired(`fieldsSection.${propertyName}.isRequired`),
    Rule.isExternalBooking(true),
    Rule.hasTMCBookingSource(false),
    Rule.hasL2BookingSource(false),
  ],
  if: LogicalOperator.All,
});

/**
 * Applicable for external bookings without L2 (card or OOP)
 * when the field isRequired=false, make it hidden
 * @param propertyName
 */
export const notRequiredHasL1ExternalTravelOrg = (propertyName) => ({
  actions: [Action.shouldBeVisible(false), Action.shouldBeEnabled(false)],
  conditions: [
    Rule.hasTravelFieldRequired(`fieldsSection.${propertyName}.isRequired`, false),
    Rule.isExternalBooking(true),
    Rule.hasTMCBookingSource(false),
    Rule.hasL2BookingSource(false),
  ],
  if: LogicalOperator.All,
});

/**
 * Applicable for external bookings with L2 (card only)
 * when the field isRequired=true, make it editable
 * @param propertyName
 */
export const isRequiredHasL1L2ExternalTravelOrg = (propertyName) => ({
  actions: [Action.shouldBeVisible(true), Action.shouldBeEnabled(true)],
  conditions: [
    Rule.hasTravelFieldRequired(`fieldsSection.${propertyName}.isRequired`),
    Rule.isExternalBooking(true),
    Rule.hasTMCBookingSource(false),
    Rule.hasL2BookingSource(true),
  ],
  if: LogicalOperator.All,
});

/**
 * Applicable for external bookings with L2 (card only)
 * when the field isRequired=false, make it read-only
 * @param propertyName
 */
export const notRequiredHasL1L2ExternalTravelOrgHasNoData = (propertyName) => ({
  actions: [Action.shouldBeVisible(false), Action.shouldBeEnabled(false)],
  conditions: [
    Rule.hasTravelFieldRequired(`fieldsSection.${propertyName}.isRequired`, false),
    Rule.isExternalBooking(true),
    Rule.hasTMCBookingSource(false),
    Rule.hasL2BookingSource(true),
    Rule.hasValueInField(propertyName, false),
  ],
  if: LogicalOperator.All,
});

/**
 * Applicable for external bookings with L2 (card only)
 * when the field isRequired=false, make it read-only
 * @param propertyName
 */
export const notRequiredHasL1L2ExternalTravelOrgHasData = (propertyName) => ({
  actions: [Action.shouldBeVisible(true), Action.shouldBeEnabled(false)],
  conditions: [
    Rule.hasTravelFieldRequired(`fieldsSection.${propertyName}.isRequired`, false),
    Rule.isExternalBooking(true),
    Rule.hasTMCBookingSource(false),
    Rule.hasL2BookingSource(true),
    Rule.hasValueInField(propertyName),
  ],
  if: LogicalOperator.All,
});

/**
 * Applicable for hotel external bookings with L2 (card only)
 * when there's no TMC data and isRequired=false, make it hidden
 * @param propertyName
 */
export const notRequiredHasL1L2ExternalTravelOrgHasDataHotel = (propertyName) => ({
  actions: [Action.shouldBeVisible(false), Action.shouldBeEnabled(false)],
  conditions: [
    Rule.hasTravelFieldRequired(`fieldsSection.${propertyName}.isRequired`, false),
    Rule.isExternalBooking(true),
    Rule.hasTMCBookingSource(false),
    Rule.hasL2BookingSource(true),
  ],
  if: LogicalOperator.All,
});

/**
 * Applicable for car rental and hotel external bookings with L2 (card or OOP)
 * when there's TMC data and isRequired=true, make it editable
 * @param propertyName
 */
export const isRequiredHasTMCTravelOrg = (propertyName) => ({
  actions: [Action.shouldBeVisible(true), Action.shouldBeEnabled(true)],
  conditions: [
    Rule.hasTravelFieldRequired(`fieldsSection.${propertyName}.isRequired`),
    Rule.hasTMCBookingSource(true),
  ],
  if: LogicalOperator.All,
});

/**
 * Applicable for TMC bookings w or w/o L2 (card or OOP)
 * when there's TMC data and isRequired=false, make it read-only if data exists
 * @param propertyName
 */
export const notRequiredHasTMCHasDataTravelOrg = (propertyName) => ({
  actions: [Action.shouldBeVisible(true), Action.shouldBeEnabled(false)],
  conditions: [
    Rule.hasTravelFieldRequired(`fieldsSection.${propertyName}.isRequired`, false),
    Rule.hasTMCBookingSource(true),
    Rule.hasValueInField(propertyName),
  ],
  if: LogicalOperator.All,
});

/**
 * Applicable for TMC bookings w or w/o L2 (card or OOP)
 * when there's TMC data and isRequired=false, make it hidden if there's no data
 * @param propertyName
 */
export const notRequiredHasTMCHasNoDataTravelOrg = (propertyName) => ({
  actions: [Action.shouldBeVisible(false), Action.shouldBeEnabled(false)],
  conditions: [
    Rule.hasTravelFieldRequired(`fieldsSection.${propertyName}.isRequired`, false),
    Rule.hasTMCBookingSource(true),
    Rule.hasValueInField(propertyName, false),
  ],
  if: LogicalOperator.All,
});

//???
export const isRequiredExternalOOPTravelOrgAirfare = (propertyName) => ({
  actions: [Action.shouldBeVisible(true), Action.shouldBeEnabled(true)],
  conditions: [
    Rule.hasTravelFieldRequired(`fieldsSection.${propertyName}.isRequired`),
    Rule.isExternalBooking(true),
  ],
  if: LogicalOperator.All,
});

/**
 * Applicable for airfare bookings w/o L2 nor TMC (OOP)
 * when there's TMC data and isRequired=false, make it read-only
 * @param propertyName
 */
export const notRequiredExternalOOPTravelOrgAirfare = (propertyName) => ({
  actions: [Action.shouldBeVisible(false), Action.shouldBeEnabled(false)],
  conditions: [
    Rule.hasTravelFieldRequired(`fieldsSection.${propertyName}.isRequired`, false),
    Rule.hasTMCBookingSource(false),
    Rule.hasL2BookingSource(false),
    Rule.isOOP(true),
    Rule.isExternalBooking(true),
  ],
  if: LogicalOperator.All,
});

/**
 * Applicable for TMC bookings and only for if property is
 * 'fields.travel.booking.vehicleRental[*].renterName' or	'fields.travel.booking.vehicleRental[*].rentalAgreementNumber'
 * Even if the field isRequired=true, make it read-only because we trust the data is accurate
 * @param propertyName
 */
export const isRequiredHasTMCTravelOrgCarRentalHasData = (propertyName) => ({
  actions: [
    Action.shouldBeVisible(true),
    Action.shouldBeEnabled(false),
    Action.shouldBeRequired(false),
  ],
  conditions: [
    Rule.hasTravelFieldRequired(`fieldsSection.${propertyName}.isRequired`),
    Rule.hasTMCBookingSource(true),
    Rule.hasValueInField(propertyName),
  ],
  if: LogicalOperator.All,
});

/**
 * Applicable for TMC bookings with L2 (card / OOP) and only for if property
 * 'fields.travel.booking.vehicleRental[*].renterName' or	'fields.travel.booking.vehicleRental[*].rentalAgreementNumber'
 * These are special fields because these 2 properties can come from L2
 * When the field isRequired=false, make it read-only nonetheless
 * @param propertyName
 */
export const notRequiredHasTMCHasDataTravelOrgSpecialField = (propertyName) => ({
  actions: [
    Action.shouldBeVisible(true),
    Action.shouldBeEnabled(false),
    Action.shouldBeRequired(false),
  ],
  conditions: [
    Rule.hasTravelFieldRequired(`fieldsSection.${propertyName}.isRequired`, false),
    Rule.hasTMCBookingSource(true),
    Rule.hasValueInField(propertyName),
  ],
  if: LogicalOperator.All,
});

/**
 * Applicable for external bookings with L2 (card only) and only for if property
 * 'fields.travel.booking.vehicleRental[*].renterName' or	'fields.travel.booking.vehicleRental[*].rentalAgreementNumber'
 * These are special fields because these 2 properties can come from L2
 * When the field isRequired=true, make it read-only, not editable
 * @param propertyName
 */
export const isRequiredHasL1L2ExternalTravelOrgSpecial = (propertyName) => ({
  actions: [
    Action.shouldBeVisible(true),
    Action.shouldBeEnabled(false),
    Action.shouldBeRequired(false),
  ],
  conditions: [
    Rule.hasTravelFieldRequired(`fieldsSection.${propertyName}.isRequired`),
    Rule.isExternalBooking(true),
    Rule.hasTMCBookingSource(false),
    Rule.hasL2BookingSource(true),
  ],
  if: LogicalOperator.All,
});

// /**
//  * Applicable for external bookings with L2 data (card only) and only for if property
//  * 'fields.travel.booking.vehicleRental[*].renterName' or	'fields.travel.booking.vehicleRental[*].rentalAgreementNumber'
//  * These are special fields because these 2 properties can come from L2
//  * When the field isRequired=true, make it read-only, not editable
//  * @param propertyName
//  */
// export const notRequired_hasL2_travelOrg_specialField = (propertyName) => ({
// 	actions: [Action.shouldBeVisible(true), Action.shouldBeEnabled(false), Action.shouldBeRequired(false)],
// 	conditions: [
// 		Rule.hasTravelFieldRequired(`fieldsSection.${propertyName}.isRequired`, false),
// 		Rule.isExternalBooking(true),
// 		Rule.hasTMCBookingSource(false),
// 		Rule.hasL2BookingSource(true),
// 		Rule.hasValueInField(propertyName),
// 	],
// 	if: LogicalOperator.All,
// });
