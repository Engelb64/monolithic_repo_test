import type { Api, IContext, IDependencies } from "@core/common";
import { ApiResponse, LambdaApi } from "@core/service";

import packageJSON from "../../package.json";
import { UserDirectory } from "./UserDirectory";

export class API extends LambdaApi {
  constructor(dependencies: IDependencies) {
    super(packageJSON, dependencies);
    this.checkOrg = false;

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS
    this.on("GET", "/v3.0/user", getUser);
  }
}

async function getUser(request: Api.IRequest, ctx: IContext) {
  const emailAddress = request?.queryParams?.email;
  if (!emailAddress) throw ApiResponse.invalidRequest("Missing email query parameter.");

  const users = await UserDirectory.getUsersByLoginID(ctx.env, emailAddress.toLowerCase(), ctx);
  const userRecords = users?.map((user) => ({ env: ctx.env, user })) ?? null;
  if (!userRecords) {
    throw ApiResponse.notFound();
  }
  return ApiResponse.ok(
    userRecords.map(({ env, user: { firstName, lastName, orgID, ID } }) => ({
      env,
      firstName,
      lastName,
      orgID,
      userID: ID,
    })),
  );
}
