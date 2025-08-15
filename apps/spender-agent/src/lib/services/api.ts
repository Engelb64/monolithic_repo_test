/**
 * Name:            api.ts
 * Copyright:       Copyright 2015 - 2017 Center ID, All Rights Reserved
 * Description:     This file contains a class named API. the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 * Usage:
 *                  1. In the class constructor, use the on() method to register your route handlers.
 *                  2. Create one or more methods to handle the API requests registered in step 1.
 *                  3. Specify path path parameter names in curly braces. They are used for route handler matching
 *                     as well as to populate named parameters in the request.pathParams.
 */

import _ from "lodash";

import { ApiResponse, type Api, type IContext } from "@core/common";
import { LambdaApi } from "@core/service";

import packageJSON from "../../../package.json";
import { Receipts } from "../data-access/Receipts";

export class API extends LambdaApi {
  constructor(dependencies: any) {
    super(packageJSON, dependencies);

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS

    this.on("POST", "/v3.0/spend-data", async (request: Api.IRequest, ctx: IContext) => {
      try {
        await LambdaApi.applyUserContext(request, ctx);

        //TODO: We're only handling one URI at a time right now.
        const uris = request.requestBody?.URIs;
        if (_.isNil(uris) || uris.length < 1) return ApiResponse.invalidRequest("Missing URI.");
        const [imageURL] = uris;
        const meta = request.requestBody?.metadata;

        //NOTE: Do we want to do this via event bus, or just use the table?
        // add "receipt.uploaded" event
        ctx.logger.info("Enqueing receipt for OCR processing...");
        const recordID = await Receipts.createRecord({
          ctx,
          imageHash: "none",
          imageURI: imageURL,
          metadata: meta,
        });
        return ApiResponse.ok({ ID: recordID });
      } catch (err) {
        // @ts-expect-error TS18046
        if (err.status === 400) return ApiResponse.invalidRequest("Invalid receipt image URL.");
        else {
          ctx.logger.error("Error creating receipt record", err);
          return ApiResponse.serverError(err);
        }
      }
    });
  }
}
