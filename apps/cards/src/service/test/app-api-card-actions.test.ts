import { afterAll, describe, expect } from "vitest";

import { CardBehavior, CardStatus, ShippingMethod, type ICard } from "@core/cards-sdk";
import type { ICardStatusEventEnvelope } from "@core/comdata";
import { RoleCode } from "@core/common";
import type { i2cMsg } from "@core/processor-client";
import { Expect } from "@core/test-utils";

import swagger from "../swagger.json";
import CardStatusChangeOpenJSON from "./card-status-change-open.json";
import CardStatusChangeStolenJSON from "./card-status-change-STOLEN.json";
import { beforeEach, it, setup, teardown } from "./setup-unit-tests";
import { formatSNSEvent, getCardByID, getCardEntry, seedTestCards } from "./utils";

describe("Card Actions Tests", () => {
  beforeEach(async (context) => {
    const runAfter = await setup(context, { withMongo: false });

    await seedTestCards(context.ctx);

    return runAfter;
  });

  afterAll(teardown);

  it("should throw 403 on activation for one-time card with pending transaction", async ({
    callAPI,
    ctx,
  }) => {
    const id = "f55026be-7d15-4e8d-affa-ea7f5c06a7a9";
    const originalCard = await getCardByID(ctx, id);

    const response = await callAPI<{ errorMessage: string }>({
      httpMethod: "POST",
      url: "/v3.0/{cardID}/activation",
      pathParams: {
        cardID: id,
      },
      body: {
        userID: "1",
        last4: originalCard?.last4,
      },
    });

    expect(response.statusCode).toEqual(403);
    expect(response.body?.errorMessage).toEqual(
      "Forbidden. A one-time card cannot be modified after the first transaction.",
    );
  });

  it("should activate a credit card object", async ({ callAPI, ctx }) => {
    const id = "f44026be-7d15-4e8d-affa-ea7f5c06a7a9";
    const originalCard = await getCardByID(ctx, id);

    const response = await callAPI({
      httpMethod: "POST",
      url: "/v3.0/{cardID}/activation",
      pathParams: {
        cardID: id,
      },
      body: {
        userID: "1",
        last4: originalCard?.last4,
      },
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(204);

    const updatedCard = await getCardByID(ctx, id);

    expect(updatedCard.statusCode).toEqual(CardStatus.Open);
    expect(updatedCard.isActive).toEqual(true);
  });

  it("should throw 403 on card status change for one-time card with pending transaction", async ({
    callAPI,
  }) => {
    const id = "f55026be-7d15-4e8d-affa-ea7f5c06a7a9";

    const response = await callAPI<{ errorMessage: string }>({
      httpMethod: "PUT",
      url: "/v3.0/{cardID}/status",
      pathParams: {
        cardID: id,
      },
      body: {
        statusCode: "Inactive",
        isAdminLocked: true,
      },
    });

    expect(response.statusCode).toEqual(403);
    expect(response.body?.errorMessage).toEqual(
      "Forbidden. A one-time card cannot be modified after the first transaction.",
    );
  });

  it("should admin lock an inactive card", async ({ callAPI, ctx }) => {
    const id = "f44026be-7d15-4e8d-affa-ea7f5c06a7a9";
    const originalCard = await getCardByID(ctx, id);

    expect(originalCard.statusCode).toEqual(CardStatus.IssuedInactive);

    const response = await callAPI({
      httpMethod: "PUT",
      url: "/v3.0/{cardID}/status",
      pathParams: {
        cardID: id,
      },
      body: {
        statusCode: "Inactive",
        isAdminLocked: true,
      },
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(204);

    const updatedCard = await getCardByID(ctx, id);

    expect(updatedCard.statusCode).toEqual(CardStatus.Inactive);
    expect(updatedCard.isActive).toEqual(false);
  });

  it("should admin unlock an inactive card", async ({ callAPI, ctx }) => {
    const id = "a44026be-7d15-4e8d-affa-ea7f5c06a7a9";
    const originalCard = await getCardByID(ctx, id);

    expect(originalCard.statusCode).toBe(CardStatus.Inactive);
    expect(originalCard.isActive).toBe(false);

    const response = await callAPI({
      httpMethod: "PUT",
      url: "/v3.0/{cardID}/status",
      pathParams: {
        cardID: id,
      },
      body: {
        statusCode: "Open",
      },
    });

    const updatedCard = await getCardByID(ctx, id);

    expect(updatedCard.statusCode).toEqual(CardStatus.IssuedInactive);
    expect(updatedCard.isActive).toEqual(false);
    expect(updatedCard.lockInfo).toBe(undefined);

    expect(response).to.exist;
    expect(response.statusCode).to.equal(204);
  });

  it("should admin lock an active card", async ({ callAPI, ctx }) => {
    const id = "d44026be-7d15-4e8d-affa-ea7f5c06a7a9";
    const originalCard = await getCardByID(ctx, id);

    expect(originalCard.statusCode).toBe(CardStatus.Open);

    const response = await callAPI({
      httpMethod: "PUT",
      url: "/v3.0/{cardID}/status",
      pathParams: {
        cardID: id,
      },
      body: {
        statusCode: "Inactive",
        isAdminLocked: true,
      },
    });

    const updatedCard = await getCardByID(ctx, id, { format: false });

    expect(updatedCard.statusCode).toEqual(CardStatus.Inactive);
    expect(updatedCard.isActive).toEqual(true);
    expect(updatedCard.lockInfo?.isAdminLocked).toBe(true);

    expect(response).to.exist;
    expect(response.statusCode).to.equal(204);
  });

  it("virtual card should be Open on admin unlock", async ({ callAPI, ctx }) => {
    const id = "aaa026be-7d15-4e8d-affa-ea7f5c06a7a9";
    const originalCard = await getCardByID(ctx, id);

    expect(originalCard.statusCode).toBe(CardStatus.Inactive);
    expect(originalCard.isActive).toBe(false);

    const response = await callAPI({
      httpMethod: "PUT",
      url: "/v3.0/{cardID}/status",
      pathParams: {
        cardID: id,
      },
      body: {
        statusCode: "Open",
      },
    });

    const updatedCard = await getCardByID(ctx, id);

    expect(updatedCard.statusCode).toEqual(CardStatus.Open);
    expect(updatedCard.isActive).toEqual(true);
    expect(updatedCard.lockInfo).toBe(undefined);

    expect(response).to.exist;
    expect(response.statusCode).to.equal(204);
  });

  it("should admin unlock an active card", async ({ callAPI, ctx }) => {
    const id = "e44026be-7d15-4e8d-affa-ea7f5c06a7a9";
    const originalCard = await getCardByID(ctx, id);

    expect(originalCard.statusCode).toBe(CardStatus.Inactive);
    expect(originalCard.isActive).toBe(true);

    const response = await callAPI({
      httpMethod: "PUT",
      url: "/v3.0/{cardID}/status",
      pathParams: {
        cardID: id,
      },
      body: {
        statusCode: "Open",
      },
    });

    const updatedCard = await getCardByID(ctx, id);

    expect(updatedCard.statusCode).toEqual(CardStatus.Open);
    expect(updatedCard.isActive).toEqual(true);
    expect(updatedCard.lockInfo).toBe(undefined);

    expect(response).to.exist;
    expect(response.statusCode).to.equal(204);
  });

  it("should spender lock an active card", async ({ callAPI, ctx }) => {
    const id = "b44026be-7d15-4e8d-affa-ea7f5c06a7a9";
    const originalCard = await getCardByID(ctx, id);

    expect(originalCard.statusCode).toBe(CardStatus.Open);

    const response = await callAPI({
      httpMethod: "PUT",
      url: "/v3.0/{cardID}/status",
      pathParams: {
        cardID: id,
      },
      body: {
        statusCode: "Inactive",
      },
    });

    const updatedCard = await getCardByID(ctx, id, { format: false });

    expect(updatedCard.statusCode).toEqual(CardStatus.Inactive);
    expect(updatedCard.isActive).toEqual(true);
    expect(updatedCard.lockInfo?.isAdminLocked).toBe(false);

    expect(response).to.exist;
    expect(response.statusCode).to.equal(204);
  });

  it("should spender unlock an active card", async ({ callAPI, ctx }) => {
    const id = "c44026be-7d15-4e8d-affa-ea7f5c06a7a9";
    const originalCard = await getCardByID(ctx, id, { format: false });

    expect(originalCard.statusCode).toBe(CardStatus.Inactive);
    expect(originalCard.isActive).toBe(true);
    expect(originalCard.lockInfo?.isAdminLocked).toBe(false);

    const response = await callAPI({
      httpMethod: "PUT",
      url: "/v3.0/{cardID}/status",
      pathParams: {
        cardID: id,
      },
      body: {
        statusCode: "Open",
      },
    });

    const updatedCard = await getCardByID(ctx, id);

    expect(updatedCard.statusCode).toEqual(CardStatus.Open);
    expect(updatedCard.isActive).toEqual(true);
    expect(updatedCard.lockInfo?.isAdminLocked).toBe(undefined);

    expect(response).to.exist;
    expect(response.statusCode).to.equal(204);
  });

  it("should admin lock an spender locked active card", async ({ callAPI, ctx }) => {
    const id = "g44026be-7d15-4e8d-affa-ea7f5c06a7a9";
    const originalCard = await getCardByID(ctx, id);

    expect(originalCard.statusCode).toBe(CardStatus.Inactive);
    expect(originalCard.isActive).toBe(true);

    const response = await callAPI({
      httpMethod: "PUT",
      url: "/v3.0/{cardID}/status",
      pathParams: {
        cardID: id,
      },
      body: {
        statusCode: "Inactive",
        isAdminLocked: true,
      },
    });

    const updatedCard = await getCardByID(ctx, id, { format: false });

    expect(updatedCard.statusCode).toEqual(CardStatus.Inactive);
    expect(updatedCard.isActive).toEqual(true);
    expect(updatedCard.lockInfo?.isAdminLocked).toEqual(true);

    expect(response).to.exist;
    expect(response.statusCode).to.equal(204);
  });

  it("should spender unlock an old card", async ({ callAPI, ctx }) => {
    const id = "v44026be-7d15-4e8d-affa-ea7f5c06a7a9";
    const originalCard = await getCardByID(ctx, id);

    expect(originalCard.statusCode).toBe(CardStatus.Inactive);
    expect(originalCard.isActive).toBe(false);
    expect(originalCard.lockInfo?.isAdminLocked).toBe(undefined);

    const response = await callAPI({
      httpMethod: "PUT",
      url: "/v3.0/{cardID}/status",
      pathParams: {
        cardID: id,
      },
      body: {
        statusCode: "Open",
      },
    });

    const updatedCard = await getCardByID(ctx, id);

    expect(updatedCard.statusCode).toEqual(CardStatus.Open);
    expect(updatedCard.isActive).toEqual(true);
    expect(updatedCard.lockInfo?.isAdminLocked).toBe(undefined);

    expect(response).to.exist;
    expect(response.statusCode).to.equal(204);
  });

  it("should block spender unlock of admin locked card", async ({ callAPI, ctx }) => {
    const id = "a44026be-7d15-4e8d-affa-ea7f5c06a7a9";
    ctx.user.roles = [RoleCode.SP];
    const originalCard = await getCardByID(ctx, id, { format: false });

    expect(originalCard.statusCode).toBe(CardStatus.Inactive);
    expect(originalCard.lockInfo?.isAdminLocked).toBe(true);

    const response = await callAPI<{ errorMessage: string }>({
      httpMethod: "PUT",
      url: "/v3.0/{cardID}/status",
      pathParams: {
        cardID: id,
      },
      body: {
        statusCode: "Open",
      },
    });

    expect(response.statusCode).toEqual(403);
    expect(response.body?.errorMessage).toEqual(
      "Forbidden. Spender can not change admin locked card status",
    );

    const updatedCard = await getCardByID(ctx, id, { format: false });

    expect(updatedCard.statusCode).toEqual(CardStatus.Inactive);
    expect(updatedCard.lockInfo?.isAdminLocked).toBe(true);
  });

  it("should block activation of admin locked card", async ({ callAPI, ctx }) => {
    const id = "a44026be-7d15-4e8d-affa-ea7f5c06a7a9";
    ctx.user.roles = [RoleCode.SP];
    const originalCard = await getCardByID(ctx, id, { format: false });

    expect(originalCard.statusCode).toBe(CardStatus.Inactive);
    expect(originalCard.lockInfo?.isAdminLocked).toBe(true);

    const response = await callAPI<{ errorMessage: string }>({
      httpMethod: "POST",
      url: "/v3.0/{cardID}/activation",
      pathParams: {
        cardID: id,
      },
      body: {
        last4: originalCard.last4,
        userID: "1",
      },
    });

    expect(response.statusCode).toEqual(403);
    expect(response.body?.errorMessage).toEqual(
      "Forbidden. Spender can not change admin locked card status",
    );

    const updatedCard = await getCardByID(ctx, id, { format: false });

    expect(updatedCard.statusCode).toEqual(CardStatus.Inactive);
    expect(updatedCard.lockInfo?.isAdminLocked).toBe(true);
  });

  it("should throw 403 on card replacement for one-time card with pending transaction", async ({
    callAPI,
  }) => {
    const id = "f55026be-7d15-4e8d-affa-ea7f5c06a7a9";

    const response = await callAPI<{ errorMessage: string }>({
      httpMethod: "POST",
      url: "/v3.0/{cardID}/replacement",
      pathParams: {
        cardID: id,
      },
      body: {
        userID: "1",
        limit: 777,
        reasonCode: "stolen",
        cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
      },
    });

    expect(response.statusCode).toEqual(403);
    expect(response.body?.errorMessage).toEqual(
      "Forbidden. A one-time card cannot be modified after the first transaction.",
    );
  });

  it("should reissue a credit card object", async ({ callAPI, ctx, callSns }) => {
    const id = "f44026be-7d15-4e8d-affa-ea7f5c06a7a9";
    const originalCard = await getCardByID(ctx, id);

    const response = await callAPI({
      httpMethod: "POST",
      url: "/v3.0/{cardID}/replacement",
      pathParams: {
        cardID: id,
      },
      body: {
        userID: "1",
        limit: 777,
        reasonCode: "stolen",
        cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
      },
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    const newCard = response.body;

    Expect.validSchema(newCard, swagger.definitions, "ReplacementCardResponse");

    // CV3-11422 simulate the STOLEN status event arrive
    const cardStatusEvent = structuredClone(
      CardStatusChangeStolenJSON,
    ) as unknown as ICardStatusEventEnvelope;
    cardStatusEvent.cardToken = originalCard.cardReferenceID;
    cardStatusEvent.content.token = originalCard.cardReferenceID;
    cardStatusEvent.userID = "1";

    const snsEvent = formatSNSEvent(cardStatusEvent);
    await callSns(snsEvent);

    // validate the cards database object shows old card as closed
    const stolenCard = await getCardByID(ctx, originalCard.ID);
    expect(stolenCard.replacedBy).toBeTruthy();
    expect(stolenCard.statusCode).equal(CardStatus.Stolen);

    // now send webhook event to resurrect the card
    const cardStatusOpenEvent = structuredClone(
      CardStatusChangeOpenJSON,
    ) as unknown as ICardStatusEventEnvelope;
    cardStatusOpenEvent.cardToken = stolenCard.cardReferenceID;
    cardStatusOpenEvent.content.token = stolenCard.cardReferenceID;
    cardStatusOpenEvent.userID = stolenCard.cardholderID;

    const resurrectSNSEvent = formatSNSEvent(
      cardStatusOpenEvent as unknown as i2cMsg.INotifyEventAdvance,
    );

    await callSns(resurrectSNSEvent);

    const resurrectedCard = await getCardByID(ctx, originalCard.ID);
    expect(resurrectedCard.statusCode == CardStatus.Open).to.be.true;
    expect(resurrectedCard.reissued).to.not.exist;
  });

  it("should reissue a credit card object preserving limitProfile", async ({
    callAPI,
    ctx,
    callSns,
  }) => {
    const id = "13154267-23c2-46c8-a7c6-6637fcaaeab9";
    const originalCard = await getCardByID(ctx, id);

    const response = await callAPI({
      httpMethod: "POST",
      url: "/v3.0/{cardID}/replacement",
      pathParams: {
        cardID: id,
      },
      body: {
        userID: "1",
        limit: 777,
        reasonCode: "stolen",
        cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
      },
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    const newCard = response.body as object;

    const replacementCardID = newCard["cardID"] as string;
    expect(replacementCardID).to.exist;
    const replacementCard = await getCardByID(ctx, id);
    expect(replacementCard.limitProfile).toEqual(originalCard.limitProfile);
    expect(replacementCard.isLimitProfileLocked).toEqual(originalCard.isLimitProfileLocked);

    Expect.validSchema(newCard, swagger.definitions, "ReplacementCardResponse");

    // CV3-11422 simulate the STOLEN status event arrive
    const cardStatusEvent = structuredClone(
      CardStatusChangeStolenJSON,
    ) as unknown as ICardStatusEventEnvelope;
    cardStatusEvent.cardToken = originalCard.cardReferenceID;
    cardStatusEvent.content.token = originalCard.cardReferenceID;
    cardStatusEvent.userID = "1";

    const snsEvent = formatSNSEvent(cardStatusEvent);
    await callSns(snsEvent);

    // validate the cards database object shows old card as closed
    const stolenCard = await getCardByID(ctx, originalCard.ID);

    expect(stolenCard.statusCode == CardStatus.Stolen).to.be.true;

    // now send webhook event to resurrect the card
    const cardStatusOpenEvent = structuredClone(
      CardStatusChangeOpenJSON,
    ) as unknown as ICardStatusEventEnvelope;
    cardStatusOpenEvent.cardToken = stolenCard.cardReferenceID;
    cardStatusOpenEvent.content.token = stolenCard.cardReferenceID;
    cardStatusOpenEvent.userID = stolenCard.cardholderID;

    const resurrectSNSEvent = formatSNSEvent(
      cardStatusOpenEvent as unknown as i2cMsg.INotifyEventAdvance,
    );

    await callSns(resurrectSNSEvent);

    const resurrectedCard = await getCardByID(ctx, originalCard.ID);
    expect(resurrectedCard.statusCode == CardStatus.Open).to.be.true;
    expect(resurrectedCard.reissued).to.not.exist;
  });

  it("should reissue a fleet card object preserving limitProfile", async ({
    callAPI,
    ctx,
    callSns,
  }) => {
    const id = "cedfd6e9-26ac-481e-8ff4-2efe9ac0d98a";
    const originalCard = await getCardByID(ctx, id);

    const response = await callAPI({
      httpMethod: "POST",
      url: "/v3.0/{cardID}/replacement",
      pathParams: {
        cardID: id,
      },
      body: {
        userID: "1",
        limit: 777,
        reasonCode: "stolen",
        cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
      },
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    const newCard = response.body as object;

    const replacementCardID = newCard["cardID"] as string;
    expect(replacementCardID).to.exist;
    const replacementCard = await getCardByID(ctx, id);
    expect(replacementCard.limitProfile).toEqual(originalCard.limitProfile);
    expect(replacementCard.isLimitProfileLocked).toEqual(originalCard.isLimitProfileLocked);

    Expect.validSchema(newCard, swagger.definitions, "ReplacementCardResponse");

    // CV3-11422 simulate the STOLEN status event arrive
    const cardStatusEvent = structuredClone(
      CardStatusChangeStolenJSON,
    ) as unknown as ICardStatusEventEnvelope;
    cardStatusEvent.cardToken = originalCard.cardReferenceID;
    cardStatusEvent.content.token = originalCard.cardReferenceID;
    cardStatusEvent.userID = "1";

    const snsEvent = formatSNSEvent(cardStatusEvent);
    await callSns(snsEvent);

    // validate the cards database object shows old card as closed
    const stolenCard = await getCardByID(ctx, originalCard.ID);

    expect(stolenCard.statusCode == CardStatus.Stolen).to.be.true;

    // now send webhook event to resurrect the card
    const cardStatusOpenEvent = structuredClone(
      CardStatusChangeOpenJSON,
    ) as unknown as ICardStatusEventEnvelope;
    cardStatusOpenEvent.cardToken = stolenCard.cardReferenceID;
    cardStatusOpenEvent.content.token = stolenCard.cardReferenceID;
    cardStatusOpenEvent.userID = stolenCard.cardholderID;

    const resurrectSNSEvent = formatSNSEvent(
      cardStatusOpenEvent as unknown as i2cMsg.INotifyEventAdvance,
    );

    await callSns(resurrectSNSEvent);

    const resurrectedCard = await getCardByID(ctx, originalCard.ID);
    expect(resurrectedCard.statusCode == CardStatus.Open).to.be.true;
    expect(resurrectedCard.reissued).to.not.exist;
  });

  it("should throw 403 on change card limit for one-time card with pending transaction", async ({
    callAPI,
  }) => {
    const id = "f55026be-7d15-4e8d-affa-ea7f5c06a7a9";

    const response = await callAPI<{ errorMessage: string }>({
      httpMethod: "PUT",
      url: "/v3.0/{cardID}/limit",
      pathParams: {
        cardID: id,
      },
      body: {
        limit: 500,
      },
    });

    expect(response.statusCode).toEqual(403);
    expect(response.body?.errorMessage).toEqual(
      "Forbidden. A one-time card cannot be modified after the first transaction.",
    );
  });

  it("should set card limit", async ({ ctx, callAPI }) => {
    const newCardLimit = 5000;
    const cardReferenceID = "110511853817";
    const cardID = "8faf8762-fedc-4582-110511853817";

    await callAPI({
      httpMethod: "PUT",
      url: "/v3.0/{cardID}/limit",
      pathParams: {
        cardID,
      },
      body: {
        limit: newCardLimit,
      },
    });

    const card = await getCardEntry(ctx, cardReferenceID);

    expect(card).to.exist;
    expect(card?.limit).to.equal(newCardLimit);
  });

  it("card request shouldn't reissue card if address is PO Box and shipping method is priority", async ({
    callAPI,
  }) => {
    // create new card
    const billingAddress = {
      address: "po box 45",
      address2: "12",
      billingCity: "Nashville",
      billingState: "TN",
      billingCountry: "USA",
      billingZipOrPostalCode: "37215",
    };

    const response = await callAPI<ICard>({
      httpMethod: "POST",
      url: "/v3.0",
      body: {
        userID: "1",
        limit: 888,
        cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
        address: {
          ...billingAddress,
        },
      },
    });

    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);

    // reissue card
    const response2 = await callAPI<{ errorMessage: string }>({
      httpMethod: "POST",
      url: "/v3.0/{cardID}/replacement",
      pathParams: {
        cardID: response.body!.ID,
      },
      body: {
        userID: "4",
        reasonCode: "stolen",
        address: {
          address: "po BOX 45",
        },
        cardProgramInstanceID: "MY_ACTIVE_CREDIT_PROGRAM",
        shippingMethod: ShippingMethod.Priority,
      },
    });

    expect(response2).to.exist;
    expect(response2.statusCode).to.equal(400);
    expect(response2.body?.errorMessage).to.equal(
      "Invalid request. Priority shipping is not available for PO Boxes",
    );
  });

  it("should throw error when billing address is invalid", async ({ callAPI }) => {
    const billingAddress = {
      address1: "address1",
      address2: "address2",
      address3: "address3",
      city: "city",
      state: "state",
      country: "country",
      postalCode: "postalCode",
    };

    for (const addressKey of Object.keys(billingAddress)) {
      const billingAddressClone = structuredClone(billingAddress);
      billingAddressClone[addressKey] = "\n" + billingAddressClone[addressKey];

      const response = await callAPI<{ body: string }>({
        httpMethod: "PUT",
        url: "/v3.0/{cardID}/profile",
        pathParams: {
          cardID: "8faf8762-fedc-4582-110511853817",
        },
        body: {
          billingAddress: billingAddressClone,
        },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(400);
      expect(response.body?.body).to.equal(
        `Invalid request. Address contains invalid character(s). Invalid address values ${billingAddressClone[addressKey]}`,
      );
    }
  });

  describe("Card Behavior", () => {
    it("should throw 403 on change card behavior for one-time card with pending transaction", async ({
      callAPI,
    }) => {
      const id = "f55026be-7d15-4e8d-affa-ea7f5c06a7a9";

      const response = await callAPI<{ errorMessage: string }>({
        httpMethod: "PUT",
        url: "/v3.0/{cardID}/behavior",
        pathParams: {
          cardID: id,
        },
        body: {
          cardBehavior: CardBehavior.standard,
        },
      });

      expect(response.statusCode).toEqual(403);
      expect(response.body?.errorMessage).toEqual(
        "Forbidden. A one-time card cannot be modified after the first transaction.",
      );
    });
    it("should update a card's behavior to the one being passed in", async ({ callAPI, ctx }) => {
      const id = "8faf8762-fedc-4582-110511853817";

      const response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{cardID}/behavior",
        pathParams: {
          cardID: id,
        },
        body: {
          cardBehavior: CardBehavior.standard,
        },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(204);

      const updatedCard = await getCardByID(ctx, id);

      expect(updatedCard.cardBehavior).toEqual(CardBehavior.standard);
    });

    it("should update a card's behavior from standard to neverReset", async ({ callAPI, ctx }) => {
      const id = "8faf8762-fedc-4582-110511853817";

      const response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{cardID}/behavior",
        pathParams: {
          cardID: id,
        },
        body: {
          cardBehavior: CardBehavior.neverReset,
        },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(204);

      const updatedCard = await getCardByID(ctx, id);

      expect(updatedCard.cardBehavior).toEqual(CardBehavior.neverReset);
    });

    it("should update a card ", async ({ callAPI, ctx }) => {
      const id = "fea846b2-1c1c-4b3c-a26d-83e59f89e739"; // singleTransaction card

      const response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/{cardID}/behavior",
        pathParams: {
          cardID: id,
        },
        body: {
          cardBehavior: CardBehavior.standard,
        },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(400);

      const updatedCard = await getCardByID(ctx, id);

      expect(updatedCard.cardBehavior).toEqual(CardBehavior.singleTransaction);
    });
  });
});
