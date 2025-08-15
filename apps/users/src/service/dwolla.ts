import {
  UserAdapter,
  Utils,
  type Api,
  type IContext,
  type IDwollaIntegretion,
  type IUser,
  type IUserWithData,
} from "@core/common";
import { isRetryableError } from "@core/dynamodb/src/DynamoDBClient";
import { ApiResponse } from "@core/service";

import { UserUtilities } from "./utils";

export class Dwolla {
  static async addDwollaCustomer(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const userID = request.pathParams?.userID;
    const customerID = request.requestBody?.customerID as string;

    if (!userID) return ApiResponse.invalidParameter("userID");
    if (!customerID) return ApiResponse.invalidRequest("Request body missing customerID.");
    let user: IUser;
    let record: IUserWithData;

    try {
      await Utils.retry(
        async () => {
          record = await UserUtilities.getUserSnapshot(userID, ctx);
          if (!record) {
            return ApiResponse.notFound();
          }
          user = UserAdapter.transformUser(record);
          if (user.integrationInfo?.dwolla?.externalID) {
            return ApiResponse.conflict("User already has a Dwolla customerId");
          }

          // Write updated snapshot to DynamoDB
          if (!user.integrationInfo) {
            user.integrationInfo = {};
          }
          user.integrationInfo.dwolla = {
            externalID: customerID,
            fundingSources: [],
          } as IDwollaIntegretion;

          await UserUtilities.updateUserSnapshot(ctx, user, record.timeStamp);
        },
        (ex) => isRetryableError(ex),
      );
      return ApiResponse.noContent();
    } catch (err) {
      // @ts-expect-error TS2454
      ctx.logger.error("Failed to add Dwolla customer to user", { user, err });
      throw ApiResponse.serverError(err);
    }
  }

  static async addDwollaFundingSource(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const userID = request.pathParams?.userID;
    const fundingSourceID = request.pathParams?.fundingSourceID;

    if (!userID) return ApiResponse.invalidParameter("userID");
    if (!fundingSourceID) return ApiResponse.invalidParameter("fundingSourceID");
    if (ctx.user.ID != userID) return ApiResponse.forbidden();
    let user: IUser;
    let record: IUserWithData;
    try {
      await Utils.retry(
        async () => {
          record = await UserUtilities.getUserSnapshot(userID, ctx);
          if (!record) return ApiResponse.notFound();
          user = UserAdapter.transformUser(record as unknown as IUserWithData) as IUser;
          if (!user.integrationInfo?.dwolla)
            return ApiResponse.conflict("User is missing a Dwolla customerId");

          const fundingSource = {
            id: fundingSourceID,
          };

          const currentDwollaIntegrationInfo = user.integrationInfo.dwolla as IDwollaIntegretion;
          const updatedFundingSources = [
            ...currentDwollaIntegrationInfo.fundingSources,
            fundingSource,
          ];

          // Write updated snapshot to DynamoDB
          user.integrationInfo.dwolla = {
            ...currentDwollaIntegrationInfo,
            fundingSources: updatedFundingSources,
          } as IDwollaIntegretion;

          await UserUtilities.updateUserSnapshot(ctx, user, record.timeStamp);
        },
        (ex) => isRetryableError(ex),
      );

      return ApiResponse.noContent();
    } catch (err) {
      ctx.logger.error("Failed to add Dwolla funding-source to user", {
        fundingSourceID,
        // @ts-expect-error TS2454
        user,
        err,
      });
      throw ApiResponse.serverError(err);
    }
  }

  static async deleteDwollaFundingSources(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<ApiResponse> {
    const userID = request.pathParams?.userID;

    if (!userID) return ApiResponse.invalidParameter("userID");
    if (ctx.user.ID != userID) return ApiResponse.forbidden();
    let user: IUser;
    let record: IUserWithData;
    try {
      await Utils.retry(
        async () => {
          record = await UserUtilities.getUserSnapshot(userID, ctx);
          if (!record) return ApiResponse.notFound();
          user = UserAdapter.transformUser(record as unknown as IUserWithData) as IUser;
          if (!user.integrationInfo?.dwolla)
            return ApiResponse.conflict("User is missing a Dwolla customerId");

          const currentDwollaIntegrationInfo = user.integrationInfo.dwolla as IDwollaIntegretion;

          // Write updated snapshot to DynamoDB
          user.integrationInfo.dwolla = {
            ...currentDwollaIntegrationInfo,
            fundingSources: [],
          } as IDwollaIntegretion;

          await UserUtilities.updateUserSnapshot(ctx, user, record.timeStamp);
        },
        (ex) => isRetryableError(ex),
      );
      return ApiResponse.noContent();
    } catch (err) {
      // @ts-expect-error TS2454
      ctx.logger.error("Failed to delete Dwolla funding sources of user", { user, err });
      throw ApiResponse.serverError(err);
    }
  }

  static async removeDwollaCustomer(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const userID = request.pathParams?.userID;

    if (!userID) return ApiResponse.invalidParameter("userID");
    let user: IUser;
    let record: IUserWithData;
    try {
      await Utils.retry(
        async () => {
          record = await UserUtilities.getUserSnapshot(userID, ctx);
          if (!record) return ApiResponse.notFound();
          user = UserAdapter.transformUser(record as unknown as IUserWithData) as IUser;
          if (!user.integrationInfo?.dwolla)
            return ApiResponse.conflict("User does not have a Dwolla customerId");

          // Write updated snapshot to DynamoDB
          delete user.integrationInfo.dwolla;

          await UserUtilities.updateUserSnapshot(ctx, user, record.timeStamp);
        },
        (ex) => isRetryableError(ex),
      );
      return ApiResponse.noContent();
    } catch (err) {
      // @ts-expect-error TS2454
      ctx.logger.error("Failed to delete Dwolla customer from user", { user, err });
      throw ApiResponse.serverError(err);
    }
  }

  static async getDwollaCustomer(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const userID = request.pathParams?.userID;

    if (!userID) return ApiResponse.invalidParameter("userID");

    try {
      const record = await UserUtilities.getUserSnapshot(userID, ctx);
      const user = UserAdapter.transformUser(record as unknown as IUserWithData) as IUser;
      if (!user) return ApiResponse.notFound();
      if (!user.integrationInfo?.dwolla) return ApiResponse.noContent();
      return ApiResponse.ok({
        customerID: user.integrationInfo.dwolla.externalID,
        fundingSources: (user.integrationInfo.dwolla as IDwollaIntegretion).fundingSources,
      });
    } catch (err) {
      ctx.logger.error("Failed to getting Dwolla customer", { userID, err });
      throw ApiResponse.serverError(err);
    }
  }
}
