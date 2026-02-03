import _ from "lodash";

import {
  ApiResponse,
  CIDError,
  UserAdapter,
  Utils,
  type IContext,
  type IUser,
  type IUserWithData,
} from "@core/common";
import { getDBClient, type IDBEventItem, type IDBReadOptions } from "@core/dynamodb";

export const USERS_TABLE = "UsersMapping";
type UserSSOInfo = {
  ID: string;
  firstName: string;
  lastName: string;
  orgID: string;
};

export class Users {
  static async getUserSSOInfoByEmail_private(email, ctx): Promise<UserSSOInfo> {
    ctx.user.orgID = "*"; // we have no orgID in this context so we use special value
    const request = Utils.getLambdaServiceRequest(
      "users",
      3,
      0,
      "GET",
      "/v3.0/ssoinfo/{email}/private",
      ctx,
    );
    request.pathParams = { email };
    const userSSOInfo = await request.send();
    ctx.logger.verbose("getUserSSOInfoByEmail: ", userSSOInfo);
    return userSSOInfo;
  }

  static async getUserById(ctx: IContext, userId: string): Promise<IUser> {
    ctx.logger.verbose(`Getting user ${userId} from DB`);
    const db = ctx.params!.dbClient;

    const user: IDBEventItem = await db.get(USERS_TABLE, { key: userId });

    return UserAdapter.transformUser(user as unknown as IUserWithData);
  }

  static async getUsersByLoginID(
    ctx: IContext,
    loginID: string,
  ): Promise<
    Pick<
      IUser,
      "ID" | "orgID" | "firstName" | "lastName" | "loginRestricted" | "loginDecommissioned"
    >[]
  > {
    try {
      ctx.logger.verbose(`Getting users ${loginID} from DB...`);
      const db = getDBClient(ctx);
      const params: IDBReadOptions = {
        indexName: "loginID-index",
        key: { loginID },
        attributes: [
          "ID",
          "orgID",
          "firstName",
          "lastName",
          "loginRestricted",
          "loginDecommissioned",
        ],
        filter: {
          archived: {
            "<>": true,
          },
        },
      };
      const users = await db.read<IUserWithData>(USERS_TABLE, params);
      if (users.length === 0) {
        throw ApiResponse.notFound();
      }

      return users;
    } catch (err) {
      if ((err as ApiResponse).statusCode === 404) {
        throw err;
      }
      ctx.logger.error(`Failed to retrieve user with ID ${loginID}`, {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }
  }
}
