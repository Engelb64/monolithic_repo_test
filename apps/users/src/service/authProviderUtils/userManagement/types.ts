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

/**
 * syncUserOrganizations should return a string or nested object containing the results of the sync operation.
 * This response is primarily for the `decommission-org-users` script to provide proof that the sync was completed.
 */
export type SyncUserOrganizationsResults = string | Record<string, string | Record<string, string>>;

export type UserManagementService = {
  disableUser: (input: UpdateUserStatusInput) => Promise<void>;
  enableUser: (input: UpdateUserStatusInput) => Promise<void>;
  getType(): string;
  syncUserOrganizations: (email: string) => Promise<SyncUserOrganizationsResults>;
  updateUserEmail: (input: UpdateUserEmailInput) => Promise<void>;
  updateUserName: (input: UpdateUserNameInput) => Promise<void>;
};

export type CombinedUserManagementConfig = {
  ignoreErrors: boolean;
  service: UserManagementService;
};
