import { BookingType } from "@core/center-sdk";
import { ConditionOperator, LogicalOperator, PaymentType } from "@core/rule-builder";

import { CanBeUsedOnType, FormFieldItemType, Status } from "../Snapshots";
import { actionAddBooking } from "./standardActions";
import { StandardActionUtils as Action, StandardRulesUtils as Rule } from "./utils";

export const generalExpenseForm = {
  lockedFields: [
    "dateTime",
    "merchant.name",
    "isPersonal",
    "expenseTypeID",
    "costCenterID",
    "amount",
    "paymentType",
    "fields.forex.originatingCurrency.name",
    "fields.forex.originatingCurrency.amountRaw",
    "fields.mileage.route",
    "fields.mileage.isRoundTrip",
    "fields.mileage.distance",
    "fields.mileage.distanceUnits",
    "fields.mileage.distanceMode",
    "fields.mileage.reimbursementRate",
    "receipt",
  ],
  isDeleted: false,
  name: "General Expense Form",
  description: "If expense does not trigger any other form, then use this form",
  isUserDefined: false,
  formSelectionConditions: null,
  fields: [
    {
      name: "OOP Transaction Details",
      isInline: false,
      isRequired: false,
      isVisible: false,
      isEnabled: false,
      rules: [
        {
          if: LogicalOperator.All,
          actions: [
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
            {
              operator: "set",
              property: "isEnabled",
              value: false,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "isASplit",
              value: true,
            },
          ],
        },
        {
          if: LogicalOperator.All,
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
            {
              operator: "set",
              property: "isRequired",
              value: true,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "isOOP",
              value: true,
            },
          ],
        },
      ],
    },
    {
      name: "Transaction Details",
      isInline: false,
      isRequired: false,
      isVisible: false,
      isEnabled: false,
      rules: [
        {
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
            {
              operator: ConditionOperator.EXISTS,
              property: "fields.forex.originatingCurrency.amountRaw",
              value: true,
            },
            {
              operator: ConditionOperator.EQ,
              property: "paymentType",
              value: PaymentType.Card,
            },
            {
              operator: ConditionOperator.EQ,
              property: "isASplit",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      name: "Trip Details",
      isInline: false,
      isRequired: true,
      isVisible: true,
      isEnabled: false,
      rules: [
        // *.C.M.L1.L2.S
        {
          ID: "",
          conditions: [
            Rule.hasFeatureFlagRule("forms.travel.bookingMatching", false),
            Rule.hasL2BookingSource(true),
            Rule.hasTMCBookingSource(true),
            Rule.hasBookingTypeOf([
              BookingType.airfare,
              BookingType.vehicleRental,
              BookingType.hotel,
            ]),
          ],
          if: LogicalOperator.All,
          actions: [Action.shouldBeVisible(true), Action.shouldBeEnabled(true)],
        },
        // *.C.M.L1.-.S
        {
          ID: "",
          conditions: [
            Rule.hasFeatureFlagRule("forms.travel.bookingMatching", false),
            Rule.hasL2BookingSource(false),
            Rule.hasTMCBookingSource(true),
            Rule.hasBookingTypeOf([
              BookingType.airfare,
              BookingType.vehicleRental,
              BookingType.hotel,
            ]),
          ],
          if: LogicalOperator.All,
          actions: [Action.shouldBeVisible(true), Action.shouldBeEnabled(true)],
        },
        // A.C.M.L1.L1.- & V.C.M.L1.L1.-: airfare, car rental, BUT NOT HOTEL
        {
          ID: "",
          conditions: [
            Rule.hasFeatureFlagRule("forms.travel.bookingMatching", false),
            Rule.hasL2BookingSource(true),
            Rule.hasTMCBookingSource(false),
            Rule.hasBookingTypeOf([BookingType.airfare, BookingType.vehicleRental]),
          ],
          if: LogicalOperator.All,
          actions: [Action.shouldBeVisible(true), Action.shouldBeEnabled(true)],
        },
        // *.C.M.L1.-.-: airfare, car rental, hotel external booking; non-travel org
        {
          ID: "",
          conditions: [
            Rule.hasFeatureFlagRule("forms.travel.bookingMatching", false),
            Rule.hasL2BookingSource(false),
            Rule.hasTMCBookingSource(false),
            Rule.hasBookingTypeOf([
              BookingType.airfare,
              BookingType.vehicleRental,
              BookingType.hotel,
            ]),
          ],
          if: LogicalOperator.All,
          actions: [Action.shouldBeVisible(false), Action.shouldBeEnabled(false)],
        },
        // U.C.M.L1.-.-: unknown
        {
          ID: "",
          conditions: [
            Rule.hasFeatureFlagRule("forms.travel.bookingMatching", false),
            Rule.hasBookingTypeOf([BookingType.unknown]),
          ],
          if: LogicalOperator.All,
          actions: [Action.shouldBeVisible(false), Action.shouldBeEnabled(false)],
        },
        // Excludes section on split entities
        {
          if: LogicalOperator.All,
          actions: [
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
            {
              operator: "set",
              property: "isEnabled",
              value: false,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "isASplit",
              value: true,
            },
          ],
        },
        // OOP travel-related scenarios
        {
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
            {
              operator: ConditionOperator.EQ,
              property: "fields.travel.isBooking",
              value: true,
            },
            {
              operator: ConditionOperator.EQ,
              property: "isOOP",
              value: true,
            },
          ],
          if: LogicalOperator.All,
        },
        // hide if !isBooking + OOP
        {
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
            {
              operator: ConditionOperator.EQ,
              property: "fields.travel.isBooking",
              value: false,
            },
            {
              operator: ConditionOperator.EQ,
              property: "isOOP",
              value: true,
            },
          ],
          if: LogicalOperator.All,
        },
        // edge case scenario when an org churns out or when we turn off feature flag suddenly
        // hide if isBooking but has no feature flag, and has no TMC / Spotnana source
        {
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
            {
              operator: ConditionOperator.EQ,
              property: "fields.travel.isBooking",
              value: true,
            },
            Rule.hasBookingTypeNotOf([
              BookingType.airfare,
              BookingType.vehicleRental,
              BookingType.hotel,
            ]),
            Rule.hasFeatureFlagRule("forms.travel.bookingMatching", false),
            Rule.hasTMCBookingSource(false),
          ],
          if: LogicalOperator.All,
        },
        // edge case scenario when an org churns out or when we turn off feature flag suddenly
        // hide if isBooking but has no feature flag, and has no level 2 data
        {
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
            {
              operator: ConditionOperator.EQ,
              property: "fields.travel.isBooking",
              value: true,
            },
            Rule.hasBookingTypeNotOf([
              BookingType.airfare,
              BookingType.vehicleRental,
              BookingType.hotel,
            ]),
            Rule.hasFeatureFlagRule("forms.travel.bookingMatching", false),
            Rule.hasL2BookingSource(false),
          ],
          if: LogicalOperator.All,
        },
        // if user-inputted isBooking
        {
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
            {
              operator: ConditionOperator.EQ,
              property: "fields.travel.isBooking",
              value: true,
            },
            Rule.hasFeatureFlagRule("forms.travel.bookingMatching"),
            // {
            // 	operator: ConditionOperator.EQ,
            // 	property: 'isOOP',
            // 	value: true,
            // },
          ],
          if: LogicalOperator.All,
        },
        // // majority of the scenarios is under this
        // // if booking type not of none, and not OOP
        {
          if: LogicalOperator.All,
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: "forms.travel.bookingDetails",
            },
            {
              property: "fields.travel.booking.type",
              operator: ConditionOperator.NEQ,
              value: "none",
            },
            {
              operator: ConditionOperator.NEQ,
              property: "isOOP",
              value: true,
            },
          ],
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
        },
        // isTrip=true
        {
          if: LogicalOperator.All,
          conditions: [
            {
              property: "fields.travel.isTrip",
              value: false,
              operator: ConditionOperator.NEQ,
            },
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: "forms.travel.tripContext",
            },
          ],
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
        },
        // travelOrg scenarios / trip context
        {
          if: LogicalOperator.All,
          conditions: [
            // isTrip field should still be available inside the Trip Context, but will just be rendered outside of the section in web
            {
              property: "fields.travel.booking.type",
              value: "none",
              operator: ConditionOperator.NEQ,
            },
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: "forms.travel.tripContext",
            },
            {
              operator: ConditionOperator.NEQ,
              property: "isOOP",
              value: true,
            },
          ],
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
        },
        // tripContextProdlike scenarios - https://centerid.atlassian.net/wiki/spaces/tsidcloud/pages/225509384/E2E+tests
        {
          if: LogicalOperator.All,
          conditions: [
            {
              property: "fields.travel.booking.ID",
              operator: ConditionOperator.EXISTS,
              value: true,
            },
          ],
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
        },
      ],
    },
    {
      property: "isPersonal",
      decorations: {
        name: "Mark as personal",
      },
      isRequired: false,
      isVisible: false,
      isEnabled: true,
      rules: [
        {
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "isOOP",
              value: false,
            },
            {
              operator: ConditionOperator.EQ,
              property: "hasSplits",
              value: false,
            },
          ],
          if: LogicalOperator.All,
        },
        {
          actions: [
            {
              operator: "set",
              property: "isVisible",
              value: true,
            },
            {
              operator: "set",
              property: "name",
              value: "Mark as non-reimbursable",
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "isOOP",
              value: true,
            },
            {
              operator: ConditionOperator.EQ,
              property: "isASplit",
              value: true,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      property: "expenseTypeID",
      isRequired: true,
      isVisible: true,
      isEnabled: true,
    },
    {
      property: "costCenterID",
      isRequired: true,
      isVisible: true,
      isEnabled: true,
    },
    {
      property: "purpose",
      isRequired: true,
      isVisible: true,
      isEnabled: true,
    },
    {
      property: "receipt",
      isRequired: false,
      isVisible: true,
      isEnabled: true,
      isRuleManagementAllowedWhenLocked: true,
    },
    {
      property: "notes",
      isRequired: false,
      isVisible: true,
      isEnabled: true,
    },
    {
      property: "amount",
      isRequired: true,
      isVisible: false,
      isEnabled: false,
      rules: [
        {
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
            {
              operator: ConditionOperator.NOTEXISTS,
              property: "fields.forex.originatingCurrency.amountRaw",
              value: true,
            },
            {
              operator: ConditionOperator.EQ,
              property: "isASplit",
              value: true,
            },
          ],
          if: LogicalOperator.All,
        },
        {
          actions: [
            {
              operator: "set",
              property: "name",
              value: "Split amount",
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "isASplit",
              value: true,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      property: "fields.forex.originatingCurrency.amountRaw",
      decorations: {
        name: "Amount",
      },
      isRequired: false,
      isVisible: false,
      isEnabled: false,
      rules: [
        {
          actions: [
            {
              operator: "set",
              property: "isRequired",
              value: true,
            },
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
            {
              operator: ConditionOperator.EQ,
              property: "isASplit",
              value: true,
            },
            {
              operator: ConditionOperator.EXISTS,
              property: "fields.forex.originatingCurrency.amountRaw",
              value: true,
            },
            {
              operator: ConditionOperator.EQ,
              property: "isOOP",
              value: true,
            },
          ],
          if: LogicalOperator.All,
        },
        {
          actions: [
            {
              operator: "set",
              property: "isRequired",
              value: true,
            },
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
            {
              operator: ConditionOperator.EXISTS,
              property: "fields.forex.originatingCurrency.amountRaw",
              value: true,
            },
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: "forms.splits.forex",
            },
            {
              operator: ConditionOperator.EQ,
              property: "isASplit",
              value: true,
            },
            {
              operator: ConditionOperator.EQ,
              property: "paymentType",
              value: PaymentType.Card,
            },
          ],
          if: LogicalOperator.All,
        },
        {
          actions: [
            {
              operator: "set",
              property: "name",
              value: "Split amount",
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "isASplit",
              value: true,
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      property: "splits",
      isRequired: false,
      isVisible: false,
      isEnabled: false,
      rules: [
        {
          actions: [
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
            {
              operator: "set",
              property: "isEnabled",
              value: true,
            },
          ],
          conditions: [
            {
              operator: ConditionOperator.EQ,
              property: "paymentType",
              value: "Card",
            },
          ],
          if: LogicalOperator.All,
        },
        {
          actions: [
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
              value: "forms.oop.splits",
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      name: actionAddBooking.action.name,
      property: actionAddBooking.action.property,
      isRequired: false,
      isVisible: false,
      isEnabled: true,
    },
  ],
  type: FormFieldItemType.FORM,
  canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
  status: Status.Active,
};
