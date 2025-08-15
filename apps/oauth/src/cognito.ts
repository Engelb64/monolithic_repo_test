import type { CognitoIdentityServiceProvider } from "aws-sdk";
import _ from "lodash";

import { CIDError, Utils, type IContext, type IUser } from "@core/common";

import { Mongo } from "./mongo";

export class Cognito {
  private static _cognitoConfig;

  private static async getConfig(ctx: IContext): Promise<any> {
    if (!Cognito._cognitoConfig) {
      Cognito._cognitoConfig = await ctx.queryConfig("cognito.json");
    }

    return Cognito._cognitoConfig;
  }

  private static formatFullNameAttribute({
    firstName,
    lastName,
  }: Pick<IUser, "firstName" | "lastName">) {
    return `${lastName}, ${firstName}`;
  }

  static async createUser(user: IUser, password: string, ctx: IContext): Promise<{ ID: string }> {
    const loginID = user.loginID.toLowerCase();
    const config = await Cognito.getConfig(ctx);
    const payload = {
      MessageAction: "SUPPRESS",
      UserPoolId: config.userPoolID,
      Username: loginID,
      UserAttributes: [
        { Name: "email", Value: loginID },
        { Name: "name", Value: Cognito.formatFullNameAttribute(user) },
        { Name: "custom:orgid", Value: user.orgID },
        { Name: "custom:userid", Value: user.ID },
      ],
    };
    const account: CognitoIdentityServiceProvider.AdminCreateUserResponse =
      // @ts-expect-error TS18048
      await ctx.params.CognitoClient.adminCreateUser(payload).promise();

    ctx.logger.verbose(`User ${loginID} created in Cognito with ID ${user.ID}.`, { account });

    await Cognito.setPassword({ password, userID: loginID, userPoolID: config.userPoolID, ctx });
    return { ID: user.ID };
  }

  static async setPassword({
    password,
    userID,
    userPoolID,
    ctx,
  }: {
    ctx: IContext;
    password: string;
    userID: string;
    userPoolID: string;
  }) {
    const payload = {
      UserPoolId: userPoolID,
      Username: userID,
      Password: password,
      Permanent: true,
    };

    ctx.logger.verbose(`Setting the password in Cognito for ${userID}.`);
    // @ts-expect-error TS18048
    await ctx.params.CognitoClient.adminSetUserPassword(payload)
      .promise()
      .catch((err) => {
        ctx.logger.error(`Error on setting user ${userID} password`, {
          error: CIDError.exposeErrorProperties(err),
        });
        throw err;
      });
    ctx.logger.verbose("Cognito set password success");
  }

  static async getTokenFor(
    userName: string,
    password: string,
    ctx: IContext,
  ): Promise<CognitoIdentityServiceProvider.Types.AdminInitiateAuthResponse> {
    const usernameLowerCase = userName.toLowerCase();
    const config = await Cognito.getConfig(ctx);
    const payload = {
      UserPoolId: config.userPoolID,
      AuthFlow: "ADMIN_USER_PASSWORD_AUTH",
      ClientId: config.clientID,
      AuthParameters: {
        USERNAME: usernameLowerCase,
        PASSWORD: password,
      },
    };
    ctx.logger.verbose(`Getting access token for ${usernameLowerCase} from Cognito.`);
    // @ts-expect-error TS18048
    const tokenResponse = await ctx.params.CognitoClient.adminInitiateAuth(payload).promise();
    ctx.logger.verbose("Cognito getToken response: ", tokenResponse);
    return tokenResponse;
  }

  static async refreshToken(
    token: string,
    ctx: IContext,
  ): Promise<CognitoIdentityServiceProvider.Types.AdminInitiateAuthResponse> {
    const config = await Cognito.getConfig(ctx);
    const payload = {
      UserPoolId: config.userPoolID,
      AuthFlow: "REFRESH_TOKEN_AUTH",
      ClientId: config.clientID,
      AuthParameters: {
        REFRESH_TOKEN: token,
      },
    };
    // @ts-expect-error TS18048
    const tokenResponse = await ctx.params.CognitoClient.adminInitiateAuth(payload).promise();
    return tokenResponse;
  }

  static async getUser(
    cognitoUserID: string,
    ctx: IContext,
  ): Promise<CognitoIdentityServiceProvider.Types.AdminGetUserResponse> {
    const usernameLowerCase = cognitoUserID.toLowerCase();
    const config = await Cognito.getConfig(ctx);
    const { userPoolID } = config;
    const payload = {
      UserPoolId: userPoolID,
      Username: usernameLowerCase,
    };

    // @ts-expect-error TS18048
    const response = await ctx.params.CognitoClient.adminGetUser(payload).promise();

    return response;
  }

  static async verifyChallenge(
    ctx: IContext,
    {
      loginID,
      secretLoginCode,
      session,
    }: { loginID: string; secretLoginCode: string; session: string },
  ) {
    const config = await Cognito.getConfig(ctx);

    const adminRespondToAuthChallengeParams = {
      ChallengeName: "CUSTOM_CHALLENGE",
      ClientId: config.clientID,
      UserPoolId: config.userPoolID,
      ChallengeResponses: {
        USERNAME: loginID.toLowerCase(),
        ANSWER: secretLoginCode,
      },
      Session: session,
    };

    // @ts-expect-error TS18048
    return await ctx.params.CognitoClient.adminRespondToAuthChallenge(
      adminRespondToAuthChallengeParams,
    ).promise();
  }

  static async getTokenByUserLoginID(
    loginID: string,
    ctx: IContext,
  ): Promise<CognitoIdentityServiceProvider.Types.AdminRespondToAuthChallengeResponse> {
    const config = await Cognito.getConfig(ctx);
    const adminInitiateAuthParams = {
      AuthFlow: "CUSTOM_AUTH",
      ClientId: config.clientID,
      UserPoolId: config.userPoolID,
      AuthParameters: {
        USERNAME: loginID.toLowerCase(),
        ChallengeName: "CUSTOM_CHALLENGE",
      },
    };

    const adminInitiateAuthResponse =
      // @ts-expect-error TS18048
      await ctx.params.CognitoClient.adminInitiateAuth(adminInitiateAuthParams).promise();

    const authChallengeData = await Mongo.getAuthChallengeByEmail(ctx, loginID);
    await Mongo.removeAllAuthChallengesByEmail(ctx, loginID);

    const adminRespondToAuthChallengeParams = {
      ChallengeName: "CUSTOM_CHALLENGE",
      ClientId: config.clientID,
      UserPoolId: config.userPoolID,
      ChallengeResponses: {
        USERNAME: loginID.toLowerCase(),
        ANSWER: _.get(authChallengeData, "secretLoginCode"),
      },
      Session: adminInitiateAuthResponse.Session,
    };

    // @ts-expect-error TS18048
    return await ctx.params.CognitoClient.adminRespondToAuthChallenge(
      adminRespondToAuthChallengeParams,
    ).promise();
  }

  static async initiateMagicLinkAuthChallenge(ctx: IContext, loginID: string) {
    const config = await Cognito.getConfig(ctx);
    const adminInitiateAuthParams = {
      AuthFlow: "CUSTOM_AUTH",
      ClientId: config.clientID,
      UserPoolId: config.userPoolID,
      AuthParameters: {
        USERNAME: loginID.toLowerCase(),
        ChallengeName: "CUSTOM_CHALLENGE",
      },
    };

    const adminInitiateAuthResponse =
      // @ts-expect-error TS18048
      await ctx.params.CognitoClient.adminInitiateAuth(adminInitiateAuthParams).promise();

    return adminInitiateAuthResponse;
  }

  static async updateMagicLinkAttribute(ctx: IContext, email: string, value: string) {
    const loginIdLowerCase = email.toLowerCase();
    const config = await Cognito.getConfig(ctx);

    const payload = {
      UserPoolId: config.userPoolID,
      Username: loginIdLowerCase,
      UserAttributes: [{ Name: "custom:ismagiclink", Value: value }],
    };

    await Utils.retry(
      async () => {
        // @ts-expect-error TS18048
        await ctx.params.CognitoClient.adminUpdateUserAttributes(payload)
          .promise()
          .catch((err) => {
            if (
              err.code === "TooManyRequestsException" ||
              err.name === "TooManyRequestsException"
            ) {
              ctx.logger.error(
                `Reached request limit for ${loginIdLowerCase} to update attribute, retrying...`,
                {
                  error: CIDError.exposeErrorProperties(err),
                },
              );
            } else {
              ctx.logger.error(`Error on updating orgID and userID for user ${loginIdLowerCase}`, {
                error: CIDError.exposeErrorProperties(err),
              });
            }
            throw err;
          });
      },
      (ex) => ex.code === "TooManyRequestsException" || ex.name === "TooManyRequestsException",
      5,
    );
  }

  static async isUserEnabled(ctx: IContext, email: string) {
    const cognitoUser = await Cognito.getUser(email, ctx);
    return !!cognitoUser.Enabled;
  }

  static async getMagicLinkAttemptsCount(ctx: IContext, email: string) {
    const cognitoUser = await Cognito.getUser(email, ctx);
    return (
      Number(
        // @ts-expect-error TS18048
        cognitoUser.UserAttributes.find((attr) => attr.Name === "custom:magiclinkattempts")?.Value,
      ) || 0
    );
  }

  static async setMagicLinkAttemptsCount(ctx: IContext, email: string, count: number) {
    const config = await Cognito.getConfig(ctx);
    const payload = {
      UserPoolId: config.userPoolID,
      Username: email.trim().toLowerCase(),
      UserAttributes: [{ Name: "custom:magiclinkattempts", Value: String(count) }],
    };
    await Utils.retry(
      async () => {
        // @ts-expect-error TS18048
        await ctx.params.CognitoClient.adminUpdateUserAttributes(payload)
          .promise()
          .catch((err) => {
            ctx.logger.error(`Error on updating magiclinkattempts ${email}`, {
              error: CIDError.exposeErrorProperties(err),
            });
            throw err;
          });
      },
      (ex) => ex.code === "TooManyRequestsException" || ex.name === "TooManyRequestsException",
      5,
    );
  }

  static async incrementMagicLinkAttemptsCount(ctx: IContext, email: string) {
    const magicLinkAttemptsCount = await Cognito.getMagicLinkAttemptsCount(ctx, email);
    await Cognito.setMagicLinkAttemptsCount(ctx, email, magicLinkAttemptsCount + 1);
  }

  static async updateUserAttributes(
    ctx: IContext,
    loginID: string,
    attributes: Pick<IUser, "ID" | "orgID" | "firstName" | "lastName">,
  ) {
    const { orgID, ID } = attributes;
    const usernameLowerCase = loginID.toLowerCase();
    const config = await Cognito.getConfig(ctx);
    const payload = {
      UserPoolId: config.userPoolID,
      Username: usernameLowerCase,
      UserAttributes: [
        { Name: "custom:orgid", Value: orgID },
        { Name: "custom:userid", Value: ID },
        { Name: "name", Value: Cognito.formatFullNameAttribute(attributes) },
      ],
    };

    await Utils.retry(
      async () => {
        // @ts-expect-error TS18048
        await ctx.params.CognitoClient.adminUpdateUserAttributes(payload)
          .promise()
          .catch((err) => {
            ctx.logger.error(`Error on updating orgID and userID for user ${usernameLowerCase}`, {
              error: CIDError.exposeErrorProperties(err),
            });
            throw err;
          });
      },
      (ex) => ex.code === "TooManyRequestsException" || ex.name === "TooManyRequestsException",
      5,
    );
  }

  static async updateRefreshTokenUserID(
    ctx: IContext,
    username: string,
    refreshTokenUserID: string,
  ) {
    const usernameLowerCase = username.toLowerCase();
    const config = await Cognito.getConfig(ctx);
    const payload = {
      UserPoolId: config.userPoolID,
      Username: usernameLowerCase,
      UserAttributes: [{ Name: "custom:tokenuserid", Value: refreshTokenUserID }],
    };

    await Utils.retry(
      async () => {
        // @ts-expect-error TS18048
        await ctx.params.CognitoClient.adminUpdateUserAttributes(payload)
          .promise()
          .catch((err) => {
            ctx.logger.error(`Error on updating refreshTokenUserID for user ${usernameLowerCase}`, {
              error: CIDError.exposeErrorProperties(err),
            });
            throw err;
          });
      },
      (ex) => ex.code === "TooManyRequestsException" || ex.name === "TooManyRequestsException",
      5,
    );
  }
}
