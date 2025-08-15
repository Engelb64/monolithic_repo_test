import { BookingType, CanBeUsedOnType } from "@core/center-sdk";

import { FormFieldItemType } from "../Snapshots";
import { FieldValueType, type IMessageRecord } from "../Types";
import {
  incompleteOOPTransaction,
  incompleteTransaction,
  waitForL2,
} from "./sections/formFieldRules/baseRules";

const dataIncomplete = [
  incompleteTransaction(BookingType.airfare),
  incompleteTransaction(BookingType.hotel),
  incompleteTransaction(BookingType.vehicleRental),
  incompleteOOPTransaction(),
];

export const standardMessages: Partial<IMessageRecord>[] = [
  {
    property: "message.travel.waitForL2Airfare",
    isCenterManaged: true,
    isUserDefined: false,
    isDeleted: false,
    name: "Processing booking data",
    canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
    valueType: FieldValueType.string,
    type: FormFieldItemType.MESSAGE,
    data: {
      title: "Processing booking data",
      subtitle: "We are retrieving more data about this booking",
    },
    rules: [waitForL2(BookingType.airfare)],
  },
  {
    property: "message.travel.bookingDataIncomplete",
    isCenterManaged: true,
    isUserDefined: false,
    isDeleted: false,
    name: "Booking data incomplete",
    canBeUsedOn: [CanBeUsedOnType.ExpenseDetails],
    valueType: FieldValueType.string,
    type: FormFieldItemType.MESSAGE,
    data: {
      title: "Booking data incomplete",
      subtitle: "Select a booking to match to this expense",
    },
    rules: dataIncomplete,
  },
];
