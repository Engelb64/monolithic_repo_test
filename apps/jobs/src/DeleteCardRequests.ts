import { ApiResponse, CIDError, Utils, type IContext, type ILambdaContext } from "@core/common";
import { MicroService } from "@core/service";

import { BulkOperation } from "./jobTypes/genericBulkOperation";

export class DeleteCardRequests extends MicroService {
  async invoke(event, context: ILambdaContext) {
    const ctx = this.createCIDContext(context);

    ctx.requestID = Utils.newID();
    ctx.logger.set({ requestid: ctx.requestID });
    ctx.params = this.params;
    ctx.user = {
      ID: "JOBS_SERVICE",
      loginID: "jobs-service@centerid.com",
    } as any;

    ctx.logger.verbose("Event trigger for card requests deletion:", { event });

    try {
      return await DeleteCardRequests.processEvent(event?.IDs ?? [], ctx);
    } catch (error) {
      ctx.logger.warn("An error occurred while processing card requests deletion event.", {
        error: CIDError.exposeErrorProperties(error),
      });
      throw ApiResponse.serverError(error);
    }
  }

  static async processEvent(cardRequestIDs: string[], ctx: IContext): Promise<any> {
    try {
      for (const ID of cardRequestIDs) {
        ctx.logger.verbose("Creating delete card request job", {
          cardRequestID: ID,
        });

        const requestBody = {
          operationType: "DeleteCardRequest",
          operations: [ID],
        };
        const jobResponse = await BulkOperation.start_private(requestBody, ctx);
        if (jobResponse.statusCode === 200) {
          ctx.logger.verbose("Successfully created delete card request job", {
            jobResponse: jobResponse.body,
          });
        } else {
          ctx.logger.warn("Error creating delete card request job", { jobResponse });
        }
      }
    } catch (error) {
      ctx.logger.error("An error occurred while processing card requests deletion event", {
        error,
      });

      throw ApiResponse.serverError(error);
    }
    ctx.logger.verbose("Card requests deletion event has been processed successfully.");
    return ApiResponse.noContent();
  }
}
