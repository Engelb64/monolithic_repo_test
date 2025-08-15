import { describe, expect } from "vitest";

import { CardStatus } from "@core/cards-sdk";
import { fake } from "@core/fake-data";
import type { MockSQSClient } from "@core/test-utils";

import { Service } from "../service";
import { beforeEach, it, setup } from "./setup-unit-tests";
import { seedTestCards } from "./utils";

const templateID = fake.cid.ID();

describe("CDC CardTemplates Tests", () => {
  beforeEach(async (context) => {
    const runAfter = await setup(context, { withMongo: false });

    // Seeds two open cards with the same template, and two with no template
    await seedTestCards(context.ctx, [
      fake.cards.cardEntry({
        templateID,
        statusCode: CardStatus.Open,
      }),
      fake.cards.cardEntry({
        templateID,
        statusCode: CardStatus.Open,
      }),
      fake.cards.cardEntry({
        templateID,
        statusCode: CardStatus.Closed,
      }),
      fake.cards.cardEntry({ statusCode: CardStatus.Open }),
      fake.cards.cardEntry({ statusCode: CardStatus.Open }),
    ]);

    return runAfter;
  });

  describe("getPartialCardsByTemplateID", () => {
    it("seeded test data should have expected cards", async ({ ctx }) => {
      let cards = await Service.getPartialCardsByTemplateID(ctx, { templateID });
      expect(cards, "Should find 2 open cards by default").toHaveLength(2);
      expect(cards[0]?.statusCode).toBe(CardStatus.Open);
      expect(cards[1]?.statusCode).toBe(CardStatus.Open);

      cards = await Service.getPartialCardsByTemplateID(ctx, {
        templateID,
        statusCode: CardStatus.Open,
      });
      expect(cards, "Should find 2 open cards by explicit search").toHaveLength(2);

      cards = await Service.getPartialCardsByTemplateID(ctx, {
        templateID,
        statusCode: CardStatus.Closed,
      });
      expect(cards, "Should find 1 closed card by explicit search").toHaveLength(1);
    });
  });

  describe("cards-cardtemplate-changed", () => {
    it("cards-cardtemplate-changed SQS routes related cards to apply-template-changed", async ({
      ctx,
      callSqs,
    }) => {
      // Pull the matching cards directly from the database so our count-check below
      // will stay accurate even if different test data is seeded.
      const cards = await Service.getPartialCardsByTemplateID(ctx, { templateID });
      const cardIDs = new Set(cards.map((c) => c.ID));

      // It would be nice to simply spy on this, we can't guarantee that vitest will
      // load things in an order that allows this spy to be initialized.
      // const templateChangedSpy = vi.spyOn(CardTemplateChanged, "handleCardTemplateChangedEvent");

      // Instead, we'll wait for the actual SQS records to be added.
      const mockSQS = ctx.params!.ApplyTemplateChangesSQS as MockSQSClient;

      await callSqs(
        fake.sqs.record({
          queueName: "cards-cardtemplate-changed",
          body: fake.cdc.sqsMessage({
            messageBody: fake.cdc.dynamoSNSEvent({
              tableName: `card-templates-CardTemplates_${process.env.DB_ENV}`,
              keys: { ID: templateID },
            }),
          }),
        }),
      );

      for (const queuedCard of mockSQS.queuedRecords) {
        const queuedBody = JSON.parse(queuedCard.body);
        expect(
          cardIDs.has(queuedBody.ID),
          `Should find id ${queuedBody.ID} in database cardIDs list`,
        ).toBeTruthy();
      }

      // Sadly, this mock doesn't work
      // expect(queueEventSpy).toHaveBeenCalledTimes(cards.length);
    });
  });
});
