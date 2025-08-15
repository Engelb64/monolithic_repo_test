import { ConditionOperator, LogicalOperator } from "@core/rule-builder";

import { CanBeUsedOnType, FormFieldItemType, Status } from "../Snapshots";
import { SectionName, type ISectionTemplate } from "../Types";
import { actionDifferentBooking, actionExternalBooking, actionNotBooking } from "./standardActions";

export const tripDetailsSection: Partial<ISectionTemplate> = {
  name: SectionName.TRIP_DETAILS,
  description: "Trip Details Section",
  isDeleted: false,
  isUserDefined: false,
  isCenterManaged: true,
  lockedFields: ["fields.travel.travelerID"],
  fields: [
    {
      property: "fields.travel.isTrip",
      isRequired: false,
      isVisible: false,
      isEnabled: false,
    },
    {
      property: "fields.travel.travelerID",
      isRequired: false,
      isVisible: true,
      isEnabled: false,
    },
    {
      name: "Booking",
      isRequired: false,
      isVisible: false,
      isEnabled: false,
      isInline: false,
      rules: [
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
              property: "fields.travel.booking.type",
              operator: ConditionOperator.NEQ,
              value: "none",
            },
          ],
          if: LogicalOperator.All,
        },
      ],
    },
    {
      name: actionNotBooking.action.name,
      property: actionNotBooking.action.property,
      isRequired: false,
      isVisible: false,
      isEnabled: true,
    },
    {
      name: actionDifferentBooking.action.name,
      property: actionDifferentBooking.action.property,
      isRequired: false,
      isVisible: false,
      isEnabled: true,
    },
    {
      name: actionExternalBooking.action.name,
      property: actionExternalBooking.action.property,
      isRequired: false,
      isVisible: false,
      isEnabled: true,
    },
  ],
  type: FormFieldItemType.SECTION,
  canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
  status: Status.Active,
};
