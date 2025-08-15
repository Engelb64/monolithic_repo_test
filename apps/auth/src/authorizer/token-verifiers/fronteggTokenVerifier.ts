import { verify } from "jsonwebtoken";

import type { IContext } from "@core/common";
import type { ApiGateway } from "@core/service";

import { OAUTH_USER_INFO_PATH } from "../constants";
import { UnauthorizedError } from "../errors";
import type { FronteggJWTPayload } from "../types";
import { BaseTokenVerifier } from "./baseTokenVerifier";

export class FronteggTokenVerifier extends BaseTokenVerifier<FronteggJWTPayload> {
  constructor(ctx: IContext) {
    super(ctx);
  }

  protected verifyTokenCore(token: string, event: ApiGateway.IAuthorizerEvent): FronteggJWTPayload {
    if (!process.env.FRONTEGG_JWT_PUBLIC_KEY) {
      this.ctx.logger.error("FRONTEGG_JWT_PUBLIC_KEY is not set");

      throw new UnauthorizedError();
    }

    const payload = verify(token, process.env.FRONTEGG_JWT_PUBLIC_KEY) as FronteggJWTPayload;
    if (payload.type === "userToken") {
      return payload;
    }

    if (payload.type === "userApiToken" && event.methodArn.endsWith(OAUTH_USER_INFO_PATH)) {
      return payload;
    }

    throw `Unsupported token type: ${payload.type}`;
  }
}
