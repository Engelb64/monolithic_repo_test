import type { z } from "zod";

import type { AuthProviderClient } from "@core/auth-provider";
import type { IContext } from "@core/common";

import type { centerDynamoUserSchema, centerOrganizationSchema, inputSchema } from "./schemas";

export type ScriptInput = z.infer<typeof inputSchema>;

export type CenterOrganization = z.infer<typeof centerOrganizationSchema>;

export type CenterDynamoUser = z.infer<typeof centerDynamoUserSchema>;

export type ScriptDependencies = {
  ctx: IContext;
  fronteggClient: AuthProviderClient;
};

export type CognitoUser = {
  email: string;
  enabled: boolean;
};

export type UserMigrationData = {
  cognitoUser: CognitoUser;
  sameEmailUsers: CenterDynamoUser[];
  user: CenterDynamoUser;
};
