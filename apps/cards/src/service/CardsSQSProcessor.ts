import {
  allowedCardStatusesForAutoReissuance,
  CardFormat,
  CardProcessorEventTypes,
  CardStatus,
  type ICardEntry,
  type ICardSQSRecordMessage,
} from "@core/cards-sdk";
import { CIDError, type IContext } from "@core/common";
import { EventStoreBase, type IWriteItem } from "@core/dynamodb";
import { getDBClient } from "@core/dynamodb/src/dependencies";
import type { FeatureFlags } from "@core/feature-flags/src/server";
import { ApiResponse, type IApiResponse } from "@core/service";

import { CardScheduler } from "./CardScheduler";
import type {
  DeleteCardEventsPayload,
  SetCardStatusPayload,
  UnenrollCardPayload,
} from "./CardsSQSClient";
import { CARDS_TABLE_NAME, Service } from "./service";

export type CardReissueCompletePayload = ICardSQSRecordMessage & {
  cardProgramInstanceID: string;
  newExpirationYYMM?: string;
  previousExpirationYYMM?: string;
};

export class CardsSQSProcessor {
  static async start(message: ICardSQSRecordMessage, ctx: IContext): Promise<IApiResponse> {
    ctx.logger.info("Processing SQS event", { message });
    const { eventType } = message;

    switch (eventType) {
      case CardProcessorEventTypes.cardReissuanceCompleted:
        return handleReissueMessageWithFF(ctx, message, (cx, msg) =>
          CardsSQSProcessor.cardReissuanceCompleted(cx, msg as CardReissueCompletePayload),
        );

      case CardProcessorEventTypes.create:
        return CardsSQSProcessor.create(message, ctx);
      case CardProcessorEventTypes.update:
        return CardsSQSProcessor.update(message, ctx);
      case CardProcessorEventTypes.delete:
        return CardsSQSProcessor.delete(message, ctx);
      case CardProcessorEventTypes.addSchedules:
        return ApiResponse.notImplemented();
      case CardProcessorEventTypes.deleteSchedules: {
        const { ID } = message as DeleteCardEventsPayload;
        await CardScheduler.deleteAllEvents(ctx, { ID });
        return ApiResponse.noContent();
      }
      case CardProcessorEventTypes.enroll:
        return ApiResponse.notImplemented();
      case CardProcessorEventTypes.unenroll: {
        const { cardReferenceID, comdataID } = message as UnenrollCardPayload;
        await Service.unenrollCard(ctx, { cardReferenceID, comdataID });
        return ApiResponse.noContent();
      }
      case CardProcessorEventTypes.setCorpayStatus: {
        const { cardReferenceID, comdataID, statusCode } = message as SetCardStatusPayload;
        try {
          await Service.setCardStatus({ cardReferenceID, comdataID }, statusCode, ctx);
        } catch (ex) {
          ctx.logger.warn(`Error: Failed to set card status to ${statusCode}`, {
            details: { cardReferenceID },
            error: ex,
          });
          if (statusCode === CardStatus.Closed) {
            // TODO: We should look at the exception and determine the cause
            //       Is it already in a terminal state? Just update the status on the card
            //       Is there a pending auth? Set the card to inactive with admin-lock
            //       Did it timeout? Fail and let SQS policy retry
            const card = await Service.getCardByReferenceID(ctx, cardReferenceID);
            if (card) {
              card.isPendingClose = true;
              const newStatus = Service.updateLockInfo(card, CardStatus.Inactive, true);
              card.statusCode = newStatus;
              await Service.persistCardStatus(card, ctx);
            }
          }
        }
        return ApiResponse.noContent();
      }
      default:
        ctx.logger.error("Unknown eventType", { message });
        return ApiResponse.notFound();
    }
  }

  static async getCards(
    ctx: IContext,
    cardProgramID: string,
    // previousExpirationYYMM: string,
  ): Promise<ICardEntry[]> {
    try {
      const cards = await getDBClient(ctx).read<ICardEntry>(CARDS_TABLE_NAME, {
        indexName: "cardProgramInstanceID-index",
        key: {
          cardProgramInstanceID: cardProgramID,
        },
        // TODO fix this so we don't have to do line 116
        // filter: { "==": [{ attr: "expirationYYMM", value: previousExpirationYYMM }]}
      });
      ctx.logger.info(`Retrieved ${cards.length} cards for ${cardProgramID}`, { cards });
      return cards;
    } catch (err) {
      ctx.logger.error(`Failed to retrieve cards for ${cardProgramID}`, {
        error: err,
      });
      throw err;
    }
  }

  static async saveChangesToCenter(ctx: IContext, rawWriteItems: IWriteItem[][]) {
    const dbClient = getDBClient(ctx);
    for (const batch of CardsSQSProcessor.getWriteItemBatches(rawWriteItems)) {
      try {
        await dbClient.write(...batch);
      } catch (err) {
        ctx.logger.error("Failed to save changes to center", {
          error: CIDError.exposeErrorProperties(err),
          batch,
        });
        throw err;
      }
    }
  }

  static getWriteItemBatches(rawWriteItems: IWriteItem[][]) {
    return rawWriteItems.reduce(
      (batches, writeItems) => {
        const lastBatch = batches.at(-1);
        if (lastBatch && lastBatch.length + writeItems.length <= 25) {
          lastBatch.push(...writeItems);
        } else {
          batches.push(writeItems);
        }

        return batches;
      },
      [[]] as IWriteItem[][],
    );
  }

  static async cardReissuanceCompleted(
    ctx: IContext,
    message: CardReissueCompletePayload,
  ): Promise<IApiResponse> {
    const { cardProgramInstanceID, newExpirationYYMM, previousExpirationYYMM } = message;

    if (!previousExpirationYYMM) {
      ctx.logger.error("previousExpirationYYMM is required");
      return ApiResponse.ok("previousExpirationYYMM is required");
    }
    if (!newExpirationYYMM) {
      ctx.logger.error("newExpirationYYMM is required");
      return ApiResponse.ok("newExpirationYYMM date is required");
    }
    const cards = await CardsSQSProcessor.getCards(
      ctx,
      cardProgramInstanceID,
      // previousExpirationYYMM,
    );
    const updates: IWriteItem[][] = cards.reduce<IWriteItem[][]>((acc, card) => {
      if (
        card.expirationYYMM === previousExpirationYYMM &&
        card.cardFormat === CardFormat.physical &&
        allowedCardStatusesForAutoReissuance.includes(card.statusCode)
      ) {
        card.expirationYYMM = newExpirationYYMM;
        const cardRecord: IWriteItem = {
          tableName: CARDS_TABLE_NAME,
          itemToPut: card,
        };
        const eventRecord: IWriteItem = {
          tableName: "EventStore",
          itemToPut: EventStoreBase.createEvent(
            "card",
            "updateCardStatus",
            card.ID,
            card.orgID,
            card,
          ),
        };
        acc.push([cardRecord, eventRecord]);
      }
      return acc;
    }, []);
    await CardsSQSProcessor.saveChangesToCenter(ctx, updates);

    ctx.logger.verbose("Completed!");
    return ApiResponse.ok("Card expirations updated completed!");
  }

  static update(_payload: ICardSQSRecordMessage, _ctx: IContext): Promise<IApiResponse> {
    return Promise.reject(ApiResponse.notImplemented());
  }

  static create(_payload: ICardSQSRecordMessage, _ctx: IContext): Promise<IApiResponse> {
    return Promise.reject(ApiResponse.notImplemented());
  }

  static delete(_payload: ICardSQSRecordMessage, _ctx: IContext): Promise<IApiResponse> {
    return Promise.reject(ApiResponse.notImplemented());
  }
}

const handleReissueMessageWithFF = async (
  ctx: IContext,
  message: ICardSQSRecordMessage,
  fn: (ctx: IContext, message: ICardSQSRecordMessage) => Promise<IApiResponse>,
) => {
  return callWithFeatureCheck(ctx, message, "release-card-reissuance-backend", fn);
};

const callWithFeatureCheck = async (
  ctx: IContext,
  message: ICardSQSRecordMessage,
  flagName: keyof FeatureFlags,
  fn: (ctx: IContext, message: ICardSQSRecordMessage) => Promise<IApiResponse>,
  // eslint-disable-next-line max-params
) => {
  const { orgID } = message;
  const allowCardReissuanceManagement = await ctx.params?.featureFlags?.getFlagValue(
    {
      organization: { key: orgID },
    },
    flagName,
  );

  if (!allowCardReissuanceManagement) {
    ctx.logger.info("Card reissuance is not allowed", { message });
    return ApiResponse.noContent();
  }

  return fn(ctx, message);
};
