import { ApiResponse, Utils, type Api, type IContext } from "@core/common";

export class Cards {
  static getCardDetails = async (request: Api.IRequest, ctx: IContext) => {
    const serviceRequest = Utils.getLambdaServiceRequest(
      "cards",
      3,
      0,
      "GET",
      "/v3.0/raw/{cardReferenceID}/private",
      ctx,
    );

    serviceRequest.pathParams = {
      cardReferenceID: request.pathParams?.cardToken ?? "",
    };

    try {
      const response = await serviceRequest.send();
      return ApiResponse.ok(response);
    } catch (error) {
      ctx.logger.error("Error getting card details", { error });
      return ApiResponse.serverError(error);
    }
  };

  static setCardDetails = async (request: Api.IRequest, ctx: IContext) => {
    const serviceRequest = Utils.getLambdaServiceRequest(
      "cards",
      3,
      0,
      "PUT",
      "/v3.0/raw/{cardReferenceID}/private",
      ctx,
    );

    serviceRequest.pathParams = {
      cardReferenceID: request.pathParams?.cardToken ?? "",
    };

    serviceRequest.body = request.requestBody;

    try {
      const response = await serviceRequest.send();
      return ApiResponse.ok(response);
    } catch (error) {
      ctx.logger.error("Error setting card details", { error });
      return ApiResponse.serverError(error);
    }
  };

  static repairCard = async (request: Api.IRequest, ctx: IContext) => {
    const serviceRequest = Utils.getLambdaServiceRequest(
      "cards",
      3,
      0,
      "PUT",
      "/v3.0/{cardReferenceID}/repair/private",
      ctx,
    );

    serviceRequest.pathParams = {
      cardReferenceID: request.pathParams?.cardToken ?? "",
    };

    serviceRequest.body = {};

    try {
      const response = await serviceRequest.send();
      return ApiResponse.ok(response);
    } catch (error) {
      ctx.logger.error("Error repair card details", { error });
      return ApiResponse.serverError(error);
    }
  };

  static updateExpiry = async (request: Api.IRequest, ctx: IContext) => {
    try {
      const serviceRequest = Utils.getLambdaServiceRequest(
        "cards",
        3,
        0,
        "POST",
        "/v3.0/reissuance/{cardReferenceID}/private",
        ctx,
      );

      serviceRequest.pathParams = {
        cardReferenceID: request.pathParams?.cardToken ?? "",
      };
      serviceRequest.queryParams = {
        orgid: request.queryParams?.orgid ?? "",
      };
      const daysBeforeExpiry = request?.requestBody?.daysBeforeExpiry;
      const scenario = request?.requestBody?.scenario;
      serviceRequest.body = { scenario, daysBeforeExpiry };

      const response = await serviceRequest.send();
      return ApiResponse.ok(response);
    } catch (error) {
      ctx.logger.error("Error updating card expiry", { error });
      return ApiResponse.serverError(error);
    }
  };
}
