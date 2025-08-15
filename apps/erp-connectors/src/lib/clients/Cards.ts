import type { ICard } from "@core/cards-sdk";
import { getLambdaServiceRequest, type IContext } from "@core/common";

export const Cards = {
  async getCard(ctx: IContext, offset?: string) {
    const request = getLambdaServiceRequest("cards", 3, 0, "GET", "/v3.0/private", ctx);
    request.queryParams = offset ? { limit: 1000, offset } : { limit: 1000 };
    const cards = await request.send();
    return { items: cards.items, responseOffset: cards.pagination.offset };
  },

  async getAll(ctx: IContext): Promise<ICard[]> {
    try {
      let cards: ICard[] = [];
      let cardsOffset: string | undefined;
      do {
        const { items, responseOffset } = await Cards.getCard(ctx, cardsOffset);
        cardsOffset = responseOffset;
        if (items.length !== 0) {
          cards = [...cards, ...items];
        }
      } while (cardsOffset !== null);
      return cards;
    } catch (error) {
      ctx.logger.error("Failed to get cards.", { error });
      return [];
    }
  },
};
