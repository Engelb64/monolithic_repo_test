import type { IContext } from "@core/common";
import { Cognito, type CognitoConfig } from "@core/service/src/classes/Cognito";

import { COGNITO_USER_ID_CLAIM } from "../constants";
import type { CognitoJWTPayload, ITokenUserInfoExtractor, UserInfo } from "../types";

export class CognitoTokenUserInfoExtractor implements ITokenUserInfoExtractor<CognitoJWTPayload> {
  public constructor(
    private readonly ctx: IContext,
    private readonly cognitoConfig: CognitoConfig,
  ) {}

  public async extractUserInfo(payload: CognitoJWTPayload): Promise<UserInfo> {
    const userAlias = payload.email ?? payload.sub;
    const cognitoUser = await Cognito.getUser(userAlias, this.cognitoConfig.userPoolID, this.ctx);
    const isEnabled = cognitoUser.Enabled ?? false;

    if (payload.token_use === "id") {
      return {
        dynamoUserID: payload[COGNITO_USER_ID_CLAIM],
        userAlias,
        isEnabledInAuthProvider: isEnabled,
        authProviderKind: "cognito",
      };
    }

    if (payload.token_use === "access") {
      const attributes = cognitoUser.UserAttributes;
      const userID = attributes?.find((attr) => attr.Name === COGNITO_USER_ID_CLAIM)?.Value;
      if (!userID) {
        throw "User ID not found in Cognito user attributes";
      }

      return {
        dynamoUserID: userID,
        userAlias,
        isEnabledInAuthProvider: isEnabled,
        authProviderKind: "cognito",
      };
    }

    throw "Unsupported token_use";
  }
}
