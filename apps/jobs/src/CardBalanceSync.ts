import { z } from "zod";

import { CardStatus, type ICard } from "@core/cards-sdk";
import { Card } from "@core/center-sdk";
import { RoleCode, Utils, type IContext, type ILambdaContext, type IUser } from "@core/common";
import { getDBClient } from "@core/dynamodb";
import { ApiResponse, MicroService } from "@core/service";

import { BulkOperation } from "./jobTypes/genericBulkOperation";

const CHUNK_SIZE = 5000;

const OptionsSchema = z.object({
  orgs: z.array(z.string()).nullish(),
});

type Options = z.infer<typeof OptionsSchema>;

type OperationInput = {
  cardID: string;
  orgID: string;
};

// The issue is that Comdata does NOT reset the card limits for their BULK CARD API until the card has been touched either via a webhook OR READ via an INDIVIDUAL CARD READ API
export class CardBalanceSync extends MicroService {
  async invoke(event: unknown, context: ILambdaContext) {
    const ctx = this.createCIDContext(context);
    ctx.requestID = Utils.newID();
    ctx.logger.set({ requestid: ctx.requestID });
    ctx.params = this.params;
    ctx.user = {
      ID: "JOBS_SERVICE",
      loginID: "jobs-service@centerid.com",
      roles: [RoleCode.CR],
      orgID: "0000",
    } as IUser;

    try {
      const options = OptionsSchema.parse(event);
      ctx.logger.verbose("Run Card limits sync with options:", { options });
      return await this.processRecords(ctx, options);
    } catch (error) {
      ctx.logger.error("Error executing card balance sync", { error });
      throw ApiResponse.serverError(error);
    }
  }

  async processRecords(ctx: IContext, options: Options) {
    const uniqueOrgIDs = new Set(options.orgs ?? []);
    const operations = await CardBalanceSync.getOperations(ctx, uniqueOrgIDs);
    const operationChunks = Utils.arrayToChunks(operations, CHUNK_SIZE);

    ctx.logger.verbose(
      `Found ${operations.length} operations to process in ${operationChunks.length} chunks`,
    );

    for (const chunk of operationChunks) {
      try {
        const requestBody = {
          operationType: "cardBalanceSync",
          operations: chunk,
        };

        const { body } = await BulkOperation.start_private(requestBody, ctx);
        ctx.logger.verbose(`Successfully created cardBalanceSync job ${body?.ID}`);
      } catch (error) {
        ctx.logger.error("Error creating cardBalanceSync job", { error });
      }
    }
  }

  private static async getOperations(
    ctx: IContext,
    orgIDs: Set<string>,
  ): Promise<OperationInput[]> {
    if (orgIDs.size === 0) {
      const data = await getDBClient(ctx).read<{ ID: string; orgID: string }>("Cards", {
        indexName: "statusCode-index",
        key: {
          statusCode: CardStatus.Open,
        },
        attributes: ["ID", "orgID"],
      });

      return data.map(({ ID, orgID }) => ({ cardID: ID, orgID }));
    }

    const operations: OperationInput[] = [];
    for (const orgID of orgIDs) {
      try {
        const response = await CardBalanceSync.getAllOpenCardsInOrg(ctx, orgID);

        operations.push(...response.map((card) => ({ cardID: card.ID, orgID })));
      } catch (error) {
        ctx.logger.error("Can't get cards for org", { error, orgID });
      }
    }

    return operations;
  }

  private static async getAllOpenCardsInOrg(ctx: IContext, orgID: string): Promise<ICard[]> {
    const result: ICard[] = [];
    let offset: string | undefined = undefined;
    do {
      const response = await Card.getCards(ctx, {
        orgID,
        limit: 500,
        statuses: [CardStatus.Open],
        offset,
      });

      result.push(...response.items);

      offset = response.pagination?.offset ?? undefined;
    } while (offset);

    return result;
  }
}
