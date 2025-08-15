import _ from "lodash";

import { Utils, type Api, type IContext } from "@core/common";
import { ApiResponse, Validators, type IApiResponse } from "@core/service";

import { Read, Upsert } from "../service";
import { type IFlag } from "../types/api/Flag";

async function postFlag(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
  const { orgID } = ctx.user;
  // Validate payload
  if (!request.requestBody)
    throw ApiResponse.invalidRequest("You must pass the Flag in the request body");
  const validationResult = Validators.SchemaValidator.validate(
    request.requestBody,
    // @ts-expect-error this needs to be looked at
    ctx.params.OpenAPI.definitions.UpsertFlag,
    undefined,
  );
  if (!_.isEmpty(validationResult)) {
    throw ApiResponse.invalidRequest(validationResult[0]);
  }

  const { description, title, type, groupName, groupType } = request.requestBody;
  if (!title || !description) throw ApiResponse.parameterRequired("title, description");

  // Load the org's Flags data
  let flags = await Read.readFlagsCollection(orgID, ctx);

  ctx.logger.info("Filtering out deleted flags");
  flags = flags.filter((flag) => !flag.isDeleted);

  // Ensure this isn't a duplicate
  const match = flags.find((flag) => flag.title === title);
  if (match) {
    throw ApiResponse.invalidRequest("The specified flag title already exists");
  }

  // Stop now if the request is a dry-run
  if (request.dryRun) throw ApiResponse.dryRunSuccessful();

  // Assign an ID to the flag
  const flagID = Utils.newID();
  const flag: IFlag = {
    ID: flagID,
    description,
    title,
    type,
    isDeleted: false,
    group: { name: groupName, type: groupType },
  };

  await Upsert.upsertFlag(orgID, flag, ctx);

  return ApiResponse.ok({ ID: flagID });
}

export default { postFlag };
