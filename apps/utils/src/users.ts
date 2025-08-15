import type { CognitoIdentityServiceProvider } from "aws-sdk";
import type { AdminSetUserPasswordRequest } from "aws-sdk/clients/cognitoidentityserviceprovider";

import { ApiResponse, AWSUtils, type Api, type IContext } from "@core/common";

type SetPasswordBody = {
  login: string;
  password: string;
}[];

export class Users {
  private static cognitoClient: CognitoIdentityServiceProvider;

  private static getCognitoClient() {
    if (!Users.cognitoClient) {
      Users.cognitoClient = AWSUtils.createCognito();
    }

    return Users.cognitoClient;
  }

  static async setPassword(request: Api.IRequest, ctx: IContext) {
    if (ctx.env === "prod") {
      return ApiResponse.forbidden("Cannot do that in PROD!");
    }

    const list: SetPasswordBody = request.requestBody;

    if (!list || !Array.isArray(list)) {
      return ApiResponse.requestBodyRequired();
    }

    const client = Users.getCognitoClient();
    const errors: {
      error: { code; message; name };
      login: string;
      password: string;
    }[] = [];
    const updatedPasswords: {
      login: string;
      password: string;
    }[] = [];

    ctx.logger.verbose("Setting passwords for users:", { users: list.map((u) => u.login) });

    for (const data of list) {
      if (!ctx.config?.cognitoUserPools?.mainUserPoolID) {
        return ApiResponse.notFound("cannot find mainUserPoolID");
      }
      const setPasswordCommand: AdminSetUserPasswordRequest = {
        UserPoolId: ctx.config?.cognitoUserPools?.mainUserPoolID,
        Username: data.login,
        Permanent: true,
        Password: data.password,
      };

      try {
        await client.adminSetUserPassword(setPasswordCommand).promise();
        updatedPasswords.push(data);
      } catch (error) {
        errors.push({
          ...data,
          // @ts-expect-error this needs to be looked at
          error: { name: error.name, code: error.code, message: error.message },
        });
      }
    }

    return ApiResponse.ok({ updatedPasswords, errors });
  }
}
