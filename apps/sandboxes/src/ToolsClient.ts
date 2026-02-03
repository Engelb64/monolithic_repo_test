import { getHttpClient, type AxiosResponse, type IContext } from "@core/common";

import sampleData from "./sample-data/sample-data.json";
import { ToolsRequests } from "./ToolsRequests";

export class ToolsClient {
  static async generateSyntheticExpenses(accessToken: string, orgID: string, ctx: IContext) {
    const request = ToolsRequests.generateSyntheticExpenses(ctx, {
      accessToken,
      orgID,
      sampleData,
    });

    let response: AxiosResponse;
    try {
      response = await getHttpClient(ctx).request(request);
    } catch (err) {
      // @ts-expect-error this needs to be looked at
      const { response: errorResponse } = err;
      response = errorResponse;
    }

    if (response.status < 300) {
      ctx.logger.info(`${response.status} ${request.method} ${request.url}`);
    } else {
      //Obscure the Auth header before logging.
      if (request.headers) {
        request.headers.Authorization =
          request.headers.Authorization.slice(0, 8).padEnd(50, "*") +
          request.headers.Authorization.slice(-1);
      }

      ctx.logger.warn(`${response.status} ${request.method} ${request.url}`, {
        request: {
          headers: request.headers,
          data: request.data,
        },
        response: {
          data: response.data,
        },
      });
    }

    return response;
  }
}
