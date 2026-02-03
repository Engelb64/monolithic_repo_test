import type { IFieldValue } from "..";

export type ITrip = {
  ID: string;
  endDateTime: string;

  // true if trip was auto-created by the system
  isAutoCreated: boolean;
  name: string;
  orgID: string;
  startDateTime: string;

  userID: string;
  // These refer to the trip record itself and do not reflect
  // times on the content of the trip.
  createdDateTime?: string;

  description?: string;

  // TODO: We will eventually need to track/display trip locations, but don't
  // yet know what this will entail (e.g. King County vs Seattle vs Downtown
  // Seattle vs 98101 vs Emerald City Comicon 2022), or where we will get this
  // information -- build our own or purchase a database vs a third party API.
  // locations: { ID: string; TBD type for location data }[];
  // TODO: A future version will require trip "fields" that decorate the
  // trip with additional customer-defined information.  The format may
  // not match what is below, but it's a good place to start:
  // customFields?: IFieldValue[];
  // Expense fields will be used to auto-fill any expenses that are created
  // as part of this trip.
  expenseFields?: IFieldValue[];

  groupEventID?: string;

  purpose?: string;
  // potentially an enum; will be handled in the suceeding tickets
  type?: string;
  updatedDateTime?: string;
};
