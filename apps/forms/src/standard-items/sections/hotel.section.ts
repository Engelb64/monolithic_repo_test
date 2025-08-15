import { CanBeUsedOnType } from "@core/center-sdk";

import { FormFieldItemType, SectionUIType, Status } from "../../Snapshots";
import { FieldUIType, FieldValueType, SectionName, type ISectionTemplate } from "../../Types";
import { getLodgingRules } from "./formFieldRules/lodging";

export const BASE_PREFIX = "fields.travel.booking.hotel[*]";

// TODO: https://centerid.atlassian.net/browse/CV3-24871
export const HOTEL_FIELDS = [
  {
    property: `${BASE_PREFIX}.renterName`,
    isCenterManaged: true,
    name: "Guest name",
    uiType: FieldUIType.textField,
    isUserDefined: false,
    canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
    status: Status.Active,
    valueType: FieldValueType.string,
  },
  {
    property: `${BASE_PREFIX}.checkInDate`,
    isCenterManaged: true,
    name: "Check-in date",
    uiType: FieldUIType.dateField,
    isUserDefined: false,
    canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
    status: Status.Active,
    valueType: FieldValueType.string,
  },
  {
    property: `${BASE_PREFIX}.checkOutDate`,
    isCenterManaged: true,
    name: "Check-out date",
    uiType: FieldUIType.dateField,
    isUserDefined: false,
    canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
    status: Status.Active,
    valueType: FieldValueType.string,
  },
  {
    property: `${BASE_PREFIX}.folioName`,
    isCenterManaged: true,
    name: "Folio number",
    uiType: FieldUIType.textField,
    isUserDefined: false,
    canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
    status: Status.Active,
    valueType: FieldValueType.string,
  },
];

export const HOTEL_SECTION: Partial<ISectionTemplate> = {
  name: SectionName.LODGING,
  description:
    "For lodging Center will provide additional information about the booking that may be helpful for travel policy and audit practices.",
  property: "fields.travel.booking.hotel", // sections are identified by name, and should not have a value for property, but this is needed for setPropertyToSectionFields()
  type: FormFieldItemType.SECTION,
  canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
  status: Status.Active,
  uiType: SectionUIType.Lodging,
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
      rules: getLodgingRules(`${BASE_PREFIX}.renterName`),
    },
    {
      property: `${BASE_PREFIX}.folioName`,
      isRequired: false,
      isVisible: true,
      isEnabled: true,
      rules: getLodgingRules(`${BASE_PREFIX}.folioName`),
    },
    {
      property: `${BASE_PREFIX}.checkInDate`,
      isRequired: true,
      isVisible: true,
      isEnabled: true,
      rules: getLodgingRules(`${BASE_PREFIX}.checkInDate`),
    },
    {
      property: `${BASE_PREFIX}.checkOutDate`,
      isRequired: true,
      isVisible: true,
      isEnabled: true,
      rules: getLodgingRules(`${BASE_PREFIX}.checkOutDate`),
    },
  ],
};
