import type { SNS } from "aws-sdk";
import type { Operation } from "fast-json-patch";

import type { ICostCenter } from "@core/center-sdk";
import type { IUser, IUserEventData, IUserReference, IUserWithData, RoleCode } from "@core/common";
import type { IDBEventItem, SortDirection } from "@core/dynamodb";

export type IUserPatchEventData = {
  ID: string;
  patch: Operation[]; // userID
};

export type IResetPasswordToken = {
  code: string;
  expiresAt: number;
  loginID: string;
};

export type IPermission = {
  name: string;
  operations: string[];
  resource: any;
  resourceCode: string;
};

export type IUserRole = {
  permissions: IPermission[];
  role: RoleCode;
  name?: string;
};

export type UserEventItemParams = {
  data: unknown;
  entityType: string;
  eventType: string;
  key: string;
  loginID: string;
  orgID: string;
  timeStamp: string;
  skip?: boolean;
};

export type IUserCostCenters = {
  ID: string;
  name: string;
};

export type IUserCard = {
  ID: string;
};

export type GetPageParamsInput = {
  sortDirection: SortDirection;
  sortField: string;
  offset?: string;
};

export type GetUsersByOrgIDInput = {
  orgID: string;
  includeArchived?: boolean;
  limit?: number;
  offset?: string;
  properties?: string[];
  returnObject?: boolean;
  sortDirection?: SortDirection;
  sortField?: string;
  useID?: boolean;
};

export type GetPaginationDataFromDynamoDBInput = {
  data: IUser[];
  realQuerySize: number;
  sortField: string;
  offsetQueryParam?: string;
};

export type AddCreateUserAndAddCostCenterEventsInput = {
  userEventData: IUserEventData;
  isImport?: boolean;
  timeStamp?: string;
};

export type AddUserEventInput = {
  eventType: string;
  param: IUserEventData;
  skipEvent?: boolean;
};

export type GetCostCentersByIDsInput<T> = {
  costCenterIDs: string[];
  orgID: string;
  mapper?: (costCenter: ICostCenter) => T;
};

export type GetUserByLoginIDInput = {
  loginID: string;
  isMultiEntityEnabled?: boolean | undefined;
  orgID?: string;
  withToggles?: boolean;
};

export type CountUsersByOrgIDInput = {
  includeArchived: boolean;
  orgID: string;
  keys?: string[];
};

export type GetUsersByLoginIDsInput = {
  loginIDs: string[];
  isMultiEntityEnabled?: boolean;
  orgID?: string;
  withToggles?: boolean;
};

export type CreatePlatformEndpointSNSInput = {
  deviceToken: string;
  platform: string;
  sns: SNS;
};

export type CreateEndpointInput = {
  endpointARN: string;
  platform: string;
  user: IUser;
};

export type ProjectUserSnapshotInput = {
  events: IDBEventItem[];
  snapshot: IUserWithData;
  updateSnapshot?: boolean;
};

export type GetUserProjectionInput = {
  orgID: string;
  userID: string;
  updateSnapshot?: boolean;
};

export type GetEventsByEntityPerOrgSinceInput = {
  entityTypes: string[];
  key: string;
  timeStamp: string;
};

export type GetUserEventsSinceInput = {
  orgID: string;
  timeStamp: string;
  userID?: string;
};

export type HandleExternalEventInput = {
  event: IDBEventItem;
  orgID: string;
  entityType?: string;
  eventType?: string;
};

export type GetLatestUsersOfInput = {
  orgID: string;
  batchGetUsers?: boolean;
  userOfArray?: string[] | IUserReference[];
  userSnapshots?: IUserWithData[];
};

export type AddPatchEventInput = {
  operations: Operation[];
  orgID: string;
  userID: string;
};

export type GetUsersReferencesInput = {
  orgID: string;
  usersOf: string[];
  property?: string;
};

export type GetUsersByTmcExternalIdsInput = {
  ids: string[];
  orgID: string;
  tmc: string;
};

export type ExtractUserIDsByTravelArrangerInput = {
  orgID: string;
  user: IUser;
  includeArchived?: boolean;
  onlyGuestsTravelers?: boolean;
  useCacheInjector?: boolean;
};

export type ValidatePhoneSuccess = {
  phone: string | null;
  success: true;
};

export type ValidatePhoneError = {
  error: string;
  success: false;
};

export type FronteggSecrets = {
  webhookSecretKey: string;
};

export type FronteggUser = {
  email: string;
  id: string;
  metadata: string;
  tenantId: string;
};

export type FronteggWebhookEvent = {
  eventKey: string;
  user: FronteggUser;
};
export type ValidatePhoneResult = ValidatePhoneSuccess | ValidatePhoneError;
