import type { Jwt } from "jsonwebtoken";

import type { ApiGateway } from "@core/service";

type BaseJWTPayload = {
  email: string;
  exp: number;
  sub: string;
};

export type CognitoJWTPayload = BaseJWTPayload & {
  ["custom:userid"]: string;
  token_use: string;
};

type FronteggUserTokenPayload = {
  metadata: Record<string, string>;
  tenantId: string;
  type: "userToken";
};

type FronteggUserApiTokenPayload = {
  tenantId: string;
  type: "userApiToken";
  userId: string;
  userMetadata: Record<string, string>;
};

type FronteggTenantApiTokenPayload = {
  type: "tenantApiToken";
};

export type FronteggJWTPayload = BaseJWTPayload &
  (FronteggUserTokenPayload | FronteggUserApiTokenPayload | FronteggTenantApiTokenPayload);

export type JWTPayload = CognitoJWTPayload | FronteggJWTPayload;

export type UAParserFunction = (userAgent: string) => {
  browser?: {
    name: string;
    version: string;
  };
  engine?: {
    name: string;
    version: string;
  };
  os?: {
    name: string;
    version: string;
  };
} | null;

export type DynamoUserID = string;

export type UserInfo = {
  authProviderKind: "cognito" | "frontegg";
  dynamoUserID: string;
  isEnabledInAuthProvider: boolean;
  userAlias: string;
};

export type HandleCognitoTokenInput = {
  decodedToken: Jwt;
  event: ApiGateway.IAuthorizerEvent;
  token: string;
};

export type ITokenVerifier<T extends JWTPayload> = {
  verify(token: string, event: ApiGateway.IAuthorizerEvent): T;
};

export type ITokenUserInfoExtractor<T extends JWTPayload> = {
  extractUserInfo(payload: T): Promise<UserInfo>;
};
