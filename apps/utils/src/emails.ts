import type { SESV2 } from "aws-sdk";
import type {
  DeleteSuppressedDestinationRequest,
  GetSuppressedDestinationRequest,
  ListSuppressedDestinationsRequest,
  PutSuppressedDestinationRequest,
} from "aws-sdk/clients/sesv2";

import { ApiResponse, AWSUtils, decodeEmailPathParam, type Api, type IContext } from "@core/common";

export class Emails {
  private static _sesClient: SESV2 | null = null;

  private static getSESClient(ctx: IContext) {
    if (Emails._sesClient) return Emails._sesClient;
    Emails._sesClient = AWSUtils.createSESV2(ctx);
    return Emails._sesClient;
  }

  static async listSuppressed(request: Api.IRequest, ctx: IContext) {
    const sesv2 = Emails.getSESClient(ctx);
    const params: ListSuppressedDestinationsRequest = {
      NextToken: request.queryParams?.nexttoken || undefined,
    };

    try {
      const response = await sesv2.listSuppressedDestinations(params).promise();
      return ApiResponse.ok(response);
    } catch (error) {
      // @ts-expect-error TS18046
      return ApiResponse.fromStatusCode(error.statusCode, error.message);
    }
  }

  static async getSuppressed(request: Api.IRequest, ctx: IContext) {
    const sesv2 = Emails.getSESClient(ctx);
    const email = decodeEmailPathParam(request.pathParams?.email);
    if (!email) throw ApiResponse.parameterRequired("email");
    const params: GetSuppressedDestinationRequest = { EmailAddress: email };

    try {
      const response = await sesv2.getSuppressedDestination(params).promise();
      return ApiResponse.ok(response);
    } catch (error) {
      // @ts-expect-error TS18046
      return ApiResponse.fromStatusCode(error.statusCode, error.message);
    }
  }

  static async addSuppressed(request: Api.IRequest, ctx: IContext) {
    const sesv2 = Emails.getSESClient(ctx);
    const email = decodeEmailPathParam(request.pathParams?.email);
    if (!email) throw ApiResponse.parameterRequired("email");
    const params: PutSuppressedDestinationRequest = { EmailAddress: email, Reason: "COMPLAINT" };

    try {
      await sesv2.putSuppressedDestination(params).promise();
      return ApiResponse.noContent();
    } catch (error) {
      // @ts-expect-error TS18046
      return ApiResponse.fromStatusCode(error.statusCode, error.message);
    }
  }

  static async removeSuppressed(request: Api.IRequest, ctx: IContext) {
    const sesv2 = Emails.getSESClient(ctx);
    const email = decodeEmailPathParam(request.pathParams?.email);
    if (!email) throw ApiResponse.parameterRequired("email");
    const params: DeleteSuppressedDestinationRequest = { EmailAddress: email };

    try {
      await sesv2.deleteSuppressedDestination(params).promise();
      return ApiResponse.noContent();
    } catch (error) {
      // @ts-expect-error TS18046
      return ApiResponse.fromStatusCode(error.statusCode, error.message);
    }
  }
}
