import type { SQS } from "aws-sdk";
import type { z } from "zod";

import type { ICard, ICardProgramInstance } from "@core/cards-sdk";
import type { IContext } from "@core/common";
import type { ComdataSOAP } from "@core/processor-client";
import type { SQSSeeker } from "@core/sqs";

import type { CardsSyncRequest, ComdataCardStatus } from "./CardsSyncMessage";

export type CardsSyncRequest = z.infer<typeof CardsSyncRequest>;
export type ComdataCardStatus = z.infer<typeof ComdataCardStatus>;

export type QueueConsumer = {
  processMessage: (queueSucker: SQSSeeker, rawMessage: SQS.Message) => Promise<void>;
};

export type HeartbeatService = {
  beat: () => void;
  start: () => Promise<void>;
};

export type GetWriteItemsInput = {
  cardProgram: ICardProgramInstance;
  centerCardsByCardReferenceID: Record<string, ICard>;
  comdataCards: ComdataSOAP.ICardListingV02OutputCard[];
};

export type UpdateCenterCardInput = {
  cardProgram: ICardProgramInstance;
  centerCard: ICard;
  comdataCard: ComdataSOAP.ICardListingV02OutputCard;
};

export type GetCenterCardStatusInput = {
  cardProgram: ICardProgramInstance;
  centerCard: ICard;
  comdataCard: ComdataSOAP.ICardListingV02OutputCard;
};

export type Dependency = {
  setCtx?: (ctx: IContext) => void;
};

export type NotificationSeed = {
  cardID: string;
  userID: string;
};
