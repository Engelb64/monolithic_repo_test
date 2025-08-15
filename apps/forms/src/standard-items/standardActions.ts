import { BookingType, CanBeUsedOnType, TMCName, UNSUBMITTED_STATUSES } from "@core/center-sdk";
import { Time, Utils } from "@core/common";
import { ConditionOperator, LogicalOperator } from "@core/rule-builder";

import { FormFieldItemType, Status } from "../Snapshots";
import { FieldUIType, type IAction } from "../Types";
import { waitForL2 } from "./sections/formFieldRules/baseRules";
import { StandardActionUtils as Action, StandardRulesUtils as Rule } from "./utils";

const createdDateTime = Time.now();

const PROJECTABLE_BOOKING = [
  {
    property: "fields.travel.booking.type",
    operator: ConditionOperator.OF,
    value: [BookingType.airfare, BookingType.vehicleRental, BookingType.hotel],
  },
];
const MAIN_TRANSACTION_DATA_FOR_MATCHING_CONDITIONS = [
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
];
const HAS_SPOTNANA_BOOKING = [
  {
    property: "fields.travel.booking.tmc.hasTMC",
    operator: ConditionOperator.EQ,
    value: true,
  },
  {
    property: "fields.travel.booking.tmc.tmcName",
    operator: ConditionOperator.EQ,
    value: TMCName.spotnana,
  },
];
const HAS_NOT_SPOTNANA_BOOKING = [
  {
    property: "fields.travel.booking.tmc.hasTMC",
    operator: ConditionOperator.EQ,
    value: false,
  },
  {
    property: "fields.travel.booking.tmc.tmcName",
    operator: ConditionOperator.NOTEXISTS,
    value: true,
  },
];
const GOOD_ENOUGH_OR_MANUAL_MATCHED_NOT_OOP_CONDITIONS = [
  {
    property: "fields.travel.booking.sourceIDs",
    operator: ConditionOperator.CONTAINSENTRY,
    value: { sourceName: TMCName.spotnana, locked: false },
  },
  {
    property: "fields.travel.booking.sourceIDs",
    operator: ConditionOperator.CONTAINSENTRY,
    value: { sourceName: "level2", locked: true },
  },
  {
    operator: ConditionOperator.EQ,
    property: "isOOP",
    value: false,
  },
  ...PROJECTABLE_BOOKING,
  ...HAS_SPOTNANA_BOOKING,
  ...MAIN_TRANSACTION_DATA_FOR_MATCHING_CONDITIONS,
];
const GOOD_ENOUGH_OR_MANUAL_MATCHED_OOP_CONDITIONS = [
  {
    property: "fields.travel.booking.isUnmanaged",
    operator: ConditionOperator.EQ,
    value: false,
  },
  {
    property: "fields.travel.booking.sourceIDs",
    operator: ConditionOperator.CONTAINSENTRY,
    value: { sourceName: TMCName.spotnana, locked: false },
  },
  {
    operator: ConditionOperator.EQ,
    property: "isOOP",
    value: true,
  },
  ...PROJECTABLE_BOOKING,
  ...HAS_SPOTNANA_BOOKING,
  ...MAIN_TRANSACTION_DATA_FOR_MATCHING_CONDITIONS,
];
const MARKED_AS_EXTERNAL_CONDITIONS_NOT_OOP = [
  {
    property: "fields.travel.booking.isUnmanaged",
    operator: ConditionOperator.EQ,
    value: true,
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
    operator: ConditionOperator.EQ,
    property: "isOOP",
    value: false,
  },
  ...PROJECTABLE_BOOKING,
  {
    property: "fields.travel.booking.tmc.hasTMC",
    operator: ConditionOperator.EQ,
    value: false,
  },
  ...MAIN_TRANSACTION_DATA_FOR_MATCHING_CONDITIONS,
];
const MANUAL_MARKED_AS_EXTERNAL_CONDITIONS_OOP = [
  {
    property: "fields.travel.booking.isUnmanaged",
    operator: ConditionOperator.EQ,
    value: true,
  },
  {
    property: "fields.travel.booking.sourceIDs",
    operator: ConditionOperator.NOTCONTAINSENTRY,
    value: { sourceName: TMCName.spotnana },
  },
  {
    property: "fields.travel.booking.sourceIDs",
    operator: ConditionOperator.CONTAINSENTRY,
    value: { sourceName: "user", locked: true },
  },
  {
    operator: ConditionOperator.EQ,
    property: "isOOP",
    value: true,
  },
  ...PROJECTABLE_BOOKING,
  ...MAIN_TRANSACTION_DATA_FOR_MATCHING_CONDITIONS,
];

const HIDE_ON_SUBMITTED = [
  {
    actions: [
      {
        operator: "set",
        property: "isVisible",
        value: false,
      },
    ],
    conditions: [
      {
        operator: ConditionOperator.NOF,
        property: "status",
        value: UNSUBMITTED_STATUSES,
      },
    ],
    if: "all",
  },
];

/**
 * If lodging is disabled (forms.travel.lodging) don't show "This is a booking option" if lodging is only viable option
 */
const HIDE_IF_MAYBE_LODGING = [
  {
    ID: Utils.newID(),
    actions: [
      {
        operator: "set",
        property: "isVisible",
        value: false,
      },
      {
        operator: "set",
        property: "isEnabled",
        value: false,
      },
    ],
    conditions: [
      Rule.hasFeatureFlagRule("forms.travel.lodging", false),
      {
        property: "fields.travel.booking.type",
        operator: ConditionOperator.OF,
        value: [BookingType.none, BookingType.fee, BookingType.misc],
      },
      {
        property: "fields.travel.booking.allowedTypes",
        operator: ConditionOperator.INCLUDES,
        value: BookingType.hotel,
      },
      // we need to allow if could be a different allowed type
      {
        property: "fields.travel.booking.allowedTypes",
        operator: ConditionOperator.NOTINCLUDES,
        value: BookingType.airfare,
      },
      {
        property: "fields.travel.booking.allowedTypes",
        operator: ConditionOperator.NOTINCLUDES,
        value: BookingType.vehicleRental,
      },
    ],
    if: LogicalOperator.All,
  },
];

export const actionAddBooking: IAction = {
  action: {
    ID: Utils.newID(),
    createdDateTime,
    name: "This is a booking expense",
    description: "This is a booking expense",
    isDeleted: false,
    isUserDefined: false,
    type: FormFieldItemType.ACTION,
    canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
    status: Status.Active,
    uiType: FieldUIType.button,
    property: "action.travel.isBooking",
    definition: {
      type: "http",
      method: "POST",
      service: "expenses",
      path: "/v3.0/{expenseID}/booking",
      pathParams: [{ expenseID: "ID" }],
    },
    definitionParams: ["ID"],
    rules: [
      ...HIDE_IF_MAYBE_LODGING,
      ...HIDE_ON_SUBMITTED,
      {
        ID: Utils.newID(),
        actions: [
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
          {
            operator: "set",
            property: "isEnabled",
            value: true,
          },
        ],
        conditions: [
          Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
          {
            property: "fields.travel.booking.ID",
            operator: ConditionOperator.NOTEXISTS,
            value: true,
          },
        ],
        if: LogicalOperator.All,
      },
      {
        ID: Utils.newID(),
        actions: [
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
          {
            operator: "set",
            property: "isEnabled",
            value: true,
          },
        ],
        conditions: [
          Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
          {
            property: "fields.travel.booking.type",
            operator: ConditionOperator.OF,
            value: [BookingType.none, BookingType.misc],
          },
          {
            operator: ConditionOperator.EQ,
            property: "isOOP",
            value: false,
          },
        ],
        if: LogicalOperator.All,
      },
      {
        ID: Utils.newID(),
        actions: [
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
          {
            operator: "set",
            property: "isEnabled",
            value: true,
          },
        ],
        conditions: [
          Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
          {
            operator: ConditionOperator.EQ,
            property: "isOOP",
            value: true,
          },
          {
            operator: ConditionOperator.EQ,
            property: "fields.travel.isBooking",
            value: false,
          },
        ],
        if: LogicalOperator.All,
      },
    ],
  },
  formFieldItem: {
    name: "General Expense Form",
    type: FormFieldItemType.FORM,
  },
};
export const actionNotBooking: IAction = {
  action: {
    ID: Utils.newID(),
    createdDateTime,
    name: "This is not a booking",
    description: "This is not a booking",
    isDeleted: false,
    isUserDefined: false,
    type: FormFieldItemType.ACTION,
    canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
    status: Status.Active,
    uiType: FieldUIType.button,
    property: "action.travel.isNotBooking",
    definition: {
      type: "http",
      method: "PATCH",
      service: "expenses",
      path: "/v3.0/{expenseID}/booking",
      pathParams: [{ expenseID: "ID" }],
      body: [{ op: "replace", path: "/type", value: BookingType.none }],
    },
    definitionParams: ["ID"],
    rules: [
      // U.C.M.L1.-.-
      {
        ID: "",
        conditions: [
          Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
          Rule.hasBookingTypeOf([BookingType.unknown]),
        ],
        if: LogicalOperator.All,
        actions: [Action.shouldBeVisible(true), Action.shouldBeEnabled(true)],
      },
      ...HIDE_ON_SUBMITTED,
      waitForL2(BookingType.airfare, false),
      // possible matching - !OOP + airfare
      {
        ID: Utils.newID(),
        actions: [
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
          {
            operator: "set",
            property: "isEnabled",
            value: true,
          },
        ],
        conditions: [
          Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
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
            operator: ConditionOperator.EQ,
            value: BookingType.airfare,
          },
          {
            property: "fields.travel.booking.transaction.hasLevel2",
            operator: ConditionOperator.EQ,
            value: true,
          },
        ],
        if: LogicalOperator.All,
      },
      // possible matching - !OOP + car || hotel
      {
        ID: Utils.newID(),
        actions: [
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
          {
            operator: "set",
            property: "isEnabled",
            value: true,
          },
        ],
        conditions: [
          Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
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
            operator: ConditionOperator.OF,
            value: [BookingType.vehicleRental, BookingType.hotel],
          },
        ],
        if: LogicalOperator.All,
      },
      // possible matching - OOP
      {
        ID: Utils.newID(),
        actions: [
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
          {
            operator: "set",
            property: "isEnabled",
            value: true,
          },
        ],
        conditions: [
          Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
          {
            operator: ConditionOperator.EQ,
            property: "isOOP",
            value: true,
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
            operator: ConditionOperator.OF,
            value: [BookingType.vehicleRental, BookingType.hotel, BookingType.airfare],
          },
          ...MAIN_TRANSACTION_DATA_FOR_MATCHING_CONDITIONS,
        ],
        if: LogicalOperator.All,
      },
      // good enough match spotnana booking - !OOP or
      // manually matched spotnana booking - !OOP"
      {
        ID: Utils.newID(),
        actions: [
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
          {
            operator: "set",
            property: "isEnabled",
            value: true,
          },
        ],
        conditions: [
          Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
          ...GOOD_ENOUGH_OR_MANUAL_MATCHED_NOT_OOP_CONDITIONS,
        ],
        if: LogicalOperator.All,
      },
      // good enough match spotnana booking - OOP or
      // manually matched spotnana booking - OOP
      {
        ID: Utils.newID(),
        actions: [
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
          {
            operator: "set",
            property: "isEnabled",
            value: true,
          },
        ],
        conditions: [
          Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
          ...GOOD_ENOUGH_OR_MANUAL_MATCHED_OOP_CONDITIONS,
        ],
        if: LogicalOperator.All,
      },
      // manually or automatically marked as external
      {
        ID: Utils.newID(),
        actions: [
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
          {
            operator: "set",
            property: "isEnabled",
            value: true,
          },
        ],
        conditions: [
          Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
          ...MARKED_AS_EXTERNAL_CONDITIONS_NOT_OOP,
        ],
        if: LogicalOperator.All,
      },
      // manually marked as external OOP
      {
        ID: Utils.newID(),
        actions: [
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
          {
            operator: "set",
            property: "isEnabled",
            value: true,
          },
        ],
        conditions: [
          Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
          ...MANUAL_MARKED_AS_EXTERNAL_CONDITIONS_OOP,
        ],
        if: LogicalOperator.All,
      },
      // airfare L1+L2 - no match - external
      {
        ID: Utils.newID(),
        actions: [
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
          {
            operator: "set",
            property: "isEnabled",
            value: true,
          },
        ],
        conditions: [
          Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
          {
            property: "fields.travel.booking.type",
            operator: ConditionOperator.EQ,
            value: BookingType.airfare,
          },
          {
            property: "fields.travel.booking.isUnmanaged",
            operator: ConditionOperator.EQ,
            value: true,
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
            property: "fields.travel.booking.sourceIDs",
            operator: ConditionOperator.CONTAINSENTRY,
            value: { sourceName: "user", locked: true },
          },
          {
            operator: ConditionOperator.EQ,
            property: "isOOP",
            value: false,
          },
          ...MAIN_TRANSACTION_DATA_FOR_MATCHING_CONDITIONS,
        ],
        if: LogicalOperator.All,
      },
      // no TMC connected - external, aggregator Scenario
      {
        ID: Utils.newID(),
        actions: [
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
          {
            operator: "set",
            property: "isEnabled",
            value: true,
          },
        ],
        conditions: [
          Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
          {
            property: "fields.travel.booking.isUnmanaged",
            operator: ConditionOperator.EQ,
            value: true,
          },
          {
            property: "fields.travel.booking.sourceIDs",
            operator: ConditionOperator.NOTCONTAINSENTRY,
            value: { sourceName: TMCName.spotnana },
          },
          {
            property: "fields.travel.booking.sourceIDs",
            operator: ConditionOperator.NOTCONTAINSENTRY,
            value: { sourceName: "level2" },
          },
          {
            property: "fields.travel.booking.sourceIDs",
            operator: ConditionOperator.CONTAINSENTRY,
            value: { sourceName: "user", locked: true },
          },
          ...PROJECTABLE_BOOKING,
          ...HAS_NOT_SPOTNANA_BOOKING,
        ],
        if: LogicalOperator.All,
      },
      // perfect match spotnana booking, hide action - only !OOP
      {
        ID: Utils.newID(),
        actions: [
          {
            operator: "set",
            property: "isVisible",
            value: false,
          },
          {
            operator: "set",
            property: "isEnabled",
            value: false,
          },
        ],
        conditions: [
          Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
          {
            property: "fields.travel.booking.isUnmanaged",
            operator: ConditionOperator.EQ,
            value: false,
          },
          {
            property: "fields.travel.booking.sourceIDs",
            operator: ConditionOperator.CONTAINSENTRY,
            value: { sourceName: TMCName.spotnana, locked: true },
          },
          {
            property: "fields.travel.booking.sourceIDs",
            operator: ConditionOperator.CONTAINSENTRY,
            value: { sourceName: "level2", locked: true },
          },
          {
            operator: ConditionOperator.EQ,
            property: "isOOP",
            value: false,
          },
          ...PROJECTABLE_BOOKING,
          ...HAS_SPOTNANA_BOOKING,
          ...MAIN_TRANSACTION_DATA_FOR_MATCHING_CONDITIONS,
        ],
        if: LogicalOperator.All,
      },
      // processing data - hide action - only for !OOP + airfare
      {
        ID: Utils.newID(),
        actions: [
          {
            operator: "set",
            property: "isVisible",
            value: false,
          },
          {
            operator: "set",
            property: "isEnabled",
            value: false,
          },
        ],
        conditions: [
          Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
          {
            operator: ConditionOperator.EQ,
            property: "isOOP",
            value: false,
          },
          {
            property: "fields.travel.booking.type",
            operator: ConditionOperator.EQ,
            value: BookingType.airfare,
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
          {
            property: "fields.travel.booking.isUnmanaged",
            operator: ConditionOperator.EQ,
            value: false,
          },
        ],
        if: LogicalOperator.All,
      },
      // no TMC connected - sourceID user - bookingType none
      {
        ID: Utils.newID(),
        actions: [
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
          {
            operator: "set",
            property: "isEnabled",
            value: true,
          },
        ],
        conditions: [
          Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
          {
            property: "fields.travel.booking.isUnmanaged",
            operator: ConditionOperator.EQ,
            value: false,
          },
          {
            property: "fields.travel.booking.sourceIDs",
            operator: ConditionOperator.NOTCONTAINSENTRY,
            value: { sourceName: TMCName.spotnana },
          },
          {
            property: "fields.travel.booking.sourceIDs",
            operator: ConditionOperator.NOTCONTAINSENTRY,
            value: { sourceName: "level2" },
          },
          {
            property: "fields.travel.booking.sourceIDs",
            operator: ConditionOperator.CONTAINSENTRY,
            value: { sourceName: "user", locked: true },
          },
          {
            property: "fields.travel.booking.type",
            operator: ConditionOperator.OF,
            value: [
              BookingType.none,
              BookingType.airfare,
              BookingType.vehicleRental,
              BookingType.hotel,
            ],
          },
          ...HAS_NOT_SPOTNANA_BOOKING,
        ],
        if: LogicalOperator.All,
      },
    ],
  },
  formFieldItem: {
    name: "Trip Details",
    type: FormFieldItemType.SECTION,
  },
};
export const actionDifferentBooking: IAction = {
  action: {
    ID: Utils.newID(),
    createdDateTime,
    name: "Choose a different booking",
    description: "Choose a different booking",
    isDeleted: false,
    isUserDefined: false,
    isCenterManaged: false,
    type: FormFieldItemType.ACTION,
    canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
    status: Status.Active,
    uiType: FieldUIType.button,
    property: "action.travel.isTMC",
    definition: {
      type: "http",
      method: "PATCH",
      service: "expenses",
      path: "/v3.0/{expenseID}/booking",
      pathParams: [{ expenseID: "ID" }],
      body: [{ op: "replace", path: "/isUnmanaged", value: false }],
    },
    definitionParams: ["ID"],
    rules: [
      ...HIDE_ON_SUBMITTED,
      waitForL2(BookingType.airfare, false),
      // good enough match spotnana booking - !OOP or
      // manually matched spotnana booking - !OOP"
      {
        ID: Utils.newID(),
        actions: [
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
          {
            operator: "set",
            property: "isEnabled",
            value: true,
          },
        ],
        conditions: [
          Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
          ...GOOD_ENOUGH_OR_MANUAL_MATCHED_NOT_OOP_CONDITIONS,
        ],
        if: LogicalOperator.All,
      },
      // good enough match spotnana booking - OOP or
      // manually matched spotnana booking - OOP
      {
        ID: Utils.newID(),
        actions: [
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
          {
            operator: "set",
            property: "isEnabled",
            value: true,
          },
        ],
        conditions: [
          Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
          ...GOOD_ENOUGH_OR_MANUAL_MATCHED_OOP_CONDITIONS,
        ],
        if: LogicalOperator.All,
      },
      // manually marked as external !OOP
      {
        ID: Utils.newID(),
        actions: [
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
          {
            operator: "set",
            property: "isEnabled",
            value: true,
          },
        ],
        conditions: [
          Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
          ...MARKED_AS_EXTERNAL_CONDITIONS_NOT_OOP,
        ],
        if: LogicalOperator.All,
      },
      // manually marked as external OOP
      {
        ID: Utils.newID(),
        actions: [
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
          {
            operator: "set",
            property: "isEnabled",
            value: true,
          },
        ],
        conditions: [
          Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
          ...MANUAL_MARKED_AS_EXTERNAL_CONDITIONS_OOP,
        ],
        if: LogicalOperator.All,
      },
    ],
  },
  formFieldItem: {
    name: "Trip Details",
    type: FormFieldItemType.SECTION,
  },
};
export const actionExternalBooking: IAction = {
  action: {
    ID: Utils.newID(),
    createdDateTime,
    name: "Change to external",
    description: "Change to external",
    isDeleted: false,
    isUserDefined: false,
    isCenterManaged: false,
    type: FormFieldItemType.ACTION,
    canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
    status: Status.Active,
    uiType: FieldUIType.button,
    property: "action.travel.isUnmanaged",
    definition: {
      type: "http",
      method: "PATCH",
      service: "expenses",
      path: "/v3.0/{expenseID}/booking",
      pathParams: [{ expenseID: "ID" }],
      body: [{ op: "replace", path: "/isUnmanaged", value: true }],
    },
    definitionParams: ["ID"],
    rules: [
      ...HIDE_ON_SUBMITTED,
      waitForL2(BookingType.airfare, false),
      // good enough match spotnana booking - !OOP or
      // manually matched spotnana booking - !OOP"
      {
        ID: Utils.newID(),
        actions: [
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
          {
            operator: "set",
            property: "isEnabled",
            value: true,
          },
        ],
        conditions: [
          Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
          ...GOOD_ENOUGH_OR_MANUAL_MATCHED_NOT_OOP_CONDITIONS,
        ],
        if: LogicalOperator.All,
      },
      // good enough match spotnana booking - OOP or
      // manually matched spotnana booking - OOP
      {
        ID: Utils.newID(),
        actions: [
          {
            operator: "set",
            property: "isVisible",
            value: true,
          },
          {
            operator: "set",
            property: "isEnabled",
            value: true,
          },
        ],
        conditions: [
          Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
          ...GOOD_ENOUGH_OR_MANUAL_MATCHED_OOP_CONDITIONS,
        ],
        if: LogicalOperator.All,
      },
    ],
  },
  formFieldItem: {
    name: "Trip Details",
    type: FormFieldItemType.SECTION,
  },
};

export const standardActions: IAction[] = [
  actionAddBooking,
  actionNotBooking,
  actionDifferentBooking,
  actionExternalBooking,
];
