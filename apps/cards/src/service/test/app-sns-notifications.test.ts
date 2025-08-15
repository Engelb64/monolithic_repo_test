import { afterAll, describe, expect, vi } from "vitest";

import { CardBehavior, CardStatus } from "@core/cards-sdk";
import type { ICardStatusEventEnvelope, ICardTransactionEventEnvelope } from "@core/comdata";
import { FeatureTogglesV2, type DeepPartial } from "@core/common";
import { fake } from "@core/fake-data";
import { i2cMsg, type ComdataSOAP } from "@core/processor-client";
import { Expect } from "@core/test-utils";
import type { MockEventStoreV1 } from "@core/test-utils/src/Mocks";

import { SNSService } from "../snsService";
import CardStatusChangeOpenJSON from "./card-status-change-open.json";
import ChangeCardLimitJSON from "./change-card-limit.json";
import ActivateCardJSON from "./D2-activate-card.json";
import OrgUpdateEventJSON from "./org-update-event.json";
import { beforeEach, it, setup, teardown } from "./setup-unit-tests";
import UserUpdateEventJSON from "./user-update-event.json";
import { formatSNSEvent, getCardByID, getCardEntry, seedTestCards } from "./utils";

describe("SNS Notifications Tests", () => {
  beforeEach(async (context) => {
    const runAfter = await setup(context, { withMongo: false });

    await seedTestCards(context.ctx);

    return runAfter;
  });

  afterAll(teardown);

  it("should set card status when no status was set", async ({ callSns, ctx }) => {
    const activateEvent = structuredClone(ActivateCardJSON);
    activateEvent.Card.CardReferenceID = "110511853817";

    await callSns(formatSNSEvent(activateEvent));

    const card = await getCardEntry(ctx, "110511853817");
    expect(card).to.exist;
    expect(card?.statusCode).toBe("Open");
  });

  it("should update card limit", async ({ callSns, ctx }) => {
    const changeLimitEvent = structuredClone(
      ChangeCardLimitJSON,
    ) as unknown as i2cMsg.INotifyEventAdvance;
    changeLimitEvent.Card = {
      CardReferenceID: "110511853817",
    } as unknown as i2cMsg.INotifyEventAdvance["Card"];

    await callSns(formatSNSEvent(changeLimitEvent));

    const card = await getCardEntry(ctx, "110511853817");
    expect(card).to.exist;
    expect(card?.limit).toBe(6000);
  });

  it("should not update card limit to zero", async ({ callSns, ctx }) => {
    const changeLimitEvent = structuredClone(
      ChangeCardLimitJSON,
    ) as unknown as i2cMsg.INotifyEventAdvance;
    changeLimitEvent.Card = {
      CardReferenceID: "110511853817",
    } as unknown as i2cMsg.INotifyEventAdvance["Card"];

    changeLimitEvent["content"].cardLimits.dailyAmountLimit = 0;
    changeLimitEvent["content"].cardLimits.cycleAmountLimit = 0;

    await callSns(formatSNSEvent(changeLimitEvent));

    const card = await getCardEntry(ctx, "110511853817");
    expect(card).to.exist;
    expect(card?.limit).toBe(500000);
  });

  it("should update card profile", async ({ ctx, callSns }) => {
    const userUpdateEvent = structuredClone(UserUpdateEventJSON);

    const topicARN = "arn:aws:sns:us-west-2:563373298995:eventbus-user-update-dev";
    await callSns(
      formatSNSEvent(userUpdateEvent as unknown as i2cMsg.INotifyEventAdvance, topicARN),
    );

    Expect.exists(ctx.params);
    const eventStore = ctx.params.eventStoreClient as MockEventStoreV1;
    const events = await eventStore.getEventsByType(userUpdateEvent.orgID, "card");
    expect(events).toHaveLength(1);
    const [item] = events;
    Expect.exists(item);
    expect(item.entityType).toBe("card");
    expect(item.eventType).toBe("updateProfile");
  });

  it("should ignore org update if featureToggle not set", async ({ callSns }) => {
    const orgUpdateEvent = structuredClone(OrgUpdateEventJSON);

    expect(
      orgUpdateEvent.changes,
      "changes must include shippingAddress to trigger org update",
    ).to.include("shippingAddress");

    // Override the default-true spy set in setup()
    vi.spyOn(FeatureTogglesV2, "orgHasToggle").mockResolvedValue(false);

    const orgUpdateEventSpy = vi.spyOn(SNSService, "orgUpdateEvent");
    const getAllUsersForOrgSpy = vi.spyOn(SNSService, "getAllUsersForOrg");

    const topicARN = "arn:aws:sns:us-west-2:563373298995:eventbus-organization-upsert-dev";
    await callSns(
      formatSNSEvent(orgUpdateEvent as unknown as i2cMsg.INotifyEventAdvance, topicARN),
    );

    expect(orgUpdateEventSpy).toHaveBeenCalledOnce();
    expect(getAllUsersForOrgSpy).toHaveBeenCalledTimes(0);
  });

  it("should respond to card-transaction event", async ({ callSns, ctx }) => {
    Expect.exists(ctx.params);
    const topicARN = "arn:aws:sns:us-west-2:563373298995:card-transaction";
    const cardTransactionEventSpy = vi.spyOn(SNSService, "cardTransactionEvent");
    const corpayClient = ctx.params.Processor.ProcessorProxyClientFactory.getInstance({});
    vi.spyOn(ctx.params.Processor.ProcessorProxyClientFactory, "getInstance").mockReturnValue(
      corpayClient,
    );

    const id = "fea846b2-1c1c-4b3c-a26d-83e59f89e739"; // singleTransaction card
    const card = await getCardByID(ctx, id);
    expect(card.cardBehavior).toBe(CardBehavior.singleTransaction);
    expect(card.isPendingClose).toBe(false);

    const newLimit = ((card.limit + 1000) / 100).toFixed(2).toString();

    const corpayCardProfile: DeepPartial<ComdataSOAP.IInquireCardV02Output> = {
      // Other values are not needed for this test
      amountLimits: {
        // We don't need these to line up with the amount values generated below in eventEnvelope()
        cycleAmountLimit: newLimit,
        cycleAmountLimitAvailable: newLimit,
        cycleAmountLimitHold: "1",
        cycleAmountLimitUsed: "1",
        cycleTxnLimit: "5",
        cycleTxnLimitAvailable: "5", // do not set this to zero!
        cycleTxnLimitHold: "1",
        cycleTxnLimitUsed: "1",
      },
    };

    const corpayClientSpy = vi
      .spyOn(corpayClient, "getRawProfileWithID")
      .mockResolvedValue(corpayCardProfile);

    const event = fake.corpay.eventEnvelope(
      fake.corpay.cardTransactionEnvelope({
        userID: card.cardholderID,
        cardReferenceID: card.cardReferenceID,
        cardExpirationDate: card.expirationYYMM,
        cardLast4: card.last4,
      }),
    );

    await callSns(formatSNSEvent(event as ICardTransactionEventEnvelope, topicARN));

    expect(cardTransactionEventSpy).toHaveBeenCalledOnce();
    expect(corpayClientSpy).toHaveBeenCalledOnce();

    const updatedCard = await getCardByID(ctx, id);
    expect(updatedCard.cardBehavior).toBe(CardBehavior.singleTransaction);
    expect(updatedCard.statusCode).toBe(CardStatus.Open);
    expect(
      updatedCard.isPendingClose,
      "singleTransaction card with txn should be pending close",
    ).toBe(true);

    // Ensure eventbus event was triggered
    const eventStore = ctx.params.eventStoreClient as MockEventStoreV1;
    const events = await eventStore.getEventsByType(updatedCard.orgID, "card");
    expect(events).toHaveLength(1);
    expect(events?.[0]?.eventType).toBe("isPendingClose");
    expect(events?.[0]?.data?.ID).toBe(updatedCard.ID);

    Expect.exists(updatedCard.cardLimits);
    expect(updatedCard.limit).equal(
      i2cMsg.i2cAmountToPennies(corpayCardProfile.amountLimits!.cycleAmountLimit!),
    );
    expect(updatedCard.cardLimits.cycleAmountLimit).equal(
      i2cMsg.i2cAmountToPennies(corpayCardProfile.amountLimits!.cycleAmountLimit!),
    );
    expect(updatedCard.balance).equal(
      i2cMsg.i2cAmountToPennies(corpayCardProfile.amountLimits!.cycleAmountLimitAvailable!),
    );
    expect(updatedCard.cardLimits.cycleAmountLimitAvailable).equal(
      i2cMsg.i2cAmountToPennies(corpayCardProfile.amountLimits!.cycleAmountLimitAvailable!),
    );
    expect(updatedCard.cardLimits.cycleAmountLimitHold).equal(
      i2cMsg.i2cAmountToPennies(corpayCardProfile.amountLimits!.cycleAmountLimitHold!),
    );
    expect(updatedCard.cardLimits.cycleTxnLimit).equal(
      Number.parseInt(corpayCardProfile.amountLimits!.cycleTxnLimit!),
    );
    expect(updatedCard.cardLimits.cycleTxnLimitHold).equal(
      Number.parseInt(corpayCardProfile.amountLimits!.cycleTxnLimitHold!),
    );
    expect(updatedCard.cardLimits.cycleTxnLimitAvailable).equal(
      Number.parseInt(corpayCardProfile.amountLimits!.cycleTxnLimitAvailable!),
    );
  });

  it("should respond to card-transaction event and auto-close singleTransaction card with no remaining transactions", async ({
    callSns,
    ctx,
  }) => {
    Expect.exists(ctx.params);
    const topicARN = "arn:aws:sns:us-west-2:563373298995:card-transaction";
    const cardTransactionEventSpy = vi.spyOn(SNSService, "cardTransactionEvent");
    const corpayClient = ctx.params.Processor.ProcessorProxyClientFactory.getInstance({});
    vi.spyOn(ctx.params.Processor.ProcessorProxyClientFactory, "getInstance").mockReturnValue(
      corpayClient,
    );

    const id = "fea846b2-1c1c-4b3c-a26d-83e59f89e739"; // singleTransaction card
    const card = await getCardByID(ctx, id);
    expect(card.cardBehavior).toBe(CardBehavior.singleTransaction);
    expect(card.isPendingClose).toBe(false);

    const newLimit = ((card.limit + 1000) / 100).toFixed(2).toString();

    const corpayCardProfile: DeepPartial<ComdataSOAP.IInquireCardV02Output> = {
      // Other values are not needed for this test
      amountLimits: {
        // We don't need these to line up with the amount values generated below in eventEnvelope()
        cycleAmountLimit: newLimit,
        cycleAmountLimitAvailable: newLimit,
        cycleAmountLimitHold: "1",
        cycleAmountLimitUsed: "1",
        cycleTxnLimit: "5",
        cycleTxnLimitAvailable: "0",
        cycleTxnLimitHold: "1",
        cycleTxnLimitUsed: "1",
      },
    };

    const corpayClientSpy = vi
      .spyOn(corpayClient, "getRawProfileWithID")
      .mockResolvedValue(corpayCardProfile);

    const event = fake.corpay.eventEnvelope(
      fake.corpay.cardTransactionEnvelope({
        userID: card.cardholderID,
        cardReferenceID: card.cardReferenceID,
        cardExpirationDate: card.expirationYYMM,
        cardLast4: card.last4,
      }),
    );

    await callSns(formatSNSEvent(event as ICardTransactionEventEnvelope, topicARN));

    expect(cardTransactionEventSpy).toHaveBeenCalledOnce();
    expect(corpayClientSpy).toHaveBeenCalledOnce();

    const updatedCard = await getCardByID(ctx, id);
    expect(updatedCard.cardBehavior).toBe(CardBehavior.singleTransaction);
    expect(updatedCard.statusCode).toBe(CardStatus.Closed);
    expect(
      updatedCard.isPendingClose,
      "isPendingClose should be false if card is already closed",
    ).toBe(false);

    Expect.exists(updatedCard.cardLimits);
    expect(updatedCard.limit).equal(
      i2cMsg.i2cAmountToPennies(corpayCardProfile.amountLimits!.cycleAmountLimit!),
    );
    expect(updatedCard.cardLimits.cycleAmountLimit).equal(
      i2cMsg.i2cAmountToPennies(corpayCardProfile.amountLimits!.cycleAmountLimit!),
    );
    expect(updatedCard.balance).equal(
      i2cMsg.i2cAmountToPennies(corpayCardProfile.amountLimits!.cycleAmountLimitAvailable!),
    );
    expect(updatedCard.cardLimits.cycleAmountLimitAvailable).equal(
      i2cMsg.i2cAmountToPennies(corpayCardProfile.amountLimits!.cycleAmountLimitAvailable!),
    );
    expect(updatedCard.cardLimits.cycleAmountLimitHold).equal(
      i2cMsg.i2cAmountToPennies(corpayCardProfile.amountLimits!.cycleAmountLimitHold!),
    );
    expect(updatedCard.cardLimits.cycleTxnLimit).equal(
      Number.parseInt(corpayCardProfile.amountLimits!.cycleTxnLimit!),
    );
    expect(updatedCard.cardLimits.cycleTxnLimitHold).equal(
      Number.parseInt(corpayCardProfile.amountLimits!.cycleTxnLimitHold!),
    );
    expect(updatedCard.cardLimits.cycleTxnLimitAvailable).equal(
      Number.parseInt(corpayCardProfile.amountLimits!.cycleTxnLimitAvailable!),
    );
  });

  it("should respond to card-status event and update limits", async ({ callSns, ctx }) => {
    Expect.exists(ctx.params);
    const topicARN = "arn:aws:sns:us-west-2:563373298995:card-status";
    const cardChangeEventSpy = vi.spyOn(SNSService, "cardChangeEvent");
    const corpayClientSpy = vi.spyOn(
      ctx.params.Processor.ProcessorProxyClientFactory.getInstance({}),
      "getRawProfileWithID",
    );

    const id = "fea846b2-1c1c-4b3c-a26d-83e59f89e739"; // singleTransaction card
    const card = await getCardByID(ctx, id);
    expect(card.cardBehavior).toBe(CardBehavior.singleTransaction);

    expect(card.cardLimits, "test data starts with no cardLimits").to.not.exist;
    expect(card.isPendingClose).equal(false);

    const event = structuredClone(CardStatusChangeOpenJSON) as unknown as ICardStatusEventEnvelope;
    event.cardToken = card.cardReferenceID;
    event.content.token = card.cardReferenceID;
    event.userID = card.cardholderID;
    event.content.cardLimits.cycleAmountLimit = card.limit + 1000; // change this so we can check that it updated

    expect(event.content.cardLimits.cycleAmountLimitAvailable).toBeGreaterThan(0); // ensure non-zero for this test

    await callSns(formatSNSEvent(event, topicARN));
    expect(cardChangeEventSpy).toHaveBeenCalledOnce();
    expect(
      corpayClientSpy,
      "should not try to get card status from CorPay for card-status event",
    ).toHaveBeenCalledTimes(0);

    const updatedCard = await getCardByID(ctx, id);
    expect(updatedCard.cardBehavior).toBe(CardBehavior.singleTransaction);
    expect(
      updatedCard.statusCode,
      "should not auto-close if transaction limit has not been reached",
    ).toBe(CardStatus.Open);
    expect(
      updatedCard.isPendingClose,
      "singleTransaction card with txn should be pending close",
    ).toBe(true);

    // Ensure eventbus event was triggered
    const eventStore = ctx.params.eventStoreClient as MockEventStoreV1;
    const events = await eventStore.getEventsByType(updatedCard.orgID, "card");
    expect(events).toHaveLength(1);
    expect(events?.[0]?.eventType).toBe("isPendingClose");
    expect(events?.[0]?.data?.ID).toBe(updatedCard.ID);

    Expect.exists(updatedCard.cardLimits);
    expect(updatedCard.limit).equal(
      i2cMsg.i2cAmountToPennies(event.content.cardLimits.cycleAmountLimit.toString()),
    );
    expect(updatedCard.cardLimits.cycleAmountLimit).equal(
      i2cMsg.i2cAmountToPennies(event.content.cardLimits.cycleAmountLimit.toString()),
    );
    expect(updatedCard.balance).equal(
      i2cMsg.i2cAmountToPennies(event.content.cardLimits.cycleAmountLimitAvailable.toString()),
    );
    expect(updatedCard.cardLimits.cycleAmountLimitAvailable).equal(
      i2cMsg.i2cAmountToPennies(event.content.cardLimits.cycleAmountLimitAvailable.toString()),
    );
    expect(updatedCard.cardLimits.cycleAmountLimitHold).equal(
      i2cMsg.i2cAmountToPennies(event.content.cardLimits.cycleAmountLimitHold.toString()),
    );
    expect(updatedCard.cardLimits.cycleTxnLimit).equal(
      event.content.cardLimits.cycleTransactionLimit,
    );
    expect(updatedCard.cardLimits.cycleTxnLimitHold).equal(
      event.content.cardLimits.cycleTransactionLimitHold,
    );
    expect(updatedCard.cardLimits.cycleTxnLimitAvailable).equal(
      event.content.cardLimits.cycleTransactionLimitAvailable,
    );
  });

  it("should respond to card-status event and auto-close singleTransaction card with no remaining transactions", async ({
    callSns,
    ctx,
  }) => {
    Expect.exists(ctx.params);
    const topicARN = "arn:aws:sns:us-west-2:563373298995:card-status";
    const cardChangeEventSpy = vi.spyOn(SNSService, "cardChangeEvent");
    const corpayClientSpy = vi.spyOn(
      ctx.params.Processor.ProcessorProxyClientFactory.getInstance({}),
      "getRawProfileWithID",
    );

    const id = "fea846b2-1c1c-4b3c-a26d-83e59f89e739"; // singleTransaction card
    const card = await getCardByID(ctx, id);
    expect(card.cardBehavior).toBe(CardBehavior.singleTransaction);

    expect(card.cardLimits, "test data starts with no cardLimits").to.not.exist;
    expect(card.isPendingClose).equal(false);

    const event = structuredClone(CardStatusChangeOpenJSON) as unknown as ICardStatusEventEnvelope;
    event.cardToken = card.cardReferenceID;
    event.content.token = card.cardReferenceID;
    event.userID = card.cardholderID;
    event.content.cardLimits.cycleAmountLimit = card.limit + 1000; // change this so we can check that it updated
    event.content.cardLimits.cycleTransactionLimitAvailable = 0; // Set to zero for this test to ensure card closes

    expect(event.content.cardLimits.cycleTransactionLimitAvailable).toBe(0); // ensure zero for this test

    await callSns(formatSNSEvent(event, topicARN));
    expect(cardChangeEventSpy).toHaveBeenCalledOnce();
    expect(
      corpayClientSpy,
      "should not try to get card status from CorPay for card-status event",
    ).toHaveBeenCalledTimes(0);

    const updatedCard = await getCardByID(ctx, id);
    expect(updatedCard.statusCode).toBe(CardStatus.Closed);
    expect(
      updatedCard.isPendingClose,
      "isPendingClose should be false if card is already closed",
    ).toBe(false);

    Expect.exists(updatedCard.cardLimits);
    expect(updatedCard.limit).equal(
      i2cMsg.i2cAmountToPennies(event.content.cardLimits.cycleAmountLimit.toString()),
    );
    expect(updatedCard.cardLimits.cycleAmountLimit).equal(
      i2cMsg.i2cAmountToPennies(event.content.cardLimits.cycleAmountLimit.toString()),
    );
    expect(updatedCard.balance).equal(
      i2cMsg.i2cAmountToPennies(event.content.cardLimits.cycleAmountLimitAvailable.toString()),
    );
    expect(updatedCard.cardLimits.cycleAmountLimitAvailable).equal(
      i2cMsg.i2cAmountToPennies(event.content.cardLimits.cycleAmountLimitAvailable.toString()),
    );
    expect(updatedCard.cardLimits.cycleAmountLimitHold).equal(
      i2cMsg.i2cAmountToPennies(event.content.cardLimits.cycleAmountLimitHold.toString()),
    );
    expect(updatedCard.cardLimits.cycleTxnLimit).equal(
      event.content.cardLimits.cycleTransactionLimit,
    );
    expect(updatedCard.cardLimits.cycleTxnLimitHold).equal(
      event.content.cardLimits.cycleTransactionLimitHold,
    );
    expect(updatedCard.cardLimits.cycleTxnLimitAvailable).equal(
      event.content.cardLimits.cycleTransactionLimitAvailable,
    );
  });
});
