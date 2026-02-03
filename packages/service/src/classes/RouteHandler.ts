import _ from "lodash";

import type { AccessData } from "@core/access-checker";
import type { Api, IContext } from "@core/common";

import type { IApiResponse } from "..";

export type ApiHandler = (
  request: Api.IRequest,
  ctx: IContext,
) => Promise<IApiResponse> | IApiResponse;

export type HttpMethod =
  | "GET"
  | "HEAD"
  | "POST"
  | "PUT"
  | "DELETE"
  | "CONNECT"
  | "OPTIONS"
  | "TRACE"
  | "PATCH";

export type RouteOptions<RequestModel = unknown, ResponseModel = unknown> = {
  accessRequirements?: AccessData;
  checkOrg?: boolean;
  requestModel?: RequestModel;
  responseModel?: ResponseModel;
};

export class RouteHandler {
  handler: ApiHandler;
  method: string;
  path: string;
  requestModel: any;
  responseModel: any;
  checkOrg?: boolean;
  accessRequirements?: AccessData;

  // eslint-disable-next-line max-params
  constructor(method: HttpMethod, path: string, handler: ApiHandler, options: RouteOptions) {
    this.handler = handler;
    this.method = method.trim().toUpperCase(); // just in case something evaded typescript
    this.path = _.trimEnd(path.trim(), "/");
    this.requestModel = options.requestModel;
    this.responseModel = options.responseModel;
    this.checkOrg = options.checkOrg;
    this.accessRequirements = options.accessRequirements;
  }

  match(method: string, resourcePath: string): boolean {
    const logDetails = false;

    function log(text: string) {
      if (logDetails) console.log(text);
    }

    log(`Matching ${method} ${resourcePath} against ${this.method} ${this.path}...`);

    //If the method doesn't match, then endpoints don't match.
    if (method !== this.method) {
      log(`Method ${method} does not match ${this.method}. Endpoints don't match.`);
      return false;
    }

    //If the path doesn't match, then endpoints don't match.
    if (resourcePath !== this.path) {
      log(`Path ${resourcePath} does not match ${this.path}. Endpoints don't match.`);
      return false;
    }

    log("Handler found!");
    return true;
  }
}
