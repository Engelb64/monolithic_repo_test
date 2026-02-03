// FIXME: Linter issues exposed by refactoring this out of what was originally Mocks.ts. This whole file needs to be refactored and possibly even removed.
/* eslint-disable max-params */

import { type Lambda } from "aws-sdk";

import { Services, Utils, type IContext, type ILambdaServiceRequest } from "@core/common";

//NOTE: To mock a service request, create a derived class in your unit test, and implement the send() method.
//      Within the send() method, you can access member variables such as ctx, httpMethod, lambdaName, and
//      resourcePath to determine what data to return, based on the request parameters.
export abstract class ServiceRequest
  extends Services.ServiceRequest
  implements ILambdaServiceRequest
{
  public lambdaFunctionName: string;
  public pathParams: any = null;
  public queryParams: any = null;
  public headers: any = null;
  public body: any = null;
  public resourcePath: string;
  public options?: Lambda.ClientConfiguration;

  constructor(
    lambdaFunctionName: string,
    httpMethod: string,
    resourcePath: string,
    ctx: IContext,
    options?: Lambda.ClientConfiguration,
  ) {
    super(httpMethod, ctx);

    if (!lambdaFunctionName) throw new Error("Missing parameter 'lambdaFunctionName'.");
    this.lambdaFunctionName = lambdaFunctionName;

    if (!resourcePath) throw new Error("Missing parameter 'resourcePath'.");
    this.resourcePath = resourcePath;

    this.options = options;

    //Make sure there is a request ID.
    this.ctx.requestID = Utils.newID();

    // Don't forget to mock the lambda alias (if not already provided)
    const alias = ":mock";
    if (!lambdaFunctionName.endsWith(alias)) {
      this.lambdaFunctionName = this.lambdaFunctionName + alias;
    }
  }
}
