import { FlightType } from "@core/center-sdk";
import { ConditionOperator, type ICondition } from "@core/rule-builder";

import { TravelPolicyFlagType } from "./types";

const VEHICLE_PREFIX = "fields.travel.booking.vehicleRental[*]";
const AIRFARE_FLIGHT_LEGS_PREFIX = "fields.travel.booking.airfare[*].flightLegs[*]";

export const RulesConfig = {
  [TravelPolicyFlagType.AllowedCarTypes]: {
    ID: "82b8344e-5d1b-4b93-b2f4-83575b657f75",
    flagDescription: "Not allowed Car type.",
    title: "Allowed Car Types",
    getConditions: (value: ICondition["value"]): ICondition[] => [
      {
        operator: ConditionOperator.EXISTS,
        property: `${VEHICLE_PREFIX}.rentalClassType`,
        value: true,
      },
      {
        operator: ConditionOperator.NOF,
        property: `${VEHICLE_PREFIX}.rentalClassType`,
        value,
      },
    ],
  },
  [TravelPolicyFlagType.MaxCarPricePerNumberOfDays]: {
    ID: "8555155c-243d-4c59-99d8-f41c3b870227",
    flagDescription: "The maximum price of the car for the number of days has been exceeded.",
    title: "Max car price per number of days",
    getConditions: (value: ICondition["value"]): ICondition[] => [
      {
        operator: ConditionOperator.GT,
        property: "fields.forex.billingCurrency.amountRaw",
        value,
      },
    ],
  },
  [TravelPolicyFlagType.MaxHotelPriceByLocation]: {
    ID: "846841a3-6c5f-4436-8034-c4b922865719",
    flagDescription: "Max price of a hotel booking has been exceeded.",
    title: "Max price of a hotel booking",
    getConditions: (value: ICondition["value"]): ICondition[] => [
      {
        operator: ConditionOperator.GT,
        property: "fields.forex.billingCurrency.amountRaw",
        value,
      },
    ],
  },
  [TravelPolicyFlagType.MaxFlightBookingPriceByDuration]: {
    ID: "47ef77ab-e635-45ad-a7ff-702c225ef4c8",
    flagDescription: "The maximum price of flight booking has been exceeded.",
    title: "Max price of flight booking",
    getConditions: (value: ICondition["value"]): ICondition[] => [
      {
        operator: ConditionOperator.GT,
        property: "fields.forex.billingCurrency.amountRaw",
        value,
      },
    ],
  },
  [TravelPolicyFlagType.FlightAdvanceBookingWindow]: {
    ID: "2048b760-c080-44ea-add2-0a30833d4617",
    flagDescription: "Booking window too short.",
    title: "Advance Booking Window",
    getConditions: (value: ICondition["value"]): ICondition[] => [
      {
        operator: ConditionOperator.EXISTS,
        property: `${AIRFARE_FLIGHT_LEGS_PREFIX}.bookingWindow`,
        value: true,
      },
      {
        operator: ConditionOperator.LTE,
        property: `${AIRFARE_FLIGHT_LEGS_PREFIX}.bookingWindow`,
        value,
      },
    ],
  },
  [TravelPolicyFlagType.HighestFlightCabinOvernight]: {
    ID: "c83e1deb-daaf-4e2a-a495-82f7648cc2a0",
    flagDescription: "Cabin class that can be booked for overnight flights has been exceeded.",
    title: "Highest cabin that can be booked for overnight flight",
    getConditions: (value: ICondition["value"]): ICondition[] => [
      {
        operator: ConditionOperator.EQ,
        property: `${AIRFARE_FLIGHT_LEGS_PREFIX}.isOvernight`,
        value: true,
      },
      {
        operator: ConditionOperator.GT,
        property: `${AIRFARE_FLIGHT_LEGS_PREFIX}.cabinClassLevel`,
        value,
      },
    ],
  },
  [TravelPolicyFlagType.HighestFlightCabinByDurationInternational]: {
    ID: "b5a13cc2-61be-46f4-9a53-1cb202359f4a",
    flagDescription: "Cabin class that can be booked for international flights has been exceeded.",
    title: "Highest cabin that can be booked for international flight",
    getConditions: (value: ICondition["value"]): ICondition[] => [
      {
        operator: ConditionOperator.EQ,
        property: `${AIRFARE_FLIGHT_LEGS_PREFIX}.flightType`,
        value: FlightType.international,
      },
      {
        operator: ConditionOperator.GT,
        property: `${AIRFARE_FLIGHT_LEGS_PREFIX}.cabinClassLevel`,
        value,
      },
    ],
  },
  [TravelPolicyFlagType.HighestFlightCabinByDurationDomestic]: {
    ID: "4c4d0b79-09f4-4f86-90fd-a4df0e6f65b8",
    flagDescription: "Cabin class that can be booked for domestic flights has been exceeded.",
    title: "Highest cabin that can be booked for domestic flight",
    getConditions: (value: ICondition["value"]): ICondition[] => [
      {
        operator: ConditionOperator.EQ,
        property: `${AIRFARE_FLIGHT_LEGS_PREFIX}.flightType`,
        value: FlightType.domestic,
      },
      {
        operator: ConditionOperator.GT,
        property: `${AIRFARE_FLIGHT_LEGS_PREFIX}.cabinClassLevel`,
        value,
      },
    ],
  },
};
