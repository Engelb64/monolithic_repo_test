import type { TMCName } from ".";

export enum EntityType {
  users = "users",
  trips = "trips",
  policies = "policies",
  bookings = "bookings",
}

export type ILastSyncDateTime = {
  ID: string;
  entityType: EntityType;
  lastSyncDateTime: string | null;
  tmcName: TMCName;
  orgID?: string;
};
