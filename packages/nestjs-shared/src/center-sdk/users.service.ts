import { Injectable } from "@nestjs/common";

import { IPaginatedResponse, IUser } from "@core/common";

import { ContextDto } from "../context";
import { LambdaService, PatchOperation } from "../lambda";

type GetAllUsersParams = {
  orgid: string;
};
type GetBatchUsersPrivateInput = {
  orgID: string;
  userIDs: string[];
  includeArchived?: boolean;
  properties?: string[];
};

type PatchUserParams = { data: PatchOperation[]; orgID: string; userID: string };
@Injectable()
export class UsersService {
  constructor(private lambdaClient: LambdaService) {}
  public async getAll(ctx: ContextDto, params: GetAllUsersParams): Promise<IUser[]> {
    const response: { body: IPaginatedResponse<IUser> } = await this.lambdaClient.invokeLambda(
      ctx,
      "users",
      {
        httpMethod: "GET",
        resourcePath: "/v3.0",
        queryParams: { limit: -1, orgid: params.orgid },
      },
    );
    return response.body.items;
  }

  public async getBatchUsers_private(
    ctx: ContextDto,
    { userIDs, orgID, properties = [], includeArchived = false }: GetBatchUsersPrivateInput,
  ): Promise<IUser[]> {
    const response: { body: IUser[]; statusCode: number } = await this.lambdaClient.invokeLambda(
      ctx,
      "users",
      {
        httpMethod: "POST",
        resourcePath: "/v3.0/batch/private",
        body: { userIDs, orgID, properties, includeArchived },
      },
    );
    return response.body;
  }

  public async patchUser(ctx: ContextDto, params: PatchUserParams): Promise<IUser> {
    const { orgID, userID, data } = params;
    const response: { body: IUser; statusCode: number } = await this.lambdaClient.invokeLambda(
      ctx,
      "users",
      {
        httpMethod: "PATCH",
        resourcePath: "/v3.0/{userID}",
        body: data,
        pathParams: { userID },
        queryParams: { orgid: orgID },
      },
    );
    return response.body;
  }
}
