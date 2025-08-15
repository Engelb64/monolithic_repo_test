import type { SNS, SQS } from "aws-sdk";

import type { IWebhook } from "@core/center-sdk";
import {
  type ICardInfo,
  type ICardTransactionElement,
  type ICardTransactionEventEnvelope,
  type IEventHeader,
} from "@core/comdata";
import type { IContext } from "@core/common";
import { QueueType } from "@core/sqs";

import { QueueConsumerService } from "./queueConsumerService";
import type { IDeclineMessage } from "./types";

const RETENTION_SECONDS: number = 180 * 24 * 60 * 60; // 180 days

export class TransactionQueueConsumer extends QueueConsumerService<ICardTransactionElement> {
  protected _declineTopicArn: string;

  constructor(ctx: IContext, errorCallback: (error: Error) => void) {
    super(ctx, {
      type: QueueType.Transaction,
      topicName: "card-transaction",
      errorCallback,
    });

    this._declineTopicArn = `arn:aws:sns:${ctx.config?.region}:${ctx.accountID}:card-transaction-declined-${ctx.env}`;
  }

  getCardFromElement(element: ICardTransactionElement): ICardInfo {
    return element?.card;
  }

  getDeclineCodeFromElement(element: ICardTransactionElement): string | undefined {
    return element?.declineCode;
  }

  async publishDeclined(data: IDeclineMessage): Promise<SNS.PublishResponse> {
    this.ctx.logger.info(`Sending Declined Transaction to ${this._declineTopicArn}:`, data);
    const input: SNS.PublishInput = {
      Message: JSON.stringify(data),
      MessageAttributes: {
        slot: {
          DataType: "String",
          StringValue: this.ctx.alias || "stable",
        },
      },
      Subject: `${data.cardToken}-${data.declineCode}`,
      TopicArn: this._declineTopicArn,
    };

    try {
      return await this._sns.publish(input).promise();
    } catch (error) {
      this.ctx.logger.error(`Error publishing to topicARN: ${input.TopicArn}`, { error });

      throw error;
    }
  }

  async handleMessage(message: SQS.Message) {
    const messageBody = JSON.parse(message.Body!);
    this.ctx.logger.verbose("queue consumer receiving msg", { messageBody });
    const eventHeader = messageBody.body as IEventHeader<ICardTransactionElement>;
    // @ts-expect-error TS2532
    const dbClient = this.ctx.params.DocumentClientFactory(this.ctx);
    const { customer, elements } = eventHeader;
    const [element] = elements;
    if (element === undefined) {
      return;
    }

    // getTime() returns milliseconds, TTL is expressed in seconds
    const ttl = Math.floor(Date.now() / 1000) + RETENTION_SECONDS;
    const item: IWebhook = {
      accountCode: customer.accountNumber,
      customerId: customer.id,
      cardToken: element.card.token,
      idMatchNumber: element.idMatchNumber,
      approvalCode: element.approvalCode,
      elements,
      TTL: ttl,
    };

    try {
      await dbClient
        .put({
          TableName: this.getTableName(),
          Item: item,
          ConditionExpression: "attribute_not_exists(#key)",
          ExpressionAttributeNames: {
            "#key": "idMatchNumber",
          },
        })
        .promise();
      this.ctx.logger.info(
        `Inserted new transaction event for idMatchNumber: ${item.idMatchNumber}, approvalCode: ${item.approvalCode}`,
        item,
      );
    } catch (ex: any) {
      if (ex.code === "ConditionalCheckFailedException") {
        // 3a. Only 1 of the concurrent puts will succeed,
        // the rest should retry recursively
        const r = await dbClient
          .update({
            TableName: this.getTableName(),
            Key: {
              idMatchNumber: item.idMatchNumber,
              approvalCode: item.approvalCode,
            },
            UpdateExpression: "SET #ttl = :ttl, elements = list_append(elements, :elements)",
            ExpressionAttributeNames: {
              "#ttl": "TTL",
            },
            ExpressionAttributeValues: {
              ":elements": item.elements,
              ":ttl": ttl,
            },
            ReturnValues: "ALL_NEW",
          })
          .promise();
        this.ctx.logger.info(
          `Appended new transaction event for idMatchNumber: ${item.idMatchNumber}, approvalCode: ${item.approvalCode}`,
          r.Attributes,
        );
      } else {
        throw ex;
      }
    }

    if (elements?.length) {
      for (const eventElement of elements) {
        const declineCode = this.getDeclineCodeFromElement(eventElement);
        if (!declineCode) continue;

        const card: ICardInfo = this.getCardFromElement(eventElement);

        if (!card.misc1 || !card.misc2) {
          const misc = await this.getCardMiscFields(eventHeader, card.token);
          if (misc) {
            card.misc1 = misc.misc1;
            card.misc2 = misc.misc2;
          }
        }

        const { env, userID } = this.parseMiscFields(card);
        if (this.ctx.env == env && userID) {
          const declineMessage = this.prepareDeclineMessage(eventElement);
          await this.publishDeclined(declineMessage);
        } else {
          this.ctx.logger.verbose("ignoring card for different environment");
        }
      }
    }

    await super.handleMessage(message);
  }

  prepareDeclineMessage(data: ICardTransactionElement): IDeclineMessage {
    return {
      declineCode: data.declineCode,
      declineMessage: data.declineMessage,
      cardToken: data.card.token,
      amount: data.preAuthAmount,
      merchant: data.pos.acceptLocation,
      expirationDate: data.expirationDate,
    };
  }

  getSubject(event: IEventHeader, envelope: ICardTransactionEventEnvelope): string {
    return envelope.content.type;
  }

  getTableName(): string {
    return `WebHookTransaction_${this.ctx.env}`;
  }
}
