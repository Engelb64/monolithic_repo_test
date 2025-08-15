import { BookingType } from "@core/center-sdk";
import { ConditionOperator, LogicalOperator, PaymentType } from "@core/rule-builder";

import { CanBeUsedOnType, FormFieldItemType, Status } from "../Snapshots";
import { FieldUIType, SectionName } from "../Types";

export const mockOrgSection = {
  ID: "f2fa0bcc-6efb-4f86-86a6-83ea2ec4757d",
  name: "Booking",
  description: "Booking Section",
  lockedFields: [],
  createdDateTime: "2023-04-10T23:52:50.550Z",
  creatorID: "STANDARD_FIELDS_SYNC",
  isDeleted: false,
  isUserDefined: false,
  isCenterManaged: true,
  canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
  fields: [
    {
      isRequired: false,
      isEnabled: true,
      decorations: null,
      rules: [
        {
          ID: "123",
          conditions: [
            {
              property: "toggles",
              value: "forms.travel.bookingMatching",
              operator: ConditionOperator.INCLUDES,
            },
            {
              property: "toggles",
              value: "travel.related.transactions",
              operator: ConditionOperator.INCLUDES,
            },
          ],
          if: LogicalOperator.All,
          actions: [
            {
              property: "isRequired",
              value: true,
              operator: "set",
            },
            {
              property: "isVisible",
              value: true,
              operator: "set",
            },
            {
              property: "isEnabled",
              value: true,
              operator: "set",
            },
          ],
        },
      ],
      ID: "f8b8e50b-16f8-48ed-9e82-6a3b57f27419",
      isVisible: false,
      referenceID: "d6df238a-60cd-4b36-87fc-1e6d15e8f5e5",
      isUserDefined: false,
      name: "Booking type",
      property: "fields.travel.booking.type",
      uiType: FieldUIType.textField,
    },
    {
      isRequired: false,
      isEnabled: false,
      decorations: null,
      rules: [],
      ID: "c03fbe16-46f4-4b07-9c2c-7ccaa4f5e923",
      isVisible: false,
      referenceID: "c7ce8da8-2297-42e3-be79-ef22d542e9d8",
      isUserDefined: false,
      name: "Booking Platform",
      property: "fields.travel.booking.platform",
      uiType: FieldUIType.textField,
    },
    {
      name: SectionName.CAR_RENTAL,
      ID: "93d2cfc8-8b0d-45fd-aeee-ba3d44971f09",
      referenceID: "c7ce8da8-2297-42e3-be79-ef22d542e9d7",
      property: "fields.travel.booking.vehicleRental",
      isRequired: false,
      isVisible: false,
      isEnabled: false,
      rules: [
        {
          ID: "113",
          conditions: [
            {
              property: "fields.travel.booking.type",
              value: BookingType.vehicleRental,
              operator: ConditionOperator.EQ,
            },
          ],
          if: LogicalOperator.All,
          actions: [
            {
              property: "isVisible",
              value: true,
              operator: "set",
            },
            // Note: isRequired and isEnabled may later be set to true in getFieldsFromSections if any inner fields are required/enabled
          ],
        },
      ],
      type: FormFieldItemType.SECTION,
    },
  ],
};

export const mockStandardSection = {
  name: "Booking",
  description: "Booking Section",
  isDeleted: false,
  isUserDefined: false,
  isCenterManaged: true,
  lockedFields: [],
  fields: [
    {
      name: "Booking type",
      property: "fields.travel.booking.type",
      isRequired: false,
      isVisible: false,
      isEnabled: true,
      rules: [
        {
          ID: "",
          conditions: [
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: "forms.travel.bookingMatching",
            },
            {
              operator: ConditionOperator.INCLUDES,
              property: "toggles",
              value: "travel.related.transactions",
            },
          ],
          if: LogicalOperator.All,
          actions: [
            {
              property: "isRequired",
              value: true,
              operator: "set",
            },
            {
              property: "isVisible",
              value: true,
              operator: "set",
            },
            {
              property: "isEnabled",
              value: true,
              operator: "set",
            },
          ],
        },
      ],
    },
    {
      name: "Booking Platform",
      property: "fields.travel.booking.platform",
      isRequired: false,
      isVisible: false,
      isEnabled: false,
      rules: [],
    },
    {
      name: SectionName.CAR_RENTAL,
      property: "fields.travel.booking.vehicleRental",
      isRequired: false,
      isVisible: false,
      isEnabled: false,
      rules: [
        {
          conditions: [
            {
              property: "fields.travel.booking.type",
              value: BookingType.vehicleRental,
              operator: ConditionOperator.EQ,
            },
          ],
          if: LogicalOperator.All,
          actions: [
            {
              property: "isVisible",
              value: true,
              operator: "set",
            },
            // Note: isRequired and isEnabled may later be set to true in getFieldsFromSections if any inner fields are required/enabled
          ],
        },
      ],
    },
  ],
  type: FormFieldItemType.SECTION,
};

export const mockOrgGEForm = {
  lockedFields: [],
  isDeleted: false,
  orgID: "",
  ID: "",
  createdDateTime: "",
  creatorID: "",
  name: "General Expense Form",
  description: "If expense does not trigger any other form, then use this form",
  isUserDefined: false,
  formSelectionConditions: null,
  fields: [
    {
      name: "OOP Transaction Details",
      ID: "2321",
      isInline: false,
      isRequired: false,
      isVisible: false,
      isEnabled: false,
      rules: [
        {
          ID: "",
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
          ID: "",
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
      ID: "232431",
      isInline: false,
      isRequired: false,
      isVisible: false,
      isEnabled: false,
      rules: [
        {
          ID: "",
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
      name: SectionName.TRIP_DETAILS,
      ID: "43434",
      isInline: false,
      isRequired: true,
      isVisible: true,
      isEnabled: false,
      rules: [
        // Excludes section on split entities
        {
          ID: "",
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
          ID: "",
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
          ID: "",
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
          ID: "",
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
          ],
          if: LogicalOperator.All,
        },
        // edge case scenario when an org churns out or when we turn off feature flag suddenly
        // hide if isBooking but has no feature flag, and has no level 2 data
        {
          ID: "",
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
          ],
          if: LogicalOperator.All,
        },
        // if user-inputted isBooking
        {
          ID: "",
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
        {
          ID: "",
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
          ID: "",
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
          ID: "",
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
          ID: "",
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
      ID: "24321",
      isRequired: false,
      isVisible: false,
      isEnabled: true,
      rules: [
        {
          ID: "",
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
          ID: "",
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
      ID: "2424",
      property: "action.travel.isBooking",
      isRequired: true,
      isVisible: true,
      isEnabled: true,
      rules: null,
    },
  ],
  type: FormFieldItemType.FORM,
  canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
  status: Status.Active,
};

export const mockStandardGEForm = {
  lockedFields: [],
  isDeleted: false,
  orgID: "",
  ID: "",
  createdDateTime: "",
  creatorID: "",
  name: "General Expense Form",
  description: "If expense does not trigger any other form, then use this form",
  isUserDefined: false,
  formSelectionConditions: null,
  fields: [
    {
      name: "OOP Transaction Details",
      ID: "2321",
      isInline: false,
      isRequired: false,
      isVisible: false,
      isEnabled: false,
      rules: [
        {
          ID: "",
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
          ID: "",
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
      ID: "232431",
      isInline: false,
      isRequired: false,
      isVisible: false,
      isEnabled: false,
      rules: [
        {
          ID: "",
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
      name: SectionName.TRIP_DETAILS,
      ID: "43434",
      isInline: false,
      isRequired: true,
      isVisible: true,
      isEnabled: false,
      rules: [
        // Excludes section on split entities
        {
          ID: "",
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
          ID: "",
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
          ID: "",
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
          ID: "",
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
          ],
          if: LogicalOperator.All,
        },
        // edge case scenario when an org churns out or when we turn off feature flag suddenly
        // hide if isBooking but has no feature flag, and has no level 2 data
        {
          ID: "",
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
          ],
          if: LogicalOperator.All,
        },
        // if user-inputted isBooking
        {
          ID: "",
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
        {
          ID: "",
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
          ID: "",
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
          ID: "",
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
          ID: "",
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
      ID: "24321",
      isRequired: false,
      isVisible: false,
      isEnabled: true,
      rules: [
        {
          ID: "",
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
          ID: "",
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
      property: "action.travel.isBooking",
      isRequired: true,
      isVisible: true,
      isEnabled: true,
      rules: null,
    },
  ],
  type: FormFieldItemType.FORM,
  canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
  status: Status.Active,
};
