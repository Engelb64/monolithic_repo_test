import type { IServiceRequest } from "../interfaces/ServiceRequest";
import * as Types from "../interfaces/Types";

import IContext = Types.IContext;

export abstract class ServiceRequest implements IServiceRequest {
  ctx: IContext;
  httpMethod: string;
  validMethods: string[] = ["DELETE", "GET", "PATCH", "POST", "PUT"];
  body?: any;

  constructor(httpMethod: string, ctx: IContext) {
    if (!httpMethod) throw new Error("Missing parameter 'httpMethod'.");
    httpMethod = httpMethod.trim().toUpperCase();
    if (!this.validMethods.includes(httpMethod))
      throw new Error(httpMethod + " is not a supported HTTP method.");
    this.httpMethod = httpMethod;

    if (!ctx) throw new Error("Missing parameter 'ctx'.");
    this.ctx = ctx;
  }

  abstract send(done?: (err?: Error, result?: any) => void): Promise<any>;
}
