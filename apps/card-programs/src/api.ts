/**
 * Name:            api.ts
 * Copyright:       Copyright 2015 - 2017 Center ID, All Rights Reserved
 * Description:     This file contains a class named API. the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME THIS FILE!
 * Usage:
 *                  1. In the class constructor, use the on() method to register your route handlers.
 *                  2. Create one or more methods to handle the API requests registered in step 1.
 *                  3. Specify path path parameter names in curly braces. They are used for route handler matching
 *                     as well as to populate named parameters in the request.pathParams.
 */
import _ from "lodash";

import type { ICardProgramInstance } from "@core/cards-sdk";
import type { IOrganization } from "@core/center-sdk";
import type { Api, IContext, IDependencies } from "@core/common";
import { ApiResponse, LambdaApi } from "@core/service";

import packageJSON from "../package.json";
import { Service, type CardProgram } from "./service";

export class API extends LambdaApi {
  constructor(dependencies: IDependencies) {
    super(packageJSON, dependencies);

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS
    this.on("GET", "/v3.0", API.getCardPrograms.bind(API));
    this.on(
      "GET",
      "/v3.0/{cardProgramInstanceID}/defaultcardlimit",
      API.getDefaultCardLimit.bind(API),
    );
  }

  static getCardPrograms(_request: Api.IRequest, ctx: IContext): ApiResponse<CardProgram[]> {
    const cardPrograms = Service.getAllCardPrograms(ctx);
    const sortedCardPrograms = _.sortBy(cardPrograms, ["name"]);

    return ApiResponse.ok(sortedCardPrograms);
  }

  static async getDefaultCardLimit(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<ApiResponse<{ defaultCardLimit: string }>> {
    const info = await getOrg(request, ctx);
    const defaultCardLimit = info.programInstance?.defaultCardLimit ?? "500000";

    return ApiResponse.ok({
      defaultCardLimit,
    });
  }
}

async function getOrg(
  request: Api.IRequest,
  ctx: IContext,
): Promise<{ org: IOrganization; orgID: string; programInstance: ICardProgramInstance }> {
  const programInstanceID = request?.pathParams?.cardProgramInstanceID
    ? decodeURIComponent(request.pathParams.cardProgramInstanceID)
    : "";

  const orgID = request.queryParams?.orgid ?? ctx.user.orgID;
  const org = await Service.getOrg(ctx);
  const programInstance = Service.getCardProgramInstance(org, programInstanceID);

  if (!programInstance) {
    throw ApiResponse.invalidRequest("Card program does not exist.");
  }

  return {
    programInstance,
    orgID,
    org,
  };
}
