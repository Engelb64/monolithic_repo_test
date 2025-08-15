import { ApiResponse, type Api, type IContext } from "@core/common";

import { AppReviewUtilities, SetAppReviewValidator } from "./appReviewUtilities";

export default class AppReview {
  static async postReview(request: Api.IRequest, ctx: IContext) {
    const body = request.requestBody;
    const userID = request.pathParams?.userID;

    if (!userID) throw ApiResponse.invalidRequest("No userID.");
    if (!body) throw ApiResponse.invalidRequest("No request body.");

    const validator = new SetAppReviewValidator();
    await validator.validate(body);

    await AppReviewUtilities.setAppReview(ctx, body, userID);

    return ApiResponse.noContent();
  }
}
