import { CanBeUsedOnType } from "@core/center-sdk";

import { FormFieldItemType, SectionUIType, Status } from "../../Snapshots";
import { FieldUIType, FieldValueType, SectionName, type ISectionTemplate } from "../../Types";
import { getCarRentalRule } from "./formFieldRules/carRental";

export const BASE_PREFIX = "fields.travel.booking.vehicleRental[*]";

export const CAR_RENTAL_FIELDS = [
  {
    property: `${BASE_PREFIX}.renterName`,
    isCenterManaged: true,
    name: "Renter name",
    uiType: FieldUIType.textField,
    isUserDefined: false,
    canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
    status: Status.Active,
    valueType: FieldValueType.string,
  },
  {
    property: `${BASE_PREFIX}.rentalAgreementNumber`,
    isCenterManaged: true,
    name: "Rental agreement number",
    uiType: FieldUIType.textField,
    isUserDefined: false,
    canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
    status: Status.Active,
    valueType: FieldValueType.string,
  },
  {
    property: `${BASE_PREFIX}.rentalClassName`,
    isCenterManaged: true,
    name: "Car class",
    uiType: FieldUIType.list,
    isUserDefined: false,
    canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
    status: Status.Active,
    values: [
      {
        ID: "M",
        name: "Mini",
      },
      {
        ID: "N",
        name: "Mini Elite",
      },
      {
        ID: "E",
        name: "Economy",
      },
      {
        ID: "H",
        name: "Economy Elite",
      },
      {
        ID: "C",
        name: "Compact",
      },
      {
        ID: "D",
        name: "Compact Elite",
      },
      {
        ID: "I",
        name: "Intermediate",
      },
      {
        ID: "J",
        name: "Intermediate Elite",
      },
      {
        ID: "S",
        name: "Standard",
      },
      {
        ID: "R",
        name: "Standard Elite",
      },
      {
        ID: "F",
        name: "Fullsize",
      },
      {
        ID: "G",
        name: "Fullsize Elite",
      },
      {
        ID: "P",
        name: "Premium",
      },
      {
        ID: "U",
        name: "Premium Elite",
      },
      {
        ID: "L",
        name: "Luxury",
      },
      {
        ID: "W",
        name: "Luxury Elite",
      },
      {
        ID: "O",
        name: "Oversize",
      },
      {
        ID: "X",
        name: "Special",
      },
      {
        ID: "SF",
        name: "Standard SUV",
      },
      {
        ID: "PF",
        name: "Premium SUV",
      },
      {
        ID: "LF",
        name: "Luxury SUV",
      },
      {
        ID: "SV",
        name: "Standard VAN",
      },
      {
        ID: "PV",
        name: "Premium VAN",
      },
      {
        ID: "LV",
        name: "Luxury VAN",
      },
      {
        ID: "MV",
        name: "Minivan",
      },
      {
        ID: "SP",
        name: "Pickup",
      },
      {
        ID: "SS",
        name: "Sports",
      },
      {
        ID: "SR",
        name: "Recreational vehicle",
      },
    ],
  },
  {
    property: `${BASE_PREFIX}.checkoutDate`,
    isCenterManaged: true,
    name: "Pick-up date",
    uiType: FieldUIType.dateField,
    isUserDefined: false,
    canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
    status: Status.Active,
    valueType: FieldValueType.string,
  },
  {
    property: `${BASE_PREFIX}.rentalLocationCity`,
    isCenterManaged: true,
    name: "Pick-up location",
    uiType: FieldUIType.textField,
    isUserDefined: false,
    canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
    status: Status.Active,
    valueType: FieldValueType.string,
  },
  {
    property: `${BASE_PREFIX}.returnDate`,
    isCenterManaged: true,
    name: "Return date",
    uiType: FieldUIType.dateField,
    isUserDefined: false,
    canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
    status: Status.Active,
    valueType: FieldValueType.string,
  },
  {
    property: `${BASE_PREFIX}.returnCity`,
    isCenterManaged: true,
    name: "Return location",
    uiType: FieldUIType.textField,
    isUserDefined: false,
    canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
    status: Status.Active,
    valueType: FieldValueType.string,
  },
];

// TODO: https://centerid.atlassian.net/browse/CV3-24871
export const CAR_RENTAL_SECTION: Partial<ISectionTemplate> = {
  name: SectionName.CAR_RENTAL,
  description:
    "For car rental Center will provide additional information about the booking that may be helpful for travel policy and audit practices.",
  property: "fields.travel.booking.vehicleRental", // sections are identified by name, and should not have a value for property, but this is needed for setPropertyToSectionFields()
  type: FormFieldItemType.SECTION,
  canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
  status: Status.Active,
  uiType: SectionUIType.CarRental,
  placeholderValue: "*",
  isDeleted: false,
  isUserDefined: false,
  isCenterManaged: false,
  lockedFields: [],
  fields: [
    {
      property: `${BASE_PREFIX}.renterName`,
      isRequired: false,
      isVisible: true,
      isEnabled: true,
      rules: getCarRentalRule(`${BASE_PREFIX}.renterName`),
    },
    {
      property: `${BASE_PREFIX}.rentalAgreementNumber`,
      isRequired: false,
      isVisible: true,
      isEnabled: true,
      rules: getCarRentalRule(`${BASE_PREFIX}.rentalAgreementNumber`),
    },
    {
      property: `${BASE_PREFIX}.rentalClassName`,
      isRequired: true,
      isVisible: true,
      isEnabled: true,
      rules: getCarRentalRule(`${BASE_PREFIX}.rentalClassName`),
    },
    {
      property: `${BASE_PREFIX}.checkoutDate`,
      isRequired: true,
      isVisible: true,
      isEnabled: true,
      rules: getCarRentalRule(`${BASE_PREFIX}.checkoutDate`),
    },
    {
      property: `${BASE_PREFIX}.returnDate`,
      isRequired: true,
      isVisible: true,
      isEnabled: true,
      rules: getCarRentalRule(`${BASE_PREFIX}.returnDate`),
    },
    {
      property: `${BASE_PREFIX}.rentalLocationCity`,
      isRequired: false,
      isVisible: true,
      isEnabled: true,
      rules: getCarRentalRule(`${BASE_PREFIX}.rentalLocationCity`),
    },
    {
      property: `${BASE_PREFIX}.returnCity`,
      isRequired: false,
      isVisible: true,
      isEnabled: true,
      rules: getCarRentalRule(`${BASE_PREFIX}.returnCity`),
    },
  ],
};
