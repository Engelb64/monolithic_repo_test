import {
  Utils,
  type IContext,
  type ILambdaServiceRequest,
  type IPaginatedResponse,
} from "@core/common";

export class LambdaRequest {
  // eslint-disable-next-line max-params
  static async call<T = IPaginatedResponse<unknown>>(
    ctx: IContext,
    service: string,
    queryParams: ILambdaServiceRequest["queryParams"],
    path?: string,
    pathParams: ILambdaServiceRequest["pathParams"] = {},
  ): Promise<T> {
    let requestURL = "/v3.0";
    if (path) {
      requestURL = `${requestURL}${path}`;
    }
    const request = Utils.getLambdaServiceRequest(service, 3, 0, "GET", requestURL, ctx);
    request.queryParams = queryParams;
    request.pathParams = pathParams;
    request.timeout = 60000;
    request.checkOrg = true; // force provided orgid to be used
    return await Utils.retry(
      async (): Promise<T> => {
        try {
          return await request.send();
        } catch (err) {
          if ((err as { statusCode: number })?.statusCode === 404) {
            return {
              items: [],
            } as T;
          }

          ctx.logger.error(`exception in lambda response from ${service} service`, {
            error: err,
          });
          throw err;
        }
      },
      () => true,
      3,
    );
  }
}
