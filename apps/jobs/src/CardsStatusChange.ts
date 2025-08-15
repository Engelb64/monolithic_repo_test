import { z } from "zod";

import { CardStatus } from "@core/cards-sdk";
import { CIDError, Utils, type IContext, type ILambdaContext, type IUser } from "@core/common";
import { ApiResponse, MicroService } from "@core/service";

import { BulkOperation } from "./jobTypes/genericBulkOperation";

const OptionsSchema = z.object({
  cardIDs: z.array(z.string()),
  statusCode: z.nativeEnum(CardStatus),
});

type Options = z.infer<typeof OptionsSchema>;

export class CardsStatusChange extends MicroService {
  async invoke(event: unknown, context: ILambdaContext) {
    const ctx = this.createCIDContext(context);

    ctx.requestID = Utils.newID();
    ctx.logger.set({ requestid: ctx.requestID });
    ctx.params = this.params;
    ctx.user = {
      ID: "JOBS_SERVICE",
      loginID: "jobs-service@centerid.com",
    } as IUser;

    try {
      const options = OptionsSchema.parse(event);
      ctx.logger.verbose("Event trigger for card change status:", { options });

      return await CardsStatusChange.processEvent(options, ctx);
    } catch (error) {
      ctx.logger.warn("An error occurred while processing cardsStatusChange event.", {
        error: CIDError.exposeErrorProperties(error),
      });
      throw ApiResponse.serverError(error);
    }
  }

  static defineAction(statusCode: CardStatus) {
    if (statusCode === CardStatus.Inactive) {
      return "cardsLock";
    } else if (statusCode === CardStatus.Open) {
      return "cardsUnlock";
    } else {
      return "cardsClose";
    }
  }

  static async processEvent(options: Options, ctx: IContext): Promise<ApiResponse<undefined>> {
    try {
      for (const cardID of options.cardIDs) {
        ctx.logger.verbose(
          `Creating ${CardsStatusChange.defineAction(
            options.statusCode,
          )} job for cardID: ${cardID}`,
        );
        const requestBody = {
          operationType: "CardsStatusChange",
          operations: [{ cardID, statusCode: options.statusCode }],
        };
        const jobResponse = await BulkOperation.start_private(requestBody, ctx);
        if (jobResponse.statusCode === 200) {
          ctx.logger.verbose(
            `Successfully created ${CardsStatusChange.defineAction(
              options.statusCode,
            )} job for cardID: ${cardID}`,
            { jobResponse: jobResponse.body },
          );
        } else {
          ctx.logger.warn(
            `Error creating ${CardsStatusChange.defineAction(
              options.statusCode,
            )} job for cardID: ${cardID}`,
            jobResponse,
          );
        }
      }
    } catch (error) {
      ctx.logger.error("An error occurred while processing dimensionSync event", {
        error: CIDError.exposeErrorProperties(error),
      });
      throw ApiResponse.serverError(error);
    }
    ctx.logger.verbose("dimensionSync event has been processed successfully.");
    return ApiResponse.noContent();
  }
}
