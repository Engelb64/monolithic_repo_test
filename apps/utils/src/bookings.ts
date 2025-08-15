import { isEmpty, set } from "lodash";

import { ApiResponse, type Api, type IContext } from "@core/common";
import { Validators } from "@core/service";
import type { ITravelTaskSQSMsg, SQSClient } from "@core/sqs";

type ProjectItems = {
  bookings: string[];
  orgID: string;
};

export class Bookings {
  static async project(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const body = request.requestBody;
    ctx.logger.verbose("Validating request...");
    const errors = Validators.SchemaValidator.validate(
      body,
      ctx.params?.OpenAPI.definitions.ProjectBookings,
    );
    if (errors.length > 0) {
      ctx.logger.warn("Invalid request body", { errors });
      throw ApiResponse.invalidRequest(`Param ${errors[0].stack}`);
    }
    const items: ProjectItems[] = body.items ?? [];
    if (isEmpty(items)) {
      throw ApiResponse.invalidRequest("Property items is empty");
    }
    const projectBookings = {};
    items.forEach((item) => {
      const bookings = item.bookings ?? "ALL";
      set(projectBookings, item.orgID, bookings);
    });
    const message: ITravelTaskSQSMsg = {
      projectBookings,
    };
    const filters = body.filters ?? null;
    if (filters) {
      set(message, "filters", filters);
    }
    const sqsClient: SQSClient = (ctx as any).params?.TravelTasksSQS;
    try {
      const result = await sqsClient.send(message);
      return ApiResponse.ok({ result, message });
    } catch (error) {
      ctx.logger.error("Push to queue travel-tasks error", { error });
      return ApiResponse.serverError(error);
    }
  }
}
