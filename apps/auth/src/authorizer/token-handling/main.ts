import { decode } from "jsonwebtoken";

import { FronteggClient } from "@core/auth-provider";
import { Config, type IContext } from "@core/common";
import type { ApiGateway } from "@core/service";
import type { CognitoConfig } from "@core/service/src/classes/Cognito";

import { UnauthorizedError } from "../errors";
import { CognitoTokenUserInfoExtractor } from "../token-user-info-extractors/cognitoTokenUserInfoExtractor";
import { FronteggTokenUserInfoExtractor } from "../token-user-info-extractors/fronteggTokenUserInfoExtractor";
import { CognitoTokenVerifier } from "../token-verifiers/cognitoTokenVerifier";
import { FronteggTokenVerifier } from "../token-verifiers/fronteggTokenVerifier";
import { type HandleCognitoTokenInput, type UserInfo } from "../types";

export const handleToken = async (
  ctx: IContext,
  token: string,
  event: ApiGateway.IAuthorizerEvent,
): Promise<UserInfo> => {
  const decodedToken = decode(token, { complete: true });
  if (!decodedToken) {
    throw new UnauthorizedError();
  }

  if (
    typeof decodedToken.payload === "object" &&
    decodedToken.payload.aud === process.env.FRONTEGG_API_CLIENT_ID
  ) {
    return await handleFronteggToken(ctx, token, event);
  }

  return await handleCognitoToken(ctx, {
    token,
    event,
    decodedToken,
  });
};

const handleFronteggToken = (
  ctx: IContext,
  token: string,
  event: ApiGateway.IAuthorizerEvent,
): Promise<UserInfo> => {
  const authProvider = new FronteggClient({
    clientID: process.env.FRONTEGG_API_CLIENT_ID,
    secret: process.env.FRONTEGG_API_KEY,
    logger: ctx.logger,
  });

  const verifiedPayload = new FronteggTokenVerifier(ctx).verify(token, event);

  return new FronteggTokenUserInfoExtractor(authProvider).extractUserInfo(verifiedPayload);
};

const handleCognitoToken = async (
  ctx: IContext,
  { token, event, decodedToken }: HandleCognitoTokenInput,
): Promise<UserInfo> => {
  ctx.logger.verbose("Getting Cognito config...");

  const cognitoConfig = ctx.queryConfig
    ? await ctx.queryConfig<CognitoConfig>("cognito.json")
    : await Config.get<CognitoConfig>(ctx, "cognito.json");

  if (!cognitoConfig) {
    throw "Could not find cognito config";
  }

  if (!decodedToken.header.kid) {
    throw "Could not find key ID in token header";
  }

  const verifiedPayload = new CognitoTokenVerifier(
    ctx,
    cognitoConfig,
    decodedToken.header.kid,
  ).verify(token, event);

  return new CognitoTokenUserInfoExtractor(ctx, cognitoConfig).extractUserInfo(verifiedPayload);
};
