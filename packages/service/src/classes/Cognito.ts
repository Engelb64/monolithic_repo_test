import { CognitoIdentityServiceProvider } from "aws-sdk";

import type { IContext } from "@core/common";

export type CognitoConfig = {
  keys: Record<string, string>[];
  userPoolID: string;
};

export class Cognito {
  static async getUser(
    cognitoUserID: string,
    userPoolID: string,
    ctx: IContext,
  ): Promise<CognitoIdentityServiceProvider.Types.AdminGetUserResponse> {
    const payload = {
      UserPoolId: userPoolID,
      Username: cognitoUserID,
    };

    const cognitoObject = new CognitoIdentityServiceProvider({
      region: ctx.config?.region,
    });
    const response = await cognitoObject.adminGetUser(payload).promise();

    return response;
  }
}
