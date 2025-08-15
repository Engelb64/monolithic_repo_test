import { describe, expect, vi } from "vitest";

import type { CardTemplate } from "@core/card-templates-sdk";
import * as CardTemplatesSDK from "@core/card-templates-sdk/src/server";
import {
  CardBehavior,
  CardStatus,
  ScheduledCardEventType,
  ScheduledEventStatus,
  type ScheduledCardLimitEvent,
} from "@core/cards-sdk";
import { ApiResponse } from "@core/common";
import { fake } from "@core/fake-data";
import { Expect } from "@core/test-utils";

import * as TemplateChanged from "../CardTemplates/TemplateChanged";
import { Service } from "../service";
import { beforeEach, it, setup } from "./setup-unit-tests";
import { getCardByID, seedTestCards } from "./utils";

const templateID = fake.cid.ID();
const noTemplateCardID = fake.cid.ID();
const noScheduleCardID = fake.cid.ID();
const limitScheduleCardID = fake.cid.ID();
const lockScheduleCardID = fake.cid.ID();
const originalLimit = 100;

describe("CDC Cards Tests", () => {
  beforeEach(async (context) => {
    return await setup(context, { withMongo: false });
  });

  describe("apply-template-changes", () => {
    it("cards-apply-template-changes SQS events should be routed properly", async ({ callSqs }) => {
      const templateChangedSpy = vi
        .spyOn(TemplateChanged, "handleApplyTemplateChangesEvent")
        .mockResolvedValue(ApiResponse.noContent());

      await callSqs(
        fake.sqs.record({
          queueName: "cards-apply-template-changes",
          body: {
            ID: fake.cid.ID(),
          },
        }),
      );

      expect(templateChangedSpy).toHaveBeenCalledOnce();
    });
  });
  describe("applyCorpayProfile", () => {
    beforeEach(async (context) => {
      // Note: setup() is called in outer beforeEach, so no need to run it a second time here

      await seedTestCards(context.ctx, [
        fake.cards.cardEntry({
          ID: noTemplateCardID,
          statusCode: CardStatus.Open,
        }),
        fake.cards.cardEntry({
          ID: noScheduleCardID,
          templateID,
          statusCode: CardStatus.Open,
        }),
        fake.cards.cardEntry({
          ID: limitScheduleCardID,
          templateID,
          statusCode: CardStatus.Open,
          limit: originalLimit * 2, // ensure limit is different from the scheduled original limit
          scheduledEvents: [
            fake.cards.schedule({
              type: ScheduledCardEventType.LimitChange,
              status: ScheduledEventStatus.Active,
              originalLimit,
            }),
          ],
        }),
        fake.cards.cardEntry({
          ID: lockScheduleCardID,
          templateID,
          statusCode: CardStatus.Open,
          scheduledEvents: [
            fake.cards.schedule({
              type: ScheduledCardEventType.AdminLock,
              status: ScheduledEventStatus.Active,
            }),
          ],
        }),
        // Extra cards for noise
        fake.cards.cardEntry({ statusCode: CardStatus.Open }),
        fake.cards.cardEntry({ statusCode: CardStatus.Open }),
      ]);
    });

    it("applyCorpayProfile should ignore cards with no templateID", async ({ callSqs }) => {
      const cardTemplatesSpy = vi.spyOn(CardTemplatesSDK, "getCardTemplateById");

      await callSqs(
        fake.sqs.record({
          queueName: "cards-apply-template-changes",
          body: {
            ID: noTemplateCardID,
          },
        }),
      );

      // Safe to assume the method returned early if it didn't call getCardTemplateById()
      expect(cardTemplatesSpy).not.toHaveBeenCalled();
    });

    it(
      "applyCorpayProfile should not persist schedules for non-limit schedules",
      {
        // TODO COR-3561 Finish implementing this!
        todo: true,
      },
      async ({ callSqs }) => {
        const cardTemplatesSpy = vi.spyOn(CardTemplatesSDK, "getCardTemplateById");
        const persistCardChangesSpy = vi
          .spyOn(Service, "persistCardChanges")
          .mockImplementation(() => Promise.reject(new Error("This should not get called")));

        await callSqs(
          fake.sqs.record({
            queueName: "cards-apply-template-changes",
            body: {
              ID: lockScheduleCardID,
            },
          }),
        );

        expect(persistCardChangesSpy).not.toHaveBeenCalled();

        expect(cardTemplatesSpy).toHaveBeenCalledOnce();

        // TODO COR-3561: Mock the TBD call to Corpay API and verify passed-in parameters match expected values.
      },
    );

    it(
      "applyCorpayProfile should persist schedules for limit schedules",
      {
        // TODO COR-3561 Finish implementing this!
        todo: true,
      },
      async ({ ctx, callSqs }) => {
        const card = await getCardByID(ctx, limitScheduleCardID);
        const cardLimit = card.limit;
        expect(cardLimit, "test data is as expected").to.equal(originalLimit * 2);

        const scheduledEvent = card.scheduledEvents?.[0] as ScheduledCardLimitEvent;
        expect(scheduledEvent.originalLimit, "test data is as expected").to.equal(originalLimit);

        const mockTemplate = {
          ID: templateID,
          cardLimit,
          cardBehavior: CardBehavior.standard,
        } as CardTemplate;

        const cardTemplatesSpy = vi
          .spyOn(CardTemplatesSDK, "getCardTemplateById")
          .mockResolvedValue(mockTemplate);
        const persistCardChangesSpy = vi.spyOn(Service, "persistCardChanges").mockResolvedValue();

        await callSqs(
          fake.sqs.record({
            queueName: "cards-apply-template-changes",
            body: {
              ID: limitScheduleCardID,
            },
          }),
        );

        expect(cardTemplatesSpy).toHaveBeenCalledOnce();

        expect(persistCardChangesSpy).toHaveBeenCalledOnce();
        const persistedCard = persistCardChangesSpy.mock.calls?.[0]?.[1]?.cardInfo;
        Expect.exists(persistedCard);
        expect(persistedCard.limit, "Limit should be updated to match the schedule").to.equal(
          scheduledEvent.limit,
        );

        expect(
          persistedCard.scheduledEvents?.[0],
          "scheduled event should be updated with template originalLimit",
        ).toEqual(
          expect.objectContaining({
            limit: scheduledEvent.limit,
            originalLimit: mockTemplate.cardLimit, // originalLimit updated to match the template
          }),
        );

        // TODO COR-3561: Mock the TBD call to Corpay API and verify passed-in parameters match expected values.
      },
    );

    it(
      // TODO COR-3561 Fix the name, create more tests as needed.
      "applyCorpayProfile should call Corpay with expected properties (scenario 1 of N)",
      {
        todo: true,
        skip: true,
      },
      async ({ callSqs }) => {
        await callSqs(
          fake.sqs.record({
            queueName: "cards-apply-template-changes",
            body: {
              ID: limitScheduleCardID,
            },
          }),
        );

        // TODO COR-3561:
        // - Mock the TBD call to Corpay API and verify passed-in parameters match expected values.
        // - Create additional tests for different expected values

        expect(false).toBeTruthy();
      },
    );
  });
});
