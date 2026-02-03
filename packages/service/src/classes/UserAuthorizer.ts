import type { DocumentClient } from "aws-sdk/clients/dynamodb";
import _ from "lodash";

import {
  ApiResponse,
  AWSUtils,
  CIDError,
  FeatureTogglesV2,
  UserAdapter,
  type IContext,
  type IUser,
  type IUserExternal,
} from "@core/common";

const USERS_TABLE = "UsersMapping";

export class UserAuthorizer {
  private static _dbInstance: DocumentClient | undefined = undefined;

  private static getDBInstance(ctx: IContext) {
    UserAuthorizer._dbInstance ??= AWSUtils.createDynamoDB(ctx);
    return UserAuthorizer._dbInstance;
  }

  static async getUserForAuthorizer(userID: string, ctx: IContext): Promise<IUserExternal | null> {
    try {
      ctx.logger.verbose(`authorizer called for ${userID}`);

      const getUserResult = await UserAuthorizer.getUser(userID, ctx);

      const user: IUser = UserAdapter.transformUser(getUserResult?.Item);
      if (_.isEmpty(user)) {
        return null;
      }

      // Add the feature toggles for this user.
      user.toggles = (await FeatureTogglesV2.getForUser(user, ctx)) as string[];
      return UserAuthorizer.formatUserForReturn(user);
    } catch (err) {
      if (err instanceof Error && err.message === "Missing key.") throw ApiResponse.notFound();
      ctx.logger.warn("Unexpected error", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }

  static async getUser(userID: string, ctx: IContext): Promise<any> {
    ctx.logger.verbose("Getting user from DB...", { userID });
    try {
      const tableName = `${USERS_TABLE}_${ctx.env}`;
      const db = UserAuthorizer.getDBInstance(ctx);
      const params: any = {
        TableName: tableName,
        Key: { key: userID },
      };

      return await db.get(params).promise();
    } catch (err) {
      ctx.logger.error(`Failed to retrieve user with ID ${userID}`, {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }

  private static formatUserForReturn(user: IUser): IUserExternal {
    const formattedUser = user as unknown as IUserExternal & {
      billingAddress?: any;
      changes?: unknown;
    };

    if (_.isArray(user.cards) && formattedUser.cards && formattedUser.cards.length > 0) {
      formattedUser.cards = formattedUser.cards.map((card) => {
        return _.isString(card) ? { ID: card } : card;
      });
    }

    if (Object.prototype.hasOwnProperty.call(formattedUser, "changes")) {
      delete formattedUser.changes;
    }

    if (formattedUser.billingAddress) {
      const isNullBillingAddress = Object.keys(formattedUser.billingAddress).every((item) => {
        return formattedUser.billingAddress?.[item] === null;
      });
      if (isNullBillingAddress) {
        delete formattedUser.billingAddress;
      } else {
        Object.keys(user.billingAddress as any).forEach((item) => {
          if (formattedUser.billingAddress?.[item] === null) {
            formattedUser.billingAddress[item] = "";
          }
        });
      }
    }

    // Add defaults to user
    return UserAuthorizer.addDefaults(formattedUser);
  }

  private static addDefaults(user: IUserExternal): IUserExternal {
    const defaults: Partial<IUserExternal> = {
      avatarBackgroundColor: "#5E9693",
    };

    for (const [field, value] of Object.entries(defaults)) {
      user[field] ||= value;
    }

    return user;
  }
}
