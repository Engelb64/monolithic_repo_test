import { verify } from "jsonwebtoken";
import jwkToPem from "jwk-to-pem";

import { type IContext } from "@core/common";
import type { ApiGateway } from "@core/service";
import type { CognitoConfig } from "@core/service/src/classes/Cognito";

import { OAUTH_USER_INFO_PATH } from "../constants";
import type { CognitoJWTPayload } from "../types";
import { BaseTokenVerifier } from "./baseTokenVerifier";

export class CognitoTokenVerifier extends BaseTokenVerifier<CognitoJWTPayload> {
  public constructor(
    ctx: IContext,
    private readonly cognitoConfig: CognitoConfig,
    private readonly keyID: string,
  ) {
    super(ctx);
  }

  protected verifyTokenCore(token: string, event: ApiGateway.IAuthorizerEvent): CognitoJWTPayload {
    const key = this.cognitoConfig.keys.find((k) => k.kid === this.keyID);
    if (!key) {
      throw "Could not find JWK";
    }

    const cert = jwkToPem(key as unknown as jwkToPem.JWK);
    const payload = verify(token, cert) as CognitoJWTPayload;

    if (payload.token_use === "id") {
      return payload;
    }

    // We use this token type only for a specific endpoint /oauth/v3.0/oauth2/userinfo used by Spotnana iframe SSO
    if (payload.token_use === "access" && event.methodArn.endsWith(OAUTH_USER_INFO_PATH)) {
      return payload;
    }

    // Using 'access' token type for other endpoints is not allowed. Eating this case here
    throw `Invalid "token_use" value: ${payload.token_use}. Must be "id" or "access"`;
  }
}
