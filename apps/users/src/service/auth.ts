import moment from "moment";

import type { IContext, IUser } from "@core/common";
import { protectValue, unprotectValue } from "@core/common/src/namespaces/Crypto";
import { ApiResponse } from "@core/service";

import { Cognito, MINIMUM_PASSWORD_LENGTH } from "./cognito";

export type IPasswordResetPayload = {
  code: string;
  loginID: string;
};

export class Auth {
  static createSignedPasswordResetCode(signer: string, loginID: string, code: string): string {
    // create signed string that we can recognize when passed to other API's (like /resetpassword)
    // it will be cryptographically impossible to fake and will detect tampering
    // if expiry timeout is requested, it will be include and that must be enforced at decrypt time
    const response: IPasswordResetPayload = {
      loginID,
      code,
    };

    return protectValue(JSON.stringify(response), signer);
  }

  static decryptSignedPasswordResetCode(signer: string, encrypted: string): IPasswordResetPayload {
    const clearText = unprotectValue(encrypted, signer);
    return JSON.parse(clearText);
  }

  static decodePasswordResetCode(encrypted: string): IPasswordResetPayload {
    if (!process.env.USER_PASSWORD_RESET_KEY) {
      throw new Error("USER_PASSWORD_RESET_KEY env var is not set!");
    }
    return Auth.decryptSignedPasswordResetCode(process.env.USER_PASSWORD_RESET_KEY, encrypted);
  }

  // eslint-disable-next-line max-params
  static createPasswordResetLink(
    ctx: IContext,
    loginID: string,
    token: string,
    expiresAt: number | null = null,
  ): string {
    //Build the signed URI.
    // https://my.app-center.com/password/reset
    const prefix = ctx.env === "prod" ? "my" : ctx.env;
    const baseURI = `https://${prefix}.app-center.com`;

    // not all links should expire
    let expiryTimestamp: string;

    // two cases: first time through, or just reset
    const directive = expiresAt ? "reset" : "create";

    if (expiresAt && expiresAt > 0) {
      expiryTimestamp = moment(expiresAt).toISOString();
    }

    if (!process.env.USER_PASSWORD_RESET_KEY) {
      throw new Error("USER_PASSWORD_RESET_KEY env var is not set!");
    }
    const code = Auth.createSignedPasswordResetCode(
      process.env.USER_PASSWORD_RESET_KEY,
      loginID,
      token,
    );
    let url = `${baseURI}/password/${directive}?loginid=${loginID}&code=${code}`;
    // @ts-expect-error TS2454
    if (expiryTimestamp) {
      url = url + `&expiry=${expiryTimestamp}`;
    }
    return url;
  }

  static async setPassword(user: IUser, password: string, ctx: IContext) {
    ctx.logger.verbose(`Setting password in Cognito for user ${user.loginID}...`);

    try {
      await Cognito.setPassword(password, user.loginID, ctx);
      ctx.logger.verbose("Password set successfully.");
      return;
    } catch (err) {
      // @ts-expect-error TS18046
      if (err.code === "UserNotFoundException") {
        ctx.logger.verbose(`User ${user.loginID} not found in Cognito. Migrating...`);

        const cognitoRequest = {
          requestBody: {
            emailAddress: user.emailAddress,
            loginID: user.loginID,
            password,
            firstName: user.firstName,
            lastName: user.lastName,
          },
        };

        try {
          await Cognito.createUser(cognitoRequest, user.orgID, user.ID, ctx);
          return;
        } catch (e) {
          // @ts-expect-error TS18046
          if (e.code === "InvalidPasswordException") {
            throw ApiResponse.invalidRequest(
              `The password must be at least ${MINIMUM_PASSWORD_LENGTH} characters long, and contain an upper and lower-case letter, a number, and a special character.`,
            );
          }

          ctx.logger.error("Failed to migrate user to Cognito.", { error: e });
          // @ts-expect-error TS18046
          throw ApiResponse.fromStatusCode(e.statusCode, e.message);
        }
        // @ts-expect-error TS18046
      } else if (err.code === "InvalidPasswordException") {
        throw ApiResponse.invalidRequest(
          `The password must be at least ${MINIMUM_PASSWORD_LENGTH} characters long, and contain an upper and lower-case letter, a number, and a special character.`,
        );
      }

      ctx.logger.error("Failed to set password in Cognito.", { error: err });
      // @ts-expect-error TS18046
      throw ApiResponse.fromStatusCode(err.statusCode, err.message);
    }
  }
}
