import type { AuthProviderClient } from "@core/auth-provider";

import type { FronteggJWTPayload, ITokenUserInfoExtractor, UserInfo } from "../types";

export class FronteggTokenUserInfoExtractor implements ITokenUserInfoExtractor<FronteggJWTPayload> {
  constructor(private readonly authProvider: AuthProviderClient) {}

  public async extractUserInfo(payload: FronteggJWTPayload): Promise<UserInfo> {
    let dynamoUserID: string | undefined;
    let fronteggUserID: string | undefined;

    if (payload.type === "userToken") {
      dynamoUserID = payload.metadata?.[payload.tenantId];
      fronteggUserID = payload.sub;
    } else if (payload.type === "userApiToken") {
      dynamoUserID = payload.userMetadata?.[payload.tenantId];
      fronteggUserID = payload.userId;
    }

    if (!dynamoUserID || !fronteggUserID) {
      throw new Error(`Invalid payload in token of type ${payload.type}`);
    }

    const fronteggUser = await this.authProvider.getUserByID(fronteggUserID);
    if (!fronteggUser) {
      throw new Error(`User with ID ${fronteggUserID} not found in the auth provider`);
    }

    return {
      dynamoUserID,
      isEnabledInAuthProvider: fronteggUser.isEnabled,
      userAlias: payload.email,
      authProviderKind: "frontegg",
    };
  }
}
