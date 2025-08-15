import type { ICard } from "@core/cards-sdk";
import type { ILogger } from "@core/logger";

import { Request } from "./Request";

export type ICardRequest = {
  getByID(cardID: string): Promise<ICard>;
  getByToken(token: string): Promise<ICard>;
  getByUserID(
    userID: string,
    orgID: string,
    data: Record<string, unknown>,
  ): Promise<Record<string, unknown>>;
};

export class Card extends Request implements ICardRequest {
  constructor(logger: ILogger) {
    super(logger, "cards");
  }

  async getByID(cardID: string): Promise<ICard> {
    return (await this.get("/v3.0/{cardID}", { cardID })) as ICard;
  }

  async getByUserID(
    userID: string,
    orgID: string,
    data: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    this.setUser({ ID: userID, orgID });
    data.cards = await this.get("/v3.0/me/private");
    return data;
  }

  async getByToken(cardReferenceID: string): Promise<ICard> {
    return (await this.get("/v3.0/{cardReferenceID}/private", { cardReferenceID })) as ICard;
  }
}
