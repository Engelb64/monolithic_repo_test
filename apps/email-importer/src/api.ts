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

import { type IDependencies } from "@core/common";
import { LambdaApi } from "@core/service";

import packageJSON from "../package.json";

export class API extends LambdaApi {
  constructor(dependencies: IDependencies) {
    super(packageJSON, dependencies);

    // No endpoints (yet). Uncomment this if/when needed.
    // this.on("OPTIONS", '/{proxy+}', CID.Services.LambdaAPI.handleOptionsRequest); // CORS
  }
}
