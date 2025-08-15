import { z } from "zod";

import { CIDError, Utils, type IContext, type ILambdaContext, type IUser } from "@core/common";
import { ApiResponse, MicroService } from "@core/service";

import { BulkOperation } from "./jobTypes/genericBulkOperation";

const OptionsSchema = z.object({
  cardIDs: z
    .array(z.string())
    .nullish()
    .transform((x) => x ?? []),
  limit: z.number().nullish(),
});

type Options = z.infer<typeof OptionsSchema>;

export class CardsLimitChange extends MicroService {
  async invoke(event, context: ILambdaContext) {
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
      ctx.logger.verbose("Event trigger for card change limit:", { options });

      return await CardsLimitChange.processEvent(options, ctx);
    } catch (error) {
      ctx.logger.error("An error occurred while processing cardsLimitChange event.", {
        error: CIDError.exposeErrorProperties(error),
      });
      throw ApiResponse.serverError(error);
    }
  }

  static async processEvent(options: Options, ctx: IContext): Promise<ApiResponse<undefined>> {
    try {
      for (const cardID of options.cardIDs) {
        ctx.logger.verbose(`Creating cardsLimitChange job for cardID: ${cardID}`);
        const requestBody = {
          operationType: "cardsLimitChange",
          operations: [{ cardID, limit: options.limit }],
        };
        const jobResponse = await BulkOperation.start_private(requestBody, ctx);
        if (jobResponse.statusCode === 200) {
          ctx.logger.verbose(
            `Successfully created cardsLimitChange job for cardID: ${cardID}`,
            jobResponse.body,
          );
        } else {
          ctx.logger.warn(`Error creating cardsLimitChange job for cardID: ${cardID}`, {
            jobResponse,
          });
        }
      }
    } catch (error) {
      ctx.logger.error("An error occured while processing dimensionSync event", {
        error: CIDError.exposeErrorProperties(error),
      });
      throw ApiResponse.serverError(error);
    }
    ctx.logger.verbose("dimensionSync event has been processed successfully.");
    return ApiResponse.noContent();
  }
}
