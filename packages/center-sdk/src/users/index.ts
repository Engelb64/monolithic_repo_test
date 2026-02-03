import {
  UserBase as User,
  Utils,
  type IContext,
  type IPaginatedResponse,
  type IUser,
} from "@core/common";

import type { IUserFilter } from "./types";

type GetBatchUsersPrivateInput = {
  orgID: string;
  userIDs: string[];
  includeArchived?: boolean;
  properties?: (keyof IUser)[];
};

type GetAllInOrgPrivateInput = {
  archived?: boolean;
  loginID?: string;
  properties?: (keyof IUser)[];
  roles?: string;
  timeout?: number;
};

type GetTravelArrangerUsersInput = {
  userID: string;
  includeArchived?: boolean;
  onlyGuestsTravelers?: boolean;
};

export class Users {
  static async getAllInOrg(ctx: IContext): Promise<IPaginatedResponse<IUser>> {
    const request = Utils.getLambdaServiceRequest("users", 3, 0, "GET", "/v3.0", ctx);
    request.queryParams = { limit: -1 };
    return request.send();
  }

  static getAllUsers(ctx: IContext, filters: IUserFilter): Promise<IPaginatedResponse<IUser>> {
    const {
      onlyCount = false,
      archived = true,
      sortBy = "",
      order = "",
      limit = -1,
      offset,
    } = filters;

    const request = Utils.getLambdaServiceRequest("users", 3, 0, "GET", "/v3.0", ctx);
    request.pathParams = {};
    request.queryParams = {
      count: onlyCount,
      archived,
      sortby: sortBy,
      order,
      limit,
      offset,
    };

    ctx.logger.info("Service-exports: getting Users");
    return request.send();
  }

  static async getAllUserIDsForOrg(ctx: IContext): Promise<string[]> {
    const request = Utils.getLambdaServiceRequest("users", 3, 0, "GET", "/v3.0", ctx);
    request.queryParams = { ids: true };
    return request.send();
  }

  static async getBatchUsers_private(
    ctx: IContext,
    { userIDs, orgID, properties = [], includeArchived = false }: GetBatchUsersPrivateInput,
  ): Promise<IUser[]> {
    const request = Utils.getLambdaServiceRequest(
      "users",
      3,
      0,
      "POST",
      "/v3.0/batch/private",
      ctx,
      {
        httpOptions: {
          timeout: 45000,
        },
      },
    );

    request.body = { userIDs, orgID, properties, includeArchived };
    return request.send();
  }

  /**
   * bypass user-card-org validation - do not call to service public calls
   */
  static async getByID_private(
    userID: string,
    ctx: IContext,
    orgID?: string,
  ): Promise<IUser | undefined> {
    const request = Utils.getLambdaServiceRequest(
      "users",
      3,
      0,
      "GET",
      "/v3.0/{userID}/private",
      ctx,
    );

    request.queryParams = { getaccessdata: "true" };

    if (orgID) {
      request.queryParams.orgid = orgID;
    }

    request.pathParams = { userID };
    const userData: IUser = await request.send();

    return userData && new User(userData);
  }

  static async getUserByID(ctx: IContext, userID: string): Promise<IUser> {
    const request = Utils.getLambdaServiceRequest("users", 3, 0, "GET", "/v3.0/{userID}", ctx);
    request.pathParams = { userID };
    ctx.logger.info("Service-exports: getting User with ID:", userID);
    return request.send();
  }

  static async getAllInOrgPrivate(
    ctx: IContext,
    {
      archived = true,
      properties = [],
      roles = "",
      loginID = "",
      timeout,
    }: GetAllInOrgPrivateInput,
  ): Promise<IUser[]> {
    const request = Utils.getLambdaServiceRequest("users", 3, 0, "GET", "/v3.0/private", ctx);
    request.queryParams = { orgid: ctx.user.orgID, archived, roles };

    if (properties?.length) {
      request.queryParams.properties = properties.join(",");
    }

    if (loginID) {
      request.queryParams.loginid = loginID;
    }

    if (timeout) {
      request.timeout = timeout;
    }

    return request.send();
  }

  static async patchUser(userID: string, ctx: IContext, data: any): Promise<IUser> {
    const request = Utils.getLambdaServiceRequest("users", 3, 0, "PATCH", "/v3.0/{userID}", ctx);
    request.pathParams = { userID };
    request.body = data;
    return request.send();
  }

  static async getTravelArrangerUsers(
    ctx: IContext,
    { userID, includeArchived = true, onlyGuestsTravelers = false }: GetTravelArrangerUsersInput,
  ): Promise<IUser[]> {
    const request = Utils.getLambdaServiceRequest(
      "users",
      3,
      0,
      "GET",
      "/v3.0/{userID}/travelarrangerusers",
      ctx,
    );
    request.pathParams = { userID };
    request.queryParams = { includeArchived, onlyGuestsTravelers };
    return request.send();
  }

  static async findUserByLogin({
    ctx,
    userEmail,
    isMultiEntityEnabled,
    orgID,
  }: {
    ctx: IContext;
    isMultiEntityEnabled: boolean;
    orgID: string;
    userEmail: string;
  }): Promise<IUser> {
    ctx.logger.info(
      `Finding user with loginID: ${userEmail}; isMultiEntityEnabled is ${isMultiEntityEnabled}`,
    );
    const request = Utils.getLambdaServiceRequest(
      "users",
      3,
      0,
      "GET",
      "/v3.0/ssoinfo/{email}/private",
      ctx,
    );
    request.pathParams = { email: userEmail };
    request.queryParams = { orgid: orgID };
    if (isMultiEntityEnabled) request.queryParams.multientityenabled = isMultiEntityEnabled;

    return await request.send();
  }
}

export { UserBase as User } from "@core/common";
export { SortStatuses, type IUserFilter } from "./types";
export type {
  DefaultApprover,
  DefaultApproverStatus,
  DefaultApproverType,
} from "./defaultApprover";
