import type {
  IAddress,
  IDeviceToken,
  IUserCostCenter,
  IUserReference,
  RoleCode,
} from "@core/common";

export type IUserProfile = {
  ID: string;
  cards: string[];
  costCenters: IUserCostCenter[];
  emailAddress: string;
  firstName: string;
  hasRole(roleCode: RoleCode): boolean;
  lastName: string;
  loginID: string;
  orgID: string;
  roles: RoleCode[];
  DOB?: string;
  billingAddress?: IAddress;
  changes?: string[];
  defaultAllowance?: any;
  defaultCostCenter?: IUserCostCenter;
  delegateOf?: IUserReference[];
  department?: string;
  employeeID?: string;

  iconURI?: string;

  insightsViewerOf?: any;
  phone?: string;
  pushDeviceTokens?: IDeviceToken;
  title?: string;
  toggles?: any[];
  travelArrangerOf?: IUserReference[];
};
