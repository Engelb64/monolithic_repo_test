import {
  EmailStatus,
  highestRole,
  type IAddress,
  type IDefaultApprover,
  type IDeviceToken,
  type ITravelArrangerOfInfo,
  type IUser,
  type IUserReference,
  type Permission,
  type RoleCode,
  type UserConstraints,
} from "../index";
import type { TIntegrationInfo, UserReimbursementPolicies } from "../interfaces/User";

export class User implements IUser {
  archived?: boolean;
  cards: string[] = [];
  defaultAllowance?: any;
  department?: string;
  emailAddress: string;
  emailStatus?: EmailStatus;
  employeeID?: string;
  firstName: string;
  fraudEnrolled?: boolean;
  ID: string;
  lastName: string;
  loginID: string;
  orgID: string;
  phone?: string;
  pushDeviceTokens?: IDeviceToken;
  title?: string;
  DOB?: string;
  toggles: any;
  roles: RoleCode[];
  permissions: Permission[];
  constraints: UserConstraints | undefined;
  billingAddress?: IAddress;
  delegateOf?: IUserReference[];
  defaultApprover?: IDefaultApprover;
  travelArrangerOf?: IUserReference[];
  travelArrangerOfInfo?: ITravelArrangerOfInfo;
  reimbursementPolicy?: UserReimbursementPolicies;
  integrationInfo?: TIntegrationInfo;
  constructor(
    user: Partial<IUser> &
      Pick<IUser, "ID" | "orgID" | "loginID" | "emailAddress" | "firstName" | "lastName">,
  ) {
    Object.assign(this, user);
    this.ID = user.ID;
    this.orgID = user.orgID;
    this.loginID = user.loginID;
    this.emailAddress = user.emailAddress;
    this.emailStatus = user.emailStatus || EmailStatus.unknown;
    this.firstName = user.firstName;
    this.lastName = user.lastName;
    this.roles = (user.roles || []) as RoleCode[];
    this.permissions = user.permissions ?? [];
    this.constraints = user.constraints;
    this.toggles = user.toggles || [];
    this.integrationInfo = user.integrationInfo || {};
  }

  public hasToggle(toggleName: string): boolean {
    return this.toggles.includes(toggleName);
  }

  public hasRole(roleCode: string | RoleCode): boolean {
    return this.roles.includes(roleCode as RoleCode);
  }

  public highestRole(): RoleCode | null {
    return highestRole(this.roles);
  }
}
