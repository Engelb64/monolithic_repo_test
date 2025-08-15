import type { AuthProviderClient } from "@core/auth-provider";
import type { AuthProviderUser } from "@core/auth-provider/src/domain/user";
import type { IContext } from "@core/common";

export type CreateUserInput = {
  email: string;
  firstName: string;
  lastName: string;
  orgID: string;
  orgUserID: string;
  password?: string;
};

export type InitializeCreateUserContextInput = CreateUserInput & {
  isMultiEntityEnabled: boolean;
};

export type FronteggCreateUserContextDependencies = {
  authProvider: AuthProviderClient;
  createUserInput: CreateUserInput;
  ctx: IContext;
  isMultiEntityEnabled: boolean;
  preExistingAuthUser?: AuthProviderUser;
};

export type CreateUserContext = {
  createUser: () => Promise<void>;
  getType: () => string;
  rollback: () => Promise<void>;
  shouldSendWelcomeEmail: () => boolean;
};

export type CombinedCreateUserContextConfig = {
  context: CreateUserContext;
  ignoreErrors: boolean;
};
