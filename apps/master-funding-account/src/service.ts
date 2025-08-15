import type { ICardProgramInstance } from "@core/cards-sdk";
import type { IOrganization } from "@core/center-sdk";
import { ApiResponse, Utils, type IContext } from "@core/common";
import type * as Processor from "@core/processor-client";
import type { IMFACardTransactionHistory, IProcessorProxyClient } from "@core/processor-client";

export class Service {
  static async getCardProgramInstance(
    orgID: string,
    instanceID: string,
    ctx: IContext,
  ): Promise<ICardProgramInstance> {
    let org: IOrganization;
    try {
      const request = Utils.getLambdaServiceRequest(
        "organizations",
        3,
        0,
        "GET",
        "/v3.0/{organizationID}",
        ctx,
      );
      request.pathParams = { organizationID: orgID };
      org = await request.send();
    } catch (err) {
      ctx.logger.error("Error on getting org", err);
      throw err;
    }
    const cardPrograms = org?.cardPrograms ?? [];
    const match = cardPrograms.find((cardProgramInstance) => cardProgramInstance.ID === instanceID);
    ctx.logger.info(`Found card program for id ${instanceID}`, match);
    if (!match) {
      ctx.logger.warn("No card program found by ID. Org's card programs are:", cardPrograms);
      throw ApiResponse.invalidRequest("Invalid card program instance ID.");
    }
    return match as ICardProgramInstance;
  }

  static async getCardBalance(ctx: IContext, cardProgram: ICardProgramInstance) {
    const client: IProcessorProxyClient =
      // @ts-expect-error TS18048
      ctx.params.Processor.ProcessorProxyClientFactory.getInstance(cardProgram.comdataID);

    return await client.getCardBalance(ctx, cardProgram);
  }

  static async asyncGetCardActivityFromI2C(
    cardProgram: ICardProgramInstance,
    options: Processor.IGetMultiCardTransactionsHistory,
    ctx: IContext,
  ): Promise<IMFACardTransactionHistory> {
    const client: IProcessorProxyClient =
      // @ts-expect-error TS18048
      ctx.params.Processor.ProcessorProxyClientFactory.getInstance(cardProgram.comdataID);

    return await client.getTransactionsMultiAccounts(ctx, cardProgram, options);
  }
}
