import { TokenExpiredError } from "jsonwebtoken";

import type { IContext } from "@core/common";
import type { ApiGateway } from "@core/service";

import { UnauthorizedError } from "../errors";
import type { ITokenVerifier, JWTPayload } from "../types";

export abstract class BaseTokenVerifier<T extends JWTPayload> implements ITokenVerifier<T> {
  protected constructor(protected readonly ctx: IContext) {}

  public verify(token: string, event: ApiGateway.IAuthorizerEvent): T {
    let verifiedPayload: T;
    try {
      verifiedPayload = this.verifyTokenCore(token, event);
    } catch (error) {
      if (error instanceof TokenExpiredError) {
        this.ctx.logger.verbose("Token is expired.");
        throw new UnauthorizedError();
      }

      throw error;
    }

    if (verifiedPayload.exp && verifiedPayload.exp > Date.now()) {
      this.ctx.logger.verbose("Token is expired.");
      throw new UnauthorizedError();
    }

    return verifiedPayload;
  }

  protected abstract verifyTokenCore(token: string, event: ApiGateway.IAuthorizerEvent): T;
}
