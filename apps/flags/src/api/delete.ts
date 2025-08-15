import type { Api, IContext } from "@core/common";
import { ApiResponse, type IApiResponse } from "@core/service";

import { Delete, Read } from "../service";

async function deleteFlag(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
  const { orgID } = ctx.user;
  // Validate inputs
  // @ts-expect-error this needs to be looked at
  const { flagID } = request.pathParams;
  if (!flagID) throw ApiResponse.parameterRequired("flagID");

  const flags = await Read.readFlagsCollection(orgID, ctx);
  // Verify Flag Account exists
  const match = flags.find((flag) => flag.ID === flagID && !flag.isDeleted);
  if (!match) throw ApiResponse.notFound();
  // Stop now if the request is a dry-run
  if (request.dryRun) return ApiResponse.dryRunSuccessful();

  await Delete.deleteFlag(orgID, flagID, ctx);

  return ApiResponse.noContent();
}

export default { deleteFlag };
