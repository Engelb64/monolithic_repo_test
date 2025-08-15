import type { CognitoIdentityServiceProvider } from "aws-sdk";

import { CIDError, type IContext, type IRequest } from "@core/common";

// NOTE:  v5.5.1 will not build if we use import. It will for 4.x, but then we get
//        package-sync errors. Using the following allows us to stay on the 5.5.1
//        version, while also passing package-sync check.
//
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { ObjectId } = require("bson");

type UpdateUserOrgIDAndUserIDInput = {
  newOrgID: string;
  newUserID: string;
  username: string;
};

type UpdateUserNameInput = {
  email: string;
  firstName: string;
  lastName: string;
};

export const MINIMUM_PASSWORD_LENGTH = 12;

export class Cognito {
  private static _cognitoConfig;

  private static async getConfig(ctx: IContext): Promise<any> {
    if (!Cognito._cognitoConfig) {
      Cognito._cognitoConfig = await ctx.queryConfig("cognito.json");
    }

    return Cognito._cognitoConfig;
  }

  // eslint-disable-next-line max-params
  static async createUser(
    request: Pick<IRequest, "requestBody">,
    orgID: string,
    userID: string | null,
    ctx: IContext,
  ): Promise<{ ID: string }> {
    const { requestBody } = request;
    const loginID = requestBody.loginID.toLowerCase();
    const centerUserID = userID ?? new ObjectId().toString();
    const config = await Cognito.getConfig(ctx);
    const payload = {
      MessageAction: "SUPPRESS",
      UserPoolId: config.userPoolID,
      Username: loginID,
      UserAttributes: [
        { Name: "email", Value: loginID },
        { Name: "name", Value: `${requestBody.lastName}, ${requestBody.firstName}` },
        { Name: "custom:orgid", Value: orgID },
        { Name: "custom:userid", Value: centerUserID },
      ],
    };
    const account: CognitoIdentityServiceProvider.AdminCreateUserResponse =
      // @ts-expect-error TS18048
      await ctx.params.CognitoClient.adminCreateUser(payload).promise();

    ctx.logger.verbose(`User ${loginID} created in Cognito with ID ${centerUserID}.`, { account });

    try {
      await Cognito.setPassword(requestBody.password, loginID, ctx);
    } catch (err) {
      await Cognito.deleteUser(loginID, ctx);
      throw err;
    }

    return { ID: centerUserID };
  }

  static async setPassword(password: string, username: string, ctx: IContext) {
    const usernameLowerCase = username.toLowerCase();
    const config = await Cognito.getConfig(ctx);
    const payload = {
      UserPoolId: config.userPoolID,
      Username: usernameLowerCase,
      Password: password,
      Permanent: true,
    };

    ctx.logger.verbose(`User ${usernameLowerCase} setting password in Cognito.`);
    // @ts-expect-error TS18048
    await ctx.params.CognitoClient.adminSetUserPassword(payload)
      .promise()
      .catch((err) => {
        ctx.logger.error(`Error on setting user ${usernameLowerCase} password`, { error: err });
        throw err;
      });
    ctx.logger.verbose("Cognito set password success");
  }

  static async deleteUser(username: string, ctx: IContext) {
    const usernameLowerCase = username.toLowerCase();
    const config = await Cognito.getConfig(ctx);
    const payload = {
      UserPoolId: config.userPoolID,
      Username: usernameLowerCase,
    };

    await Cognito.blockUser(usernameLowerCase, ctx);
    // @ts-expect-error TS18048
    await ctx.params.CognitoClient.adminDeleteUser(payload)
      .promise()
      .catch((err) => {
        if (err.code === "UserNotFoundException") {
          ctx.logger.error(`Failed to remove user ${usernameLowerCase}. Not found.`, {
            error: err,
          });
          return null;
        }

        ctx.logger.error(`Error on removing user ${usernameLowerCase}`, { error: err });
        throw err;
      });
  }

  static async updateUserEmail(username: string, email: string, ctx: IContext) {
    const usernameLowerCase = username.toLowerCase();
    const config = await Cognito.getConfig(ctx);
    const payload = {
      UserPoolId: config.userPoolID,
      Username: usernameLowerCase,
      UserAttributes: [{ Name: "email", Value: email.toLowerCase() }],
    };

    // @ts-expect-error TS18048
    await ctx.params.CognitoClient.adminUpdateUserAttributes(payload)
      .promise()
      .catch((err) => {
        ctx.logger.error(`Error on updating email for user ${usernameLowerCase}`, { error: err });
        throw err;
      });
  }

  static async userGlobalSignOut(username: string, ctx: IContext) {
    const usernameLowerCase = username.toLowerCase();
    const config = await Cognito.getConfig(ctx);
    const payload = {
      UserPoolId: config.userPoolID,
      Username: usernameLowerCase,
    };

    // @ts-expect-error TS18048
    await ctx.params.CognitoClient.adminUserGlobalSignOut(payload)
      .promise()
      .catch((err) => {
        ctx.logger.error(`Error on signing out user ${usernameLowerCase}`, { error: err });
        throw err;
      });
  }

  static async blockUser(username: string, ctx: IContext) {
    const usernameLowerCase = username.toLowerCase();
    const config = await Cognito.getConfig(ctx);
    const payload = {
      UserPoolId: config.userPoolID,
      Username: usernameLowerCase,
    };

    // @ts-expect-error TS18048
    await ctx.params.CognitoClient.adminDisableUser(payload)
      .promise()
      .catch((err) => {
        if (err.code === "UserNotFoundException") {
          ctx.logger.error(`Failed to disable user ${usernameLowerCase}. Not found.`, {
            error: err,
          });
          return null;
        }

        ctx.logger.error(`Error on updating email for user ${usernameLowerCase}`, { error: err });
        throw err;
      });
  }

  static async unblockUser(username: string, ctx: IContext) {
    const usernameLowerCase = username.toLowerCase();
    const config = await Cognito.getConfig(ctx);
    const payload = {
      UserPoolId: config.userPoolID,
      Username: usernameLowerCase,
    };

    // @ts-expect-error TS18048
    await ctx.params.CognitoClient.adminEnableUser(payload)
      .promise()
      .catch((err) => {
        if (err.code === "UserNotFoundException") {
          ctx.logger.error(`Failed to disable user ${usernameLowerCase}. Not found.`, {
            error: err,
          });
          return null;
        }

        ctx.logger.error(`Error on updating email for user ${usernameLowerCase}`, { error: err });
        throw err;
      });
  }

  static async getUser(
    username: string,
    ctx: IContext,
  ): Promise<CognitoIdentityServiceProvider.AdminGetUserResponse> {
    const usernameLowerCase = username.toLowerCase();
    const config = await Cognito.getConfig(ctx);
    const payload = {
      UserPoolId: config.userPoolID,
      Username: usernameLowerCase,
    };

    try {
      // @ts-expect-error TS18048
      const user = await ctx.params.CognitoClient.adminGetUser(payload).promise();
      return user;
    } catch (err) {
      // @ts-expect-error TS18046
      if (err.code === "UserNotFoundException") {
        ctx.logger.warn(`Failed to get user ${usernameLowerCase}. Not found.`, { error: err });
        // @ts-expect-error TS2322
        return null;
      }

      ctx.logger.error(`Error on getting user ${usernameLowerCase}`, { error: err });
      throw err;
    }
  }

  static async updateUserOrgIDAndUserID(
    ctx: IContext,
    { username, newOrgID, newUserID }: UpdateUserOrgIDAndUserIDInput,
  ) {
    const usernameLowerCase = username.toLowerCase();
    const config = await Cognito.getConfig(ctx);
    const payload = {
      UserPoolId: config.userPoolID,
      Username: usernameLowerCase,
      UserAttributes: [
        { Name: "custom:orgid", Value: newOrgID },
        { Name: "custom:userid", Value: newUserID },
      ],
    };

    // @ts-expect-error TS18048
    await ctx.params.CognitoClient.adminUpdateUserAttributes(payload)
      .promise()
      .catch((err) => {
        ctx.logger.error(`Error on updating orgID and userID for user ${usernameLowerCase}`, {
          error: err,
        });
        throw err;
      });
  }

  static async updateUsername(ctx: IContext, input: UpdateUserNameInput) {
    const username = input.email.trim().toLowerCase();
    const config = await Cognito.getConfig(ctx);
    const payload = {
      UserPoolId: config.userPoolID,
      Username: username,
      UserAttributes: [{ Name: "name", Value: `${input.lastName}, ${input.firstName}` }],
    };
    try {
      await ctx.params?.CognitoClient.adminUpdateUserAttributes(payload).promise();
    } catch (err) {
      ctx.logger.error(`Error on updating name for user ${username}`, {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }
}
