import type { ICardTransactionElement } from "@core/comdata";
import type { IContext } from "@core/common";
import { getDBClient } from "@core/dynamodb";

export type IWebhook = {
  TTL: number;
  accountCode: string;
  approvalCode: number;
  cardToken: string;
  customerId: string;
  elements: ICardTransactionElement[];
  idMatchNumber: string;
};

export class WebhookTransactions {
  /**
   * Returns all webhook transactions for the provided transaction id (aka idMatchNumber)
   *
   * This requires a ctx.params that includes dbClient:DynamoDBClient, and it is expected
   * to throw runtime errors if this is not properly configured.
   */
  public static async getWebhooksByTransactionID(
    ctx: IContext,
    transactionID: string,
  ): Promise<IWebhook[]> {
    return await getDBClient(ctx).read<IWebhook>("WebHookTransaction", {
      key: { idMatchNumber: transactionID },
    });
  }
}
