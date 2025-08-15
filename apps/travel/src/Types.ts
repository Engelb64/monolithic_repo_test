import type { ICard } from "@core/cards-sdk";
import type { EntityType, IOrganization, ITrip, ITripExpenses, TMCName } from "@core/center-sdk";
import type { CIDError } from "@core/common";
import type { ICondition, LogicalOperator } from "@core/rule-builder";
import type { BookingPolicy, NotificationEmailPreference, Pnr } from "@core/tmcs";

export type TMCSpotnanaTripDetailsSyncSQSMsg = {
  actualTotalAmount: number;
  entityType: EntityType;
  externalOrgID: string;
  lastSyncDateTime: string;
  orgID: string;
  tmcName: TMCName.spotnana;
  tripID: string;
  pnrInfo?: Pnr;
};

export type TMCOrgTripSyncSQSMsg = {
  orgID: string;
  tmcName: TMCName;
  lastSyncDateTime?: string;
  org?: IOrganization;
};

export type TMCSpotnanaTripDetailsSyncSQSErrorDLQMsg = {
  error: CIDError;
  orgID: string;
  tripID: string;
  externalOrgID?: string;
};

export type TMCSpotnanaOrgTripSyncSQSErrorDLQMsg = {
  error: CIDError;
  lastSyncDateTime: string;
  orgID: string;
  externalOrgID?: string;
};

export type TMCSpotnanaOrgTravelPoliciesSyncSQSErrorDLQMsg = {
  error: CIDError;
  orgID: string;
  externalOrgID?: string;
};

export type ITripWithExpenses = {
  expenses: null | ITripExpenses;
  status: BookingStatuses;
} & ITrip;

export enum BookingStatuses {
  ongoing = "Ongoing",
  completed = "Completed",
  upcoming = "Upcoming",
}

export enum SortOrder {
  DESC = -1,
  ASC = 1,
}

export type TMCEmailPreferences = {
  confirmationEmailsPreference: NotificationEmailPreference;
  notificationEmailsPreference: NotificationEmailPreference;
};

export enum TMCType {
  Spotnana = "spotnana",
}

export type ITravelPolicy = {
  ID: string;
  name: string;
  orgID: string;
  sourceIDs: string[];
  tmcType: TMCType;
  type: string;
  conditions?: ICondition[];
  createdDateTime?: string;
  description?: string;
  rules?: BookingPolicy[];
  updatedDateTime?: string;
};

export enum TravelPolicyRuleType {
  airfare = "airfare",
  vehicleRental = "vehicleRental",
  hotel = "hotel",
}

export type IFlagAction = {
  ID: string;
  description: string;
  group: {
    name: string;
    type: string;
  };
  operator: string;
  text: string;
  title: string;
  type: string;
};

export type ITravelPolicyRule = {
  ID: string;
  actions: IFlagAction[];
  conditions: ICondition[];
  description: string;
  if: LogicalOperator;
};

export type ITravelPolicyRuleGroup = {
  ID: string;
  name: string;
  orgID: string;
  policyID: string;
  rules: ITravelPolicyRule[];
  tmcType: TMCType | TMCName;
  type: TravelPolicyRuleType;
  createdDateTime?: string;
  description?: string;
  updatedDateTime?: string;
};

export enum TravelPolicyOperations {
  Add = "add",
  Update = "update",
  Remove = "remove",
}

/**
 * A variation of ICard that has the necessary information transformed to work well with the spender
 * identification algorithm.
 */
export type TNormalizedCard = {
  ID: string;
  /** The firstName from the card itself */
  cardFirstName: string;
  cardFormat: ICard["cardFormat"];
  /** The lastName from the card itself */
  cardLastName: string;
  /** The firstName from the cardholder's user record */
  cardholderFirstName: string;
  cardholderID: string;
  /** The lastName from the cardholder's user record */
  cardholderLastName: string;
  expirationYYMM: string;
  last4: string;
  statusCode: string;
};
