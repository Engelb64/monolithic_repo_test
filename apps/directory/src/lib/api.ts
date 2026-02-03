import type { DirectoryEntry } from "@core/center-sdk";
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

  const users = await UserDirectory.getUsersByLoginID(ctx, emailAddress.toLowerCase());
  if (!users) {
    return ApiResponse.notFound();
  }

  return ApiResponse.ok<DirectoryEntry[]>(
    users.map((user) => ({
      env: ctx.env,
      emailAddress: user.emailAddress,
      emailStatus: user.emailStatus,
      firstName: user.firstName,
      lastName: user.lastName,
      loginID: user.loginID,
      loginDecommissioned: user.loginDecommissioned,
      orgID: user.orgID,
      userID: user.ID,
    })),
  );
}
