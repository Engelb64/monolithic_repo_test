import {
  CardProcessorEventTypes,
  type CardStatus,
  type ICardEntry,
  type ICardSQSRecordMessage,
  type TCardProcessorEventTypes,
} from "@core/cards-sdk";
import type { IContext } from "@core/common";
import type { ISQSClient } from "@core/sqs";

import type { ICardDependencies } from "./lambda";

export type SetCardStatusPayload = ICardSQSRecordMessage &
  Pick<ICardEntry, "cardReferenceID" | "comdataID"> & { statusCode: CardStatus };
export type DeleteCardEventsPayload = ICardSQSRecordMessage & Pick<ICardEntry, "ID">;
export type UnenrollCardPayload = ICardSQSRecordMessage &
  Pick<ICardEntry, "cardReferenceID" | "comdataID">;

export class CardsSQSClient {
  public static getClient(ctx: IContext): ISQSClient {
    const sqsClient = (ctx.params as ICardDependencies).CardsProcessorSQS;
    return sqsClient;
  }

  public static async queueMessage(
    ctx: IContext,
    {
      card,
      eventType,
      statusCode,
    }: {
      card: Pick<ICardEntry, "cardReferenceID" | "comdataID" | "ID" | "orgID">;
      eventType: TCardProcessorEventTypes;
      statusCode?: CardStatus;
    },
  ) {
    const { cardReferenceID, comdataID, ID, orgID } = card;
    const message: ICardSQSRecordMessage | undefined = (() => {
      switch (eventType) {
        case CardProcessorEventTypes.deleteSchedules: {
          const msg: DeleteCardEventsPayload = { eventType, ID, orgID };
          return msg;
        }

        case CardProcessorEventTypes.setCorpayStatus:
          if (statusCode) {
            const msg: SetCardStatusPayload = {
              eventType,
              orgID,
              cardReferenceID,
              comdataID,
              statusCode,
            };
            return msg;
          }
          break;

        case CardProcessorEventTypes.unenroll: {
          const msg: UnenrollCardPayload = { eventType, orgID, cardReferenceID, comdataID };
          return msg;
        }
      }
    })();

    if (message) {
      await CardsSQSClient.getClient(ctx).send(message);
    }
  }
}
