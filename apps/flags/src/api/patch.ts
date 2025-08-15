import _ from "lodash";

import type { Api, IContext } from "@core/common";
import { ApiResponse, Validators, type IApiResponse } from "@core/service";

import { Read, Upsert } from "../service";
import { type IFlag } from "../types/api/Flag";

const mergeFlags = (originalValue, newValue) => {
  return _.isObject(originalValue)
    ? _.merge(_.cloneDeep(originalValue), newValue)
    : newValue || originalValue;
};

async function patchFlag(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
  const { orgID } = ctx.user;
  // Validate payload
  const flagID = _.get(request, "pathParams.flagID", null);
  if (!request.requestBody)
    throw ApiResponse.invalidRequest("You must pass the Flag in the request body");
  const validationResult = Validators.SchemaValidator.validate(
    request.requestBody,
    ctx.params?.OpenAPI.definitions.UpsertFlag,
    undefined,
  );
  if (!_.isEmpty(validationResult)) {
    throw ApiResponse.invalidRequest(validationResult[0]);
  }
  const { description, title, type, isDeleted, groupName, groupType } = request.requestBody;

  if (isDeleted)
    throw ApiResponse.invalidRequest("Please use DELETE flags end point to delete a flag.");

  const flags = await Read.readFlagsCollection(orgID, ctx);

  // Ensure Flag Account exists and not a duplicate
  const flagToUpdate = flags.find((f) => f.ID === flagID && !f.isDeleted);
  const isFlagDuplicated = flags.some((f) => f.title === title);

  if (!flagToUpdate) {
    throw ApiResponse.notFound("The Flag does not exist or deleted.");
  }
  if (isFlagDuplicated) {
    throw ApiResponse.invalidRequest(
      "The Flag title provided already exists. Please provide a unique title.",
    );
  }
  // Stop now if the request is a dry-run
  if (request.dryRun) return ApiResponse.dryRunSuccessful();

  const newFlag: IFlag = {
    ID: flagID,
    description,
    title,
    type,
    group: { name: groupName, type: groupType },
  };

  const flag: IFlag = _.mergeWith(_.cloneDeep(flagToUpdate), newFlag, mergeFlags);

  await Upsert.upsertFlag(orgID, flag, ctx);

  return ApiResponse.noContent();
}

export default { patchFlag };
