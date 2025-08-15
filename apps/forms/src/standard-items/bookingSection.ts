import { BookingType, FormFieldItemType } from "@core/center-sdk";
import { ConditionOperator, LogicalOperator } from "@core/rule-builder";

import { CanBeUsedOnType, SectionUIType, Status } from "../Snapshots";
import { SectionName, type ISectionTemplate } from "../Types";
import {
  hasL1AndHasTMCRuleNonTravel,
  incompleteTransactionData,
  l1OnlyForNonTravelOrg,
  waitForL2,
} from "./sections/formFieldRules/baseRules";

export const bookingSection: Partial<ISectionTemplate> = {
  name: SectionName.BOOKING,
  description: "Booking Section",
  isDeleted: false,
  isUserDefined: false,
  isCenterManaged: true,
  lockedFields: [],
  fields: [
    {
      property: "fields.travel.booking.type",
      isRequired: false,
      isVisible: false,
      isEnabled: false,
    },
    {
      name: "Booking Platform",
      property: "fields.travel.booking.platform",
      isRequired: false,
      isVisible: false,
      isEnabled: false,
    },
    {
      name: SectionName.AIRFARE,
      property: "fields.travel.booking.airfare",
      isRequired: false,
      isVisible: false,
      isEnabled: false,
      rules: [
        waitForL2(BookingType.airfare, false),
        ...incompleteTransactionData(BookingType.airfare, false),
        {
          conditions: [
            {
              property: "fields.travel.booking.type",
              value: BookingType.airfare,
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
    {
      name: SectionName.CAR_RENTAL,
      property: "fields.travel.booking.vehicleRental",
      isRequired: false,
      isVisible: false,
      isEnabled: false,
      rules: [
        l1OnlyForNonTravelOrg,
        hasL1AndHasTMCRuleNonTravel("section"),
        ...incompleteTransactionData(BookingType.vehicleRental, false),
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
      name: SectionName.LODGING,
      property: "fields.travel.booking.hotel",
      isRequired: false,
      isVisible: false,
      isEnabled: false,
      rules: [
        l1OnlyForNonTravelOrg,
        ...incompleteTransactionData(BookingType.hotel, false),
        {
          conditions: [
            {
              property: "fields.travel.booking.type",
              value: BookingType.hotel,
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
    {
      property: "message.travel.waitForL2Airfare",
      isRequired: false,
      isVisible: false,
      isEnabled: false,
      isInteractive: false,
    },
    {
      property: "message.travel.bookingDataIncomplete",
      isRequired: false,
      isVisible: false,
      isEnabled: false,
      isInteractive: true,
    },
  ],
  type: FormFieldItemType.SECTION,
  canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
  status: Status.Active,
  uiType: SectionUIType.Booking,
};
