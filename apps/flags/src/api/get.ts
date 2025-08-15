import _ from "lodash";

import type { Api, IContext } from "@core/common";
import { ApiResponse, type IApiResponse } from "@core/service";

import { Read } from "../service";
import { type IFlag } from "../types/api/Flag";

const flagProperties = ["ID", "description", "title", "type", "group"];

async function getFlag(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
  const { orgID } = ctx.user;
  const flagID = _.get(request, "pathParams.flagID", null);

  if (!flagID) throw ApiResponse.parameterRequired("flagID");

  ctx.logger.info(`Getting Flag by ${flagID}`);
  let flag = await Read.readFlag(orgID, flagID, ctx);
  flag = _.pick(flag, flagProperties) as IFlag;

  return ApiResponse.ok(flag);
}

async function getFlags(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
  const { orgID } = ctx.user;
  const showDeleted = _.get(request, "queryParams.showDeleted", false);
  const limit = _.get(request, "queryParams.limit", 25) as number;
  let flags = await Read.readFlagsCollection(orgID, ctx);

  if (!showDeleted) {
    ctx.logger.info("Filtering out deleted flags");
    flags = flags.filter((flag) => !flag.isDeleted);
  }

  flags = flags.map((flag) => _.pick(flag, flagProperties) as IFlag);
  // @ts-expect-error this needs to be looked at
  return ApiResponse.pagedCollection(request.requestURI, flags, limit, ctx);
}

export default { getFlag, getFlags };
