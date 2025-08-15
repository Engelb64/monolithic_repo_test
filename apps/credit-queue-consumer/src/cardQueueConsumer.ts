import type {
  ICardInfo,
  ICardStatusElement,
  ICardStatusEventEnvelope,
  IEventHeader,
  IRawCardDetails,
} from "@core/comdata";
import type { IContext } from "@core/common";
import { QueueType } from "@core/sqs";

import { QueueConsumerService } from "./queueConsumerService";
import { type ICardMiscRecord } from "./types";

export class CardQueueConsumer extends QueueConsumerService<ICardStatusElement> {
  constructor(ctx: IContext, errorCallback: (error: Error) => void) {
    super(ctx, {
      type: QueueType.Card,
      topicName: "card-change",
      errorCallback,
    });
  }

  getCardFromElement(element: ICardStatusElement): ICardInfo {
    const e = element as ICardStatusElement;
    return {
      employeeNumber: e.employeeId,
      token: e.token,
      cardHolderFirstName: e.cardHolderFirstName,
      cardHolderLastName: e.cardHolderLastName,
      cardLastFour: e.cardLastFour,
      misc1: e.misc1,
      misc2: e.misc2,
    };
  }

  // default to query our cards table if misc not found but query comdata
  // if that doesn't work just in case this card is not yet known to us
  async getCardMiscFields(
    eventHeader: IEventHeader,
    cardToken: string,
  ): Promise<ICardMiscRecord | undefined> {
    let cardMisc: ICardMiscRecord | undefined;
    try {
      cardMisc = await super.getCardMiscFields(eventHeader, cardToken);
    } catch {
      // try other option below which also supports null return for 404
    }
    if (cardMisc) {
      return cardMisc;
    } else {
      try {
        const cardProfile: IRawCardDetails = await this.requestCardDetails(eventHeader, cardToken);
        return (
          cardProfile &&
          this.miscFormatAndCache(cardToken, cardProfile.miscellaneous1, cardProfile.miscellaneous2)
        );
      } catch (e) {
        this.ctx.logger.warn(`Could not get card ${cardToken} from Comdata.`, { error: e });
        throw new Error("Unable to get card misc fields");
      }
    }
  }

  getSubject(event: IEventHeader, envelope: ICardStatusEventEnvelope): string {
    return envelope.contentType; // must report `card-status-events` for cards service to know what this is
  }
}
