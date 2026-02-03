import type { FlagSourceEnum } from "@core/center-sdk";
import type { ICondition } from "@core/rule-builder";

import type { Policy } from "../spotnana/swaggerTypes";

export type PolicyDate = {
  iso8601: string;
};

export type ExtendedPolicy = {
  updatedAt: PolicyDate;
} & Policy;

export type CenterPolicy = {
  createdDateTime: string;
  name: string;
  rules: any;
  tmcType: string;
  type: string;
  updatedDateTime: string | null;
  conditions?: ICondition[];
};

export type BookingPolicy = {
  ID: string;
  createdDateTime: string;
  name: string;
  orgID: string;
  rules: BookingRule[];
  tmcType: string;
  type: string;
  updatedDateTime: null;
};

export type PolicyFlagGroup = {
  name: string;
  type: string;
};
export type PolicyFlag = {
  ID: string;
  description: string;
  group: PolicyFlagGroup;
  source: FlagSourceEnum;
  title: string;
  type: string;
};
export type PolicyActions = {
  flag: PolicyFlag;
  operator: string;
};

export type BookingRule = {
  actions: PolicyActions[];
  conditions: ICondition[];
  description: string;
  if: string;
};

export enum TravelPolicyFlagType {
  AllowedCarTypes = "allowedCarTypes",
  MaxCarPricePerNumberOfDays = "maxCarPricePerNumberOfDays",
  MaxHotelPriceByLocation = "maxHotelPriceByLocation",
  MaxFlightBookingPriceByDuration = "maxFlightBookingPriceByDuration",
  FlightAdvanceBookingWindow = "flightAdvanceBookingWindow",
  HighestFlightCabinOvernight = "highestFlightCabinOvernight",
  HighestFlightCabinByDurationInternational = "highestFlightCabinByDurationInternational",
  HighestFlightCabinByDurationDomestic = "highestFlightCabinByDurationDomestic",
}
