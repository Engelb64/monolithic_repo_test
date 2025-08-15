import { Utils } from "@core/common";

import { Invoker } from "../utils/Invoker";
import type { IOrgData } from "./types";

async function getCardsByPages({
  params,
  invoker,
  list = [],
  offset,
}: {
  params: IOrgData;
  invoker?: Invoker;
  list?: any[];
  offset?: string;
}): Promise<any[]> {
  const cardInvoker = invoker ?? new Invoker("cards", params.slot || "stable", params.env);
  let cardList = list;
  const query: any = {
    orgid: params.orgID,
    limit: "500",
  };

  if (offset) {
    query.offset = offset;
  }

  const result: any = await cardInvoker.sendWithRetry({
    method: "GET",
    resourcePath: "/v3.0",
    params: { query },
  });

  if (result.items) {
    cardList = [...cardList, ...result.items];
  }

  if (result.pagination.offset) {
    return getCardsByPages({
      params,
      invoker: cardInvoker,
      list: cardList,
      offset: result.pagination.offset,
    });
  }

  return cardList;
}

async function provisionCards(params: IOrgData, cards: any[]): Promise<void> {
  console.log(`Provisioning ${cards.length} cards...`);
  const invoker = new Invoker("utils", params.slot || "stable", params.env);

  for (const card of cards) {
    const requestParams: any = {
      query: {
        orgid: params.orgID,
      },
      path: {
        cardToken: card.cardReferenceID,
      },
    };

    await invoker.sendWithRetry({
      method: "POST",
      resourcePath: "/v3.0/synthetic/card/{cardToken}/provision",
      params: requestParams,
      maxRetries: 2,
    });
    await Utils.wait(100);
  }

  return;
}

async function activateCards(params: IOrgData, cards: any[]): Promise<void> {
  console.log(`Activating ${cards.length} cards...`);
  const invoker = new Invoker("utils", params.slot || "stable", params.env);

  for (const card of cards) {
    const requestParams: any = {
      query: {
        orgid: params.orgID,
      },
      path: {
        cardToken: card.cardReferenceID,
      },
      body: {
        status: "Open",
      },
    };

    await invoker.sendWithRetry({
      method: "POST",
      resourcePath: "/v3.0/synthetic/card/{cardToken}/status",
      params: requestParams,
      maxRetries: 2,
    });
    await Utils.wait(100);
  }

  return;
}

export async function prepareCards(dest: IOrgData): Promise<any[]> {
  console.log("Preparing cards...");
  const cards = await getCardsByPages({ params: dest });
  await provisionCards(dest, cards);
  await activateCards(dest, cards);
  console.log(`${cards.length} cards prepared`);

  return cards;
}
