export type AuthProviderUser = {
  ID: string;
  activeOrgID: string;
  email: string;
  isEnabled: boolean;
  orgIDs: string[];
  metadata?: Record<string, string>;
};

export type CreateUserInput = {
  email: string;
  firstName: string;
  lastName: string;
  orgID: string;
  orgUserID: string;
};

export type UpdateUserNameInput = {
  firstName: string;
  lastName: string;
  userID: string;
};

export type CreateUsersInBulkInput = {
  users: CreateUserInput[];
};

export type CreateUsersInBulkProcessID = string;

export type BulkUsersCreationStatus = {
  errors: { email: string; error: string }[];
  state: string;
};
