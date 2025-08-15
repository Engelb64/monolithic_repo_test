import { type ManagementClient } from "auth0";
import type { S3 } from "aws-sdk";

import { AWSUtils, type IContext } from "@core/common";
import { ApiResponse } from "@core/service";

const AUTH_0_CONFIG_FILENAME = "auth0-config.json";

export type IPasswordResetPayload = {
  code: string;
  loginID: string;
};

type InternalManagementClient = InstanceType<typeof ManagementClient>;

export class Auth0 {
  private static async getAuth0Config(ctx: IContext) {
    const configBucket = process.env.CID_CONFIG_BUCKET;
    if (!configBucket) {
      throw ApiResponse.serverError(
        "CID_CONFIG_BUCKET environment variable must be set to use Auth0.",
      );
    }

    const params: S3.GetObjectRequest = {
      Bucket: configBucket,
      Key: AUTH_0_CONFIG_FILENAME,
    };

    ctx.logger.verbose(`Getting ${AUTH_0_CONFIG_FILENAME} from S3...`, params);

    const s3 = AWSUtils.createS3(ctx);
    try {
      const data = await s3.getObject(params).promise();
      if (!data.Body) {
        throw ApiResponse.serverError("No body returned from S3.");
      }

      const config = JSON.parse((data.Body as Buffer).toString());
      ctx.logger.verbose(`Succesfully retrieved ${AUTH_0_CONFIG_FILENAME} from S3.`);
      return config;
    } catch (err) {
      ctx.logger.error(`Error retrieving ${AUTH_0_CONFIG_FILENAME} from S3.`, { error: err });
      throw ApiResponse.serverError(err);
    }
  }

  private static async createManagementClient(ctx: IContext) {
    ctx.logger.verbose("Creating Auth0 management client...");

    const auth0config = await Auth0.getAuth0Config(ctx);

    try {
      // @ts-expect-error TS18048
      const auth0: InternalManagementClient = new ctx.params.Auth0.ManagementClient({
        domain: auth0config.domain,
        clientId: auth0config.clientID,
        clientSecret: auth0config.clientSecret,
        audience: auth0config.baseURI + "/api/v2/",
      });
      ctx.logger.verbose("Auth0 management client created successfully.");
      return auth0;
    } catch (err) {
      ctx.logger.error("Failed to create Auth0 management client.", { error: err });
      throw ApiResponse.serverError(err);
    }
  }

  static async updateUserEmailInAuth0(
    userID: string,
    loginID: string,
    ctx: IContext,
  ): Promise<any> {
    ctx.logger.verbose(`Updating user email in Auth0 for user ID ${userID}...`, {
      loginID: loginID.toLowerCase(),
    });

    const auth0 = await Auth0.createManagementClient(ctx);

    try {
      const { data: user } = await auth0.users.update(
        { id: `auth0|${userID}` },
        {
          email: loginID.toLowerCase(),
          verify_email: false,
        },
      );

      ctx.logger.verbose("Successfully updated user email in Auth0.");
      return user;
    } catch (err) {
      ctx.logger.error("Failed to update user email in Auth0.", { error: err });
      throw err;
    }
  }

  static async blockUser(userID: string, ctx: IContext) {
    ctx.logger.verbose(`Blocking user in Auth0 for user ID ${userID}...`);

    const auth0 = await Auth0.createManagementClient(ctx);

    try {
      const { data: user } = await auth0.users.update({ id: `auth0|${userID}` }, { blocked: true });
      ctx.logger.verbose("Successfully blocked user in Auth0.");
      return user;
    } catch (err) {
      ctx.logger.error("Failed to block user in Auth0.", { error: err });
      throw err;
    }
  }

  static async unblockUser(userID: string, ctx: IContext) {
    ctx.logger.verbose(`Unblocking user in Auth0 for user ID ${userID}...`);

    const auth0 = await Auth0.createManagementClient(ctx);

    try {
      const { data: user } = await auth0.users.update(
        { id: `auth0|${userID}` },
        { blocked: false },
      );
      ctx.logger.verbose("Successfully unblocked user in Auth0.");
      return user;
    } catch (err) {
      ctx.logger.error("Failed to unblock user in Auth0.", { error: err });
      throw err;
    }
  }
}
