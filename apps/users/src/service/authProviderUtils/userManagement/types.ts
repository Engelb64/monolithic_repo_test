import type { IUser } from "@core/common";

export type UpdateUserStatusInput = {
  email: string;
  orgID: string;
  orgUserID: string;
};

export type UpdateUserEmailInput = {
  email: string;
  firstName: string;
  lastName: string;
  orgID: string;
  orgUserID: string;
  originalUser: IUser;
  isImport?: boolean;
};

export type UpdateUserNameInput = {
  email: string;
  firstName: string;
  lastName: string;
};

export type UserManagementService = {
  disableUser: (input: UpdateUserStatusInput) => Promise<void>;
  enableUser: (input: UpdateUserStatusInput) => Promise<void>;
  syncUserOrganizations: (email: string) => Promise<void>;
  getType(): string;
  updateUserEmail: (input: UpdateUserEmailInput) => Promise<void>;
  updateUserName: (input: UpdateUserNameInput) => Promise<void>;
};

export type CombinedUserManagementConfig = {
  ignoreErrors: boolean;
  service: UserManagementService;
};
