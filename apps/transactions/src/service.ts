import type { SQS } from "aws-sdk";

import type { ICardTransactionElement, IEventHeader } from "@core/comdata";
import type { IContext } from "@core/common";
import { QueueType } from "@core/sqs";

import { QueueProducerService } from "./queueProducerService";

export class Service {
  static _transactionQueue: QueueProducerService;
  static _cardQueue: QueueProducerService;
  private static _filterConfig: any;

  private static async getFilterConfig(ctx: IContext): Promise<any> {
    if (!Service._filterConfig && ctx.queryConfig) {
      Service._filterConfig = await ctx.queryConfig("transactionsFilter").catch((e) => {
        ctx.logger.warn("Could not get transactionsFilter config", { error: e });
        return [];
      });
    }

    return Service._filterConfig;
  }

  public static transactionQueue(ctx: IContext): QueueProducerService {
    return (Service._transactionQueue ??= new QueueProducerService(ctx, QueueType.Transaction));
  }

  public static cardQueue(ctx: IContext): QueueProducerService {
    return (Service._cardQueue ??= new QueueProducerService(ctx, QueueType.Card));
  }

  static async enqueueRawCardTransaction(
    ctx: IContext,
    rawMessage: IEventHeader,
  ): Promise<SQS.SendMessageResult> {
    return Service.transactionQueue(ctx).enqueueRawMessage(rawMessage);
  }

  static async enqueueRawCardChange(
    ctx: IContext,
    rawMessage: IEventHeader,
  ): Promise<SQS.SendMessageResult> {
    return Service.cardQueue(ctx).enqueueRawMessage(rawMessage);
  }

  static async isFiltered(
    rawMessage: IEventHeader<ICardTransactionElement>,
    ctx: IContext,
  ): Promise<boolean> {
    const element = rawMessage.elements[0]!;

    const isRestored = rawMessage.metadata?.isRestored;
    if (isRestored) {
      return false;
    }

    const filterConfig = await Service.getFilterConfig(ctx);
    if (filterConfig.length === 0) {
      return false;
    }

    ctx.logger.verbose("Filtering incoming transaction based on filterConfig", { filterConfig });

    let result = false;

    for (const filter of filterConfig) {
      const { name, value } = filter;

      switch (name) {
        case "transactionTime": {
          const transactionTime = new Date(element.transactionTime).getTime();
          const isOld = transactionTime < new Date(value).getTime();

          if (isOld) {
            result = true;
          }

          break;
        }

        case "type": {
          const list = Array.isArray(value) ? value : [value];
          const isInTypeList = list.includes(element.type);

          if (isInTypeList) {
            result = true;
          }

          break;
        }

        case "customerID": {
          const customerID = rawMessage.customer.id;
          const list = Array.isArray(value) ? value : [value];
          const isInIDList = list.includes(customerID);

          if (isInIDList) {
            result = true;
          }

          break;
        }
      }
    }

    return result;
  }
}
