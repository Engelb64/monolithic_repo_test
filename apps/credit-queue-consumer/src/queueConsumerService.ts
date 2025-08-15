import type { SNS, SQS } from "aws-sdk";
import { Consumer } from "sqs-consumer";

import { type IComdataCustomerID } from "@core/cards-sdk";
import { Card } from "@core/center-sdk";
import type {
  ICardInfo,
  ICardMiscInfo,
  ICardStatusElement,
  ICardTransactionElement,
  IEventEnvelope,
  IEventHeader,
  IRawCardDetails,
} from "@core/comdata";
import { asBool, AWSUtils, type IContext } from "@core/common";
import {
  retryOperation,
  type ComdataSOAP,
  type IProcessorProxyClient,
} from "@core/processor-client";
import type { QueueType } from "@core/sqs";

import { TransactionsConfig, type ICardMiscRecord } from "./types";

type QueueConsumerServiceConstructorInput = {
  errorCallback: (error: Error) => void;
  topicName: string;
  type: QueueType.Card | QueueType.Transaction;
};

// consumes queued webhook events and distributes
export abstract class QueueConsumerService<
  T extends ICardTransactionElement | ICardStatusElement =
    | ICardTransactionElement
    | ICardStatusElement,
> {
  protected ctx: IContext;
  protected _sns: SNS;
  protected _topicArn: string;
  protected _queueType: QueueType.Card | QueueType.Transaction;
  protected _consumer: Consumer;
  protected cardsCache: ICardMiscRecord[] = [];
  protected cardsCacheMaxLength: number =
    Number.parseInt(process.env["CardsCacheMaxLength"] ?? "", 10) || 500;

  protected constructor(
    ctx: IContext,
    { type, topicName, errorCallback }: QueueConsumerServiceConstructorInput,
  ) {
    this._queueType = type;
    if (!ctx.accountID) {
      ctx.accountID = "563373298995";
    }

    let visibilityTimeout = 60; // in case lambda calls are slow
    const envVisibilityTimeout = process.env["ProcessorQueueVisibilityTimeout"];
    if (envVisibilityTimeout) {
      visibilityTimeout = Number.parseInt(envVisibilityTimeout, visibilityTimeout);
    }

    const queueURL = TransactionsConfig.getQueueName(ctx.env, type);
    this.ctx = ctx;
    this._consumer = Consumer.create({
      region: ctx.config?.region,
      queueUrl: queueURL,
      handleMessage: this.handleMessage.bind(this),
      visibilityTimeout,
    });

    this._consumer.on("error", errorCallback);
    this._consumer.on("processing_error", errorCallback);
    this._consumer.on("timeout_error", errorCallback);

    // some extra logging
    this._consumer.on("message_received", (message) => {
      this.ctx.logger.verbose("queue msg received", message);
    });
    this._consumer.on("message_processed", (message) => {
      this.ctx.logger.verbose("queue msg processed", message);
    });
    this._consumer.on("stopped", () => {
      this.ctx.logger.verbose("queue stopped");
    });
    this._consumer.on("empty", () => {
      this.ctx.logger.verbose("queue empty");
    });

    this._sns = AWSUtils.createSNS(ctx);
    this._topicArn = `arn:aws:sns:${ctx.config?.region}:${ctx.accountID}:${topicName}-${ctx.env}`;
  }

  public set enabled(enabled: boolean) {
    if (enabled) {
      this._consumer.start();
    } else {
      this._consumer.stop();
    }
  }

  public get enabled(): boolean {
    return this._consumer.isRunning;
  }

  /**
   * check the env variable for enabled/disabled and act on it
   */
  public checkEnabledFlag(): boolean {
    const envVarName = TransactionsConfig.enabledEnvVarName[this._queueType];
    if (!envVarName) {
      throw new Error(`Cannot get env var name for queue type ${this._queueType}`);
    }

    const envVar = process.env[envVarName];
    const queueEnabled = envVar === undefined ? true : asBool(envVar);

    if (queueEnabled != this.enabled) {
      const msg = queueEnabled ? "enabled" : "disabled";
      this.ctx.logger.info(`queue consumer ${this._queueType} ${msg}`);
      this.enabled = queueEnabled;
    }

    return queueEnabled;
  }

  protected async publish(data: IEventEnvelope<T>, subject: string): Promise<SNS.PublishResponse> {
    const input: SNS.PublishInput = {
      // only SNS listeners on slot 'stable' should handle this
      MessageAttributes: {
        slot: {
          DataType: "String",
          StringValue: this.ctx.alias || "stable",
        },
      },
      Message: JSON.stringify(data),
      Subject: subject,
      TopicArn: this._topicArn,
    };

    try {
      return await this._sns.publish(input).promise();
    } catch (error) {
      this.ctx.logger.error(`Error publishing to topicARN: ${input.TopicArn}`, { error });

      throw error;
    }
  }

  async handleMessage(message: SQS.Message) {
    this.ctx.logger.verbose("queue consumer receiving msg", message.Body);
    const messageBody = JSON.parse(message.Body!);
    const eventHeader = messageBody.body as IEventHeader<T>;
    this.ctx.logger.set("requestid", eventHeader.id); // correlate with transactions service

    // process each event
    if (eventHeader.elements?.length) {
      this.ctx.logger.info(`redirecting ${eventHeader.elements.length} event elements`);
      for (const eventElement of eventHeader.elements) {
        let card: ICardInfo | null = null;
        if (eventHeader.metadata.change === "virtual-card") {
          // Comdata's virtual cards doesn't have misc fields, we put our additional information into GLCodeXX fields
          // Unfortunately these glcodes are not available in webhook data, so we need to make an additional request to get them
          const client = this.getProxyClient({
            accountCode: eventHeader.customer.accountNumber,
            customerID: eventHeader.customer.id,
          });

          try {
            const virtualCard = await client.getVirtualCardInfo(this.ctx, {
              cardToken: (eventElement as ICardStatusElement).token,
              accountCode: eventHeader.customer.accountNumber,
              customerID: eventHeader.customer.id,
            });

            this.ctx.logger.info(
              `Got virtual card info, gLCode1 is: ${virtualCard.gLCode1}, gLCode2 is:${virtualCard.gLCode2}, gLCode3 is:${virtualCard.gLCode3}`,
            );
            // Just bailing out for now
          } catch {
            // do nothing
          }
        } else {
          card = this.getCardFromElement(eventElement);

          if (!card.misc1 || !card.misc2) {
            const misc = await this.getCardMiscFields(eventHeader, card.token);
            if (misc) {
              card.misc1 = misc.misc1;
              card.misc2 = misc.misc2;
            }
          }

          const { env, userID } = this.parseMiscFields(card);
          if (this.ctx.env == env && userID) {
            // direct to subclass for handling
            const eventEnvelope: IEventEnvelope<T> = {
              env,
              userID,
              cardToken: card.token,
              contentType: eventHeader.event,
              content: eventElement,
              customer: eventHeader.customer,
            };

            try {
              await this.publish(eventEnvelope, this.getSubject(eventHeader, eventEnvelope));
            } catch (error) {
              this.ctx.logger.error("Failed to publish event", { error, eventEnvelope });
              throw error; // throw so we can retry
            }
          } else {
            this.ctx.logger.verbose("ignoring card for different environment");
          }
        }
      }
    } else {
      this.ctx.logger.warn(`ignoring malformed event ${message.Body}`);
    }
    this.ctx.logger.verbose("finished handling envelope");
  }

  miscFormatAndCache(cardToken: string, misc1: string, misc2: string): ICardMiscRecord {
    const result = { token: cardToken, misc1, misc2 };

    if (this.cardsCache.length >= this.cardsCacheMaxLength) {
      this.cardsCache.shift();
    }

    this.cardsCache.push(result);

    return result;
  }

  // default to query our cards table if misc not found (card subclass overrides this)
  async getCardMiscFields(
    _eventHeader: IEventHeader,
    cardToken: string,
  ): Promise<ICardMiscRecord | undefined> {
    const cached = this.cardsCache.find((card) => card.token === cardToken);

    if (cached) {
      return cached;
    }

    try {
      const card = await Card.getByReferenceID(this.ctx, cardToken);

      if (card) {
        const misc = `${this.ctx.env}:${card.cardholderID}`;
        const misc1 = misc.slice(0, 15).toUpperCase();
        const misc2 = misc.slice(15).toUpperCase();
        return this.miscFormatAndCache(cardToken, misc1, misc2);
      }
    } catch (ex) {
      // @ts-expect-error TS18046
      if (ex.statusCode == "404") {
        this.ctx.logger.verbose("ignoring event intended for other environment");
        return;
      } else {
        this.ctx.logger.warn(`Could not get card ${cardToken} from cards service.`, { error: ex });
        throw new Error(`Unable to find card ${cardToken} in env ${this.ctx.env}`);
      }
    }
  }

  /**
   * request card details from Comdata
   * @param eventHeader
   * @param cardToken
   * @returns card details
   * @exception throws if card not found because Comdata is unaware of our environments and we want to escalate error to DLQ
   */
  async requestCardDetails(eventHeader: IEventHeader, cardToken: string): Promise<IRawCardDetails> {
    const client = this.getProxyClient({
      accountCode: eventHeader.customer.accountNumber,
      customerID: eventHeader.customer.id,
    });
    let comdata: ComdataSOAP.IInquireCardV02Output = await client.getRawProfileWithID(
      this.ctx,
      cardToken,
      "T",
    );

    if (!comdata.cardDetails.miscellaneous1 || !comdata.cardDetails.miscellaneous2) {
      let attempt = 1;
      await retryOperation(
        async () => {
          comdata = await client.getRawProfileWithID(this.ctx, cardToken, "T");
          attempt++;
        },
        // Retry if there is an error,
        // or one of one the misc fields is missing
        (err) =>
          (err && err.statusCode >= 500) ||
          !comdata.cardDetails.miscellaneous1 ||
          !comdata.cardDetails.miscellaneous2,
        // Delay should be 0.5s for the 1st attempt,
        // and 1s for the next
        attempt * 500,
        2,
      );
    }

    return comdata.cardDetails;
  }

  public abstract getSubject(event: IEventHeader, envelope: IEventEnvelope<T>): string;

  public abstract getCardFromElement(element: T): ICardInfo;

  public parseMiscFields(card: ICardInfo): Partial<ICardMiscInfo> {
    // unpack the fields we've crammed into the two 15char fields that Comdata lets us use
    // NOTE: they force the contents to uppercase so we reverse that
    //
    //   "misc1": "PROD:5EF51B344D"
    //   "misc2": "FAB400197AE558"
    //
    // becomes:
    //
    // {
    //	env: "prod",
    //  userID: "5ef51b344dfab400197ae558"
    // }
    //
    const [env, userID] =
      card.misc1 && card.misc2 ? `${card.misc1}${card.misc2}`.toLowerCase().split(":") : [];

    if (!userID) {
      this.ctx.logger.warn(`Incomplete Card information arrived for token ${card.token}`, card);
    }

    return { userID, env };
  }

  getProxyClient(customerID: IComdataCustomerID): IProcessorProxyClient {
    return this.ctx.params?.Processor.ProcessorProxyClientFactory.getInstance(customerID);
  }
}
