import { randomUUID } from "crypto";
import moment from "moment";
import { afterAll, describe, expect, vi } from "vitest";

import type { CardTemplate } from "@core/card-templates-sdk";
import * as CardTemplatesSDK from "@core/card-templates-sdk/src/server";
import {
  CardFormat,
  CardStatus,
  ScheduledCardEventType,
  ScheduledEventStatus,
  type ScheduledCardEvent,
  type ScheduledCardLimitEvent,
} from "@core/cards-sdk";
import { fake } from "@core/fake-data";
import { Expect, type IApiCaller } from "@core/test-utils";

import { CardScheduler, type CardEventPayload } from "../CardScheduler";
import { beforeEach, it, setup, teardown } from "./setup-unit-tests";
import { getCardByID, getCardEntry, MockServiceRequest, seedTestCards } from "./utils";

const templateID = fake.cid.ID();
const testCardID = fake.cid.ID();
const testLockedCardID = fake.cid.ID();
const testTemplateCardID = fake.cid.ID();

describe("Card Schedule Tests", () => {
  beforeEach(async (context) => {
    const runAfter = await setup(context, { withMongo: false });
    MockServiceRequest.sentRequests = {};

    await seedTestCards(context.ctx, [
      // Seed an admin-locked card for targeted tests
      fake.cards.cardEntry({
        ID: testLockedCardID,
        statusCode: CardStatus.Inactive,
        isActive: true,
        lockInfo: { isAdminLocked: true },
      }),
      // Seed a non-template card for targeted tests
      fake.cards.cardEntry({
        ID: testCardID,
        cardFormat: CardFormat.physical,
        statusCode: CardStatus.Open,
      }),
      // Seed a template-enabled card for targeted tests
      fake.cards.cardEntry({
        ID: testTemplateCardID,
        templateID,
        statusCode: CardStatus.Open,
      }),
      // Include a variety of other cards to ensure code is tolerant of noise
      fake.cards.cardEntry({
        templateID,
        statusCode: CardStatus.Open,
      }),
      fake.cards.cardEntry({
        templateID,
        statusCode: CardStatus.Closed,
      }),
      fake.cards.cardEntry({ statusCode: CardStatus.Open }),
      fake.cards.cardEntry({ statusCode: CardStatus.Closed }),
    ]);

    return runAfter;
  });

  afterAll(async () => {
    MockServiceRequest.sentRequests = undefined;
    return teardown();
  });

  describe("Admin Lock", () => {
    it("POST should add new admin-lock to card schedule", async ({ callAPI, ctx }) => {
      const id = testCardID;
      let card = await getCardByID(ctx, id);
      expect(card.scheduledEvents).toHaveLength(0);
      const schedule = fake.cards.schedule({
        type: ScheduledCardEventType.AdminLock,
        hasEndDate: true,
      });
      const response = await createSchedule(callAPI, id, schedule);
      expect(response.statusCode).equal(201);

      card = await getCardByID(ctx, id);

      const [firstSchedule] = card.scheduledEvents || [];
      Expect.exists(firstSchedule?.id);
    });

    it("PUT should update existing admin-unlock to card schedule", async ({ callAPI, ctx }) => {
      const id = testCardID;
      let card = await getCardByID(ctx, id);
      expect(card.scheduledEvents).toHaveLength(0);
      const schedule = fake.cards.schedule({ type: ScheduledCardEventType.AdminLock });

      const createResponse = await createSchedule(callAPI, id, schedule);
      expect(createResponse.statusCode).equal(201);
      schedule.status = ScheduledEventStatus.Pending;
      const newSchedule = createResponse.body as unknown as ScheduledCardEvent;
      const scheduleId = newSchedule.id;
      schedule.id = scheduleId;

      schedule.effectiveDate = moment.utc().add(1, "day").format("YYYY-MM-DD");
      const updateResponse = await updateSchedule(callAPI, id, scheduleId, {
        effectiveDate: schedule.effectiveDate,
      });
      expect(updateResponse.statusCode).equal(200);

      card = await getCardByID(ctx, id);
      const [firstSchedule] = card.scheduledEvents || [];
      expect(firstSchedule).toEqual({ ...schedule, createdDate: expect.any(String) });
    });

    it("should delete pending admin lock event when card is admin locked manually", async ({
      ctx,
      callAPI,
    }) => {
      const cardID = testCardID;
      const schedule = fake.cards.schedule({
        type: ScheduledCardEventType.AdminLock,
        hasEndDate: true,
      });
      const createScheduleResponse = await createSchedule(callAPI, cardID, schedule);

      Expect.exists(createScheduleResponse);
      expect(createScheduleResponse.statusCode).to.equal(201);

      const card = await getCardByID(ctx, cardID);
      expect(card.scheduledEvents).toHaveLength(1);
      expect(card.scheduledEvents?.[0]?.status).to.equal("pending");

      const response = await setCardStatus(callAPI, cardID, "Inactive", true);
      Expect.exists(response);
      expect(response.statusCode).to.equal(204);

      const updatedCard = await getCardByID(ctx, cardID);

      expect(updatedCard.statusCode).to.equal("Inactive");
      expect(updatedCard.isAdminLocked).toBe(true);
      expect(updatedCard.scheduledEvents).toHaveLength(0);
    });

    it("should delete pending admin unlock event when card is admin unlocked manually", async ({
      ctx,
      callAPI,
    }) => {
      const cardID = testLockedCardID;
      const schedule = fake.cards.schedule({
        type: ScheduledCardEventType.AdminUnlock,
        hasEndDate: true,
      });
      const createScheduleResponse = await createSchedule(callAPI, cardID, schedule);

      Expect.exists(createScheduleResponse);
      expect(createScheduleResponse.statusCode).to.equal(201);

      const card = await getCardByID(ctx, cardID);
      expect(card.scheduledEvents).toHaveLength(1);
      expect(card.scheduledEvents?.[0]?.status).to.equal("pending");

      const response = await setCardStatus(callAPI, cardID, "Inactive", false);

      Expect.exists(response);
      expect(response.statusCode).to.equal(204);

      const updatedCard = await getCardByID(ctx, cardID);

      expect(updatedCard.statusCode).to.equal("Inactive");
      expect(updatedCard.isAdminLocked).toBe(false);
      expect(updatedCard.scheduledEvents).toHaveLength(0);
    });

    it("should delete pending admin unlock event when card is unlocked manually", async ({
      ctx,
      callAPI,
    }) => {
      const cardID = testLockedCardID;
      const schedule = fake.cards.schedule({
        type: ScheduledCardEventType.AdminUnlock,
        hasEndDate: true,
      });
      const createScheduleResponse = await createSchedule(callAPI, cardID, schedule);

      Expect.exists(createScheduleResponse);
      expect(createScheduleResponse.statusCode).to.equal(201);

      const card = await getCardByID(ctx, cardID);
      expect(card.scheduledEvents).toHaveLength(1);
      expect(card.scheduledEvents?.[0]?.status).to.equal("pending");

      const response = await setCardStatus(callAPI, cardID, "Open");

      Expect.exists(response);
      expect(response.statusCode).to.equal(204);

      const updatedCard = await getCardByID(ctx, cardID);

      expect(updatedCard.statusCode).to.equal("Open");
      expect(updatedCard.isAdminLocked).toBe(false);
      expect(updatedCard.scheduledEvents).toHaveLength(0);
    });
  });

  describe("Limit", () => {
    it("POST should have limit and originalLimit for new limit-change to card schedule", async ({
      callAPI,
      ctx,
    }) => {
      const id = testCardID;
      let card = await getCardByID(ctx, id);
      const originalLimit = card.limit;
      const newLimit = originalLimit + fake.number.int({ min: 100, max: 1000 });
      const secondNewLimit = originalLimit - fake.number.int({ min: 1, max: originalLimit / 2 });
      expect(newLimit).not.toEqual(secondNewLimit);
      expect(originalLimit).not.toEqual(secondNewLimit);
      expect(originalLimit).not.toEqual(newLimit);
      expect(card.scheduledEvents).toHaveLength(0);
      const schedule = fake.cards.schedule({
        type: ScheduledCardEventType.LimitChange,
        hasEndDate: true,
        limit: newLimit,
      });
      const response = await createSchedule(callAPI, id, schedule);
      expect(response.statusCode).equal(201);

      card = await getCardByID(ctx, id);
      const { scheduledEvents, cardReferenceID } = card;
      Expect.exists(scheduledEvents);

      const [firstSchedule] = scheduledEvents;
      const limitSchedule = firstSchedule as ScheduledCardLimitEvent;
      Expect.exists(firstSchedule);
      Expect.exists(limitSchedule.id);
      Expect.exists(limitSchedule.limit);
      Expect.exists(limitSchedule.originalLimit);

      const requests = getSendRequests();
      Expect.exists(requests);
      expect(requests?.length).equal(2);
      const [r1, r2] = requests;
      Expect.exists(r1?.body);
      Expect.exists(r1.body.payload.eventId);
      Expect.exists(r2?.body);
      Expect.exists(r2.body.payload.eventId);
      expect(r1.body.payload.eventId).not.equals(r2.body.payload.eventId);
      expect(r2.body.payload.parentEventId).equals(r1.body.payload.eventId);
      expect(r1.body.payload.childEventId).equals(r2.body.payload.eventId);

      await CardScheduler.handleScheduledEvent(r1.body.payload, ctx);

      let cardEntry = await getCardEntry(ctx, cardReferenceID);
      expect(cardEntry?.limit).equal(newLimit);
      expect(cardEntry?.scheduledEvents).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: r1!.body!.payload.eventId,
            status: ScheduledEventStatus.Active,
          }),
        ]),
      );

      ((se: Partial<ScheduledCardEvent>, l: number) => {
        const sle = se as ScheduledCardLimitEvent;
        sle.limit = l;
      })(schedule, secondNewLimit);
      await updateSchedule(callAPI, id, r1.body.eventId, schedule);

      cardEntry = await getCardEntry(ctx, cardReferenceID);
      expect(cardEntry?.limit).equal(secondNewLimit);

      expect(cardEntry?.scheduledEvents).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: r1!.body!.payload.eventId,
            status: ScheduledEventStatus.Active,
          }),
        ]),
      );

      await CardScheduler.handleScheduledEvent(r2.body.payload, ctx);

      cardEntry = await getCardEntry(ctx, cardReferenceID);
      expect(cardEntry?.limit).equal(originalLimit);
      expect(cardEntry?.scheduledEvents).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            id: r1!.body!.payload.eventId,
            status: ScheduledEventStatus.Completed,
          }),
        ]),
      );
    });

    it("PUT should not call the event-scheduler if only the limit is changed", async ({
      callAPI,
      ctx,
    }) => {
      const id = testCardID;
      let card = await getCardByID(ctx, id);
      expect(card.scheduledEvents).toHaveLength(0);
      const schedule = fake.cards.schedule({
        type: ScheduledCardEventType.LimitChange,
        hasEndDate: true,
        limit: 5000,
      });
      const createResponse = await createSchedule(callAPI, id, schedule);
      expect(createResponse.statusCode).equal(201);
      const body = createResponse.body! as unknown as ScheduledCardLimitEvent;
      const { id: eventId } = body;
      expect(getSendRequests()?.length).equal(2);

      await updateSchedule(callAPI, id, eventId, {
        effectiveDate: schedule.effectiveDate,
        endDate: schedule.endDate,
        limit: 7500,
      });
      expect(getSendRequests()?.length).equal(2);

      card = await getCardByID(ctx, id);
      Expect.exists(card.scheduledEvents);
      const limitEvents = card.scheduledEvents as ScheduledCardLimitEvent[];
      const [limitEvent] = limitEvents;
      expect(limitEvent?.limit).equal(7500);
    });

    describe("Limit with CardTemplate cards", () => {
      it("limit-change card schedule should work with template-controlled cards with null template", async ({
        callAPI,
        ctx,
      }) => {
        vi.spyOn(CardTemplatesSDK, "getCardTemplateById").mockResolvedValue(null);

        const id = testTemplateCardID;
        let card = await getCardByID(ctx, id);
        const originalLimit = card.limit;
        const newLimit = originalLimit + fake.number.int({ min: 1, max: originalLimit / 2 });
        expect(originalLimit).not.toEqual(newLimit);
        expect(card.scheduledEvents).toHaveLength(0);
        const schedule = fake.cards.schedule({
          type: ScheduledCardEventType.LimitChange,
          hasEndDate: true,
          limit: newLimit,
        });
        const response = await createSchedule(callAPI, id, schedule);
        expect(response.statusCode).equal(201);

        card = await getCardByID(ctx, id);
        const { scheduledEvents, cardReferenceID } = card;
        Expect.exists(scheduledEvents);

        const [firstSchedule] = scheduledEvents;
        const limitSchedule = firstSchedule as ScheduledCardLimitEvent;
        Expect.exists(firstSchedule);
        Expect.exists(limitSchedule.id);
        Expect.exists(limitSchedule.limit);
        Expect.exists(limitSchedule.originalLimit);

        const requests = getSendRequests();
        Expect.exists(requests);
        expect(requests?.length).equal(2);
        const [r1, r2] = requests;
        Expect.exists(r1?.body);
        Expect.exists(r1.body.payload.eventId);
        Expect.exists(r2?.body);
        Expect.exists(r2.body.payload.eventId);
        expect(r1.body.payload.eventId).not.equals(r2.body.payload.eventId);
        expect(r2.body.payload.parentEventId).equals(r1.body.payload.eventId);
        expect(r1.body.payload.childEventId).equals(r2.body.payload.eventId);

        await CardScheduler.handleScheduledEvent(r1.body.payload, ctx);

        let cardEntry = await getCardEntry(ctx, cardReferenceID);
        expect(cardEntry?.limit).equal(newLimit);
        expect(cardEntry?.scheduledEvents).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              id: r1!.body!.payload.eventId,
              status: ScheduledEventStatus.Active,
            }),
          ]),
        );

        await CardScheduler.handleScheduledEvent(r2.body.payload, ctx);

        cardEntry = await getCardEntry(ctx, cardReferenceID);
        expect(cardEntry?.limit).equal(originalLimit);
        expect(cardEntry?.scheduledEvents).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              id: r1!.body!.payload.eventId,
              status: ScheduledEventStatus.Completed,
            }),
          ]),
        );
      });

      it("limit-change card schedule should work with template-controlled cards with undefined-limit template", async ({
        callAPI,
        ctx,
      }) => {
        vi.spyOn(CardTemplatesSDK, "getCardTemplateById").mockResolvedValue({
          cardLimit: undefined,
        } as CardTemplate);

        const id = testTemplateCardID;
        let card = await getCardByID(ctx, id);
        const originalLimit = card.limit;
        const newLimit = originalLimit + fake.number.int({ min: 1, max: originalLimit / 2 });
        expect(originalLimit).not.toEqual(newLimit);
        expect(card.scheduledEvents).toHaveLength(0);
        const schedule = fake.cards.schedule({
          type: ScheduledCardEventType.LimitChange,
          hasEndDate: true,
          limit: newLimit,
        });
        const response = await createSchedule(callAPI, id, schedule);
        expect(response.statusCode).equal(201);

        card = await getCardByID(ctx, id);
        const { scheduledEvents, cardReferenceID } = card;
        Expect.exists(scheduledEvents);

        const [firstSchedule] = scheduledEvents;
        const limitSchedule = firstSchedule as ScheduledCardLimitEvent;
        Expect.exists(firstSchedule);
        Expect.exists(limitSchedule.id);
        Expect.exists(limitSchedule.limit);
        Expect.exists(limitSchedule.originalLimit);

        const requests = getSendRequests();
        Expect.exists(requests);
        expect(requests?.length).equal(2);
        const [r1, r2] = requests;
        Expect.exists(r1?.body);
        Expect.exists(r1.body.payload.eventId);
        Expect.exists(r2?.body);
        Expect.exists(r2.body.payload.eventId);
        expect(r1.body.payload.eventId).not.equals(r2.body.payload.eventId);
        expect(r2.body.payload.parentEventId).equals(r1.body.payload.eventId);
        expect(r1.body.payload.childEventId).equals(r2.body.payload.eventId);

        await CardScheduler.handleScheduledEvent(r1.body.payload, ctx);

        let cardEntry = await getCardEntry(ctx, cardReferenceID);
        expect(cardEntry?.limit).equal(newLimit);
        expect(cardEntry?.scheduledEvents).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              id: r1!.body!.payload.eventId,
              status: ScheduledEventStatus.Active,
            }),
          ]),
        );

        await CardScheduler.handleScheduledEvent(r2.body.payload, ctx);

        cardEntry = await getCardEntry(ctx, cardReferenceID);
        expect(cardEntry?.limit).equal(originalLimit);
        expect(cardEntry?.scheduledEvents).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              id: r1!.body!.payload.eventId,
              status: ScheduledEventStatus.Completed,
            }),
          ]),
        );
      });
      it("limit-change card schedule should work with template-controlled cards with limit-controlling template", async ({
        callAPI,
        ctx,
      }) => {
        const id = testTemplateCardID;
        let card = await getCardByID(ctx, id);
        const originalLimit = card.limit;
        const newLimit = originalLimit + fake.number.int({ min: 1, max: originalLimit / 2 });

        expect(originalLimit).not.toEqual(newLimit);
        expect(card.scheduledEvents).toHaveLength(0);
        const schedule = fake.cards.schedule({
          type: ScheduledCardEventType.LimitChange,
          hasEndDate: true,
          limit: newLimit,
        });
        const response = await createSchedule(callAPI, id, schedule);
        expect(response.statusCode).equal(201);

        card = await getCardByID(ctx, id);
        const { scheduledEvents, cardReferenceID } = card;
        Expect.exists(scheduledEvents);

        const [firstSchedule] = scheduledEvents;
        const limitSchedule = firstSchedule as ScheduledCardLimitEvent;
        Expect.exists(firstSchedule);
        Expect.exists(limitSchedule.id);
        expect(limitSchedule.limit).toEqual(newLimit);
        expect(
          limitSchedule.originalLimit,
          // In the real world, the card's limit will already match the template
          "originalLimit should match card because we haven't yet queried for the template",
        ).toEqual(originalLimit);

        // Now, we can mock that the template has changed its value
        const [templateDailyLimit, templateLimit] = [
          originalLimit - fake.number.int({ min: 1, max: originalLimit / 2 }),
          originalLimit - fake.number.int({ min: 1, max: originalLimit / 2 }),
        ].sort();
        vi.spyOn(CardTemplatesSDK, "getCardTemplateById").mockResolvedValue({
          cardLimit: templateLimit,
          // Add a daily limit to test that we are not overriding it
          dailyLimit: templateDailyLimit,
        } as CardTemplate);

        const requests = getSendRequests();
        Expect.exists(requests);
        expect(requests?.length).equal(2);
        const [r1, r2] = requests;
        Expect.exists(r1?.body);
        Expect.exists(r1.body.payload.eventId);
        Expect.exists(r2?.body);
        Expect.exists(r2.body.payload.eventId);
        expect(r1.body.payload.eventId).not.equals(r2.body.payload.eventId);
        expect(r2.body.payload.parentEventId).equals(r1.body.payload.eventId);
        expect(r1.body.payload.childEventId).equals(r2.body.payload.eventId);

        await CardScheduler.handleScheduledEvent(r1.body.payload, ctx);

        let cardEntry = await getCardEntry(ctx, cardReferenceID);
        Expect.exists(cardEntry);
        expect(cardEntry.limit).equal(newLimit);
        expect(cardEntry.scheduledEvents).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              id: r1!.body!.payload.eventId,
              status: ScheduledEventStatus.Active,
              // In the real world, the card's limit will already match the template
              // but this test ensures we always grab the latest values
              originalLimit: templateLimit,
            }),
          ]),
        );

        await CardScheduler.handleScheduledEvent(r2.body.payload, ctx);

        cardEntry = await getCardEntry(ctx, cardReferenceID);
        expect(cardEntry?.limit, "limit should be restored to templateLimit").equal(templateLimit);
        expect(cardEntry?.scheduledEvents).toEqual(
          expect.arrayContaining([
            expect.objectContaining({
              id: r1!.body!.payload.eventId,
              status: ScheduledEventStatus.Completed,
            }),
          ]),
        );
      });
    });
  });

  describe("Modify Schedules", () => {
    it("PUT should call the event-scheduler one more time if only the effectiveDate is changed", async ({
      callAPI,
      ctx,
    }) => {
      const id = testCardID;
      const card = await getCardByID(ctx, id);
      expect(card.scheduledEvents).toHaveLength(0);
      const schedule = fake.cards.schedule({
        type: ScheduledCardEventType.LimitChange,
        effectiveDateInPast: true,
        hasEndDate: true,
        limit: 5000,
      });
      const createResponse = await createSchedule(callAPI, id, schedule);
      expect(createResponse.statusCode).equal(201);
      const body = createResponse.body! as unknown as ScheduledCardLimitEvent;
      const { id: eventId } = body;
      expect(getSendRequests()?.length).equal(2);

      const newEffectiveDate = fake.date.soon().toISOString().slice(0, 10);
      const updateResponse = await updateSchedule(callAPI, id, eventId, {
        effectiveDate: newEffectiveDate,
        endDate: schedule.endDate,
      });
      expect(updateResponse.statusCode).equal(200);

      const requests = getSendRequests();
      Expect.exists(requests);
      expect(requests.length).equal(3);
      const [r1, r2, r3] = requests;
      expect(r1?.body?.eventId).equal(r3?.body?.eventId);
      expect(r3?.body?.effectiveDate).equal(newEffectiveDate);
      expect(r3?.body?.payload.parentEventId).not.exist;
      expect(r3?.body?.payload.childEventId).equal(r2?.body?.eventId);
    });

    it("PUT should call the event-scheduler one more time if only the endDate is changed", async ({
      callAPI,
      ctx,
    }) => {
      const id = testCardID;
      const card = await getCardByID(ctx, id);
      expect(card.scheduledEvents).toHaveLength(0);
      const schedule = fake.cards.schedule({
        type: ScheduledCardEventType.LimitChange,
        hasEndDate: true,
        limit: 5000,
      });
      const createResponse = await createSchedule(callAPI, id, schedule);
      expect(createResponse.statusCode).equal(201);
      const body = createResponse.body! as unknown as ScheduledCardLimitEvent;
      const { id: eventId } = body;
      expect(getSendRequests()?.length).equal(2);

      const newEndDate = moment(schedule.endDate, "YYYY-MM-DD").add(2, "day").format("YYYY-MM-DD");
      const updateResponse = await updateSchedule(callAPI, id, eventId, {
        effectiveDate: schedule.effectiveDate,
        endDate: newEndDate,
      });
      expect(updateResponse.statusCode).equal(200);

      const requests = getSendRequests();
      Expect.exists(requests);
      expect(requests?.length).equal(3);
      const [r1, r2, r3] = requests;
      expect(r2?.body?.eventId).equal(r3?.body?.eventId);
      expect(r3?.body?.effectiveDate).equal(newEndDate);
      expect(r3?.body?.payload.childEventId).not.exist;
      expect(r3?.body?.payload.parentEventId).equal(r1?.body?.eventId);
    });

    it("PUT should call the event-scheduler two more times if both the effectiveDate and endDate are changed", async ({
      callAPI,
    }) => {
      const cardId = testCardID;
      const schedule = fake.cards.schedule({
        type: ScheduledCardEventType.LimitChange,
        hasEndDate: true,
        limit: 5000,
      });
      const createResponse = await createSchedule(callAPI, cardId, schedule);
      expect(createResponse.statusCode).equal(201);
      const body = createResponse.body! as unknown as ScheduledCardLimitEvent;
      const { id: eventId } = body;
      expect(getSendRequests()?.length).equal(2);

      const newEffectiveDate = moment.utc().add(1, "day").format("YYYY-MM-DD");
      const newEndDate = moment.utc().add(8, "day").format("YYYY-MM-DD");
      const updateResponse = await updateSchedule(callAPI, cardId, eventId, {
        effectiveDate: newEffectiveDate,
        endDate: newEndDate,
      });
      expect(updateResponse.statusCode).equal(200);
      const requests = getSendRequests();
      Expect.exists(requests);
      expect(requests.length).equal(4);
      const [r1, r2, r3, r4] = requests;
      expect(r1?.body?.eventId).equal(r3?.body?.eventId);
      expect(r3?.body?.effectiveDate).equal(newEffectiveDate);
      expect(r2?.body?.eventId).equal(r4?.body?.eventId);
      expect(r4?.body?.effectiveDate).equal(newEndDate);
      expect(r3?.body?.payload.eventId).equal(r3?.body?.eventId);
      expect(r3?.body?.payload.childEventId).equal(r2?.body?.eventId);
      expect(r3?.body?.payload.parentEventId).not.exist;
      expect(r4?.body?.payload.eventId).equal(r4?.body?.eventId);
      expect(r4?.body?.payload.parentEventId).equal(r1?.body?.eventId);
      expect(r4?.body?.payload.childEventId).not.exist;
    });

    it("PUT should call POST on the event-scheduler if endDate is added to a schedule", async ({
      callAPI,
    }) => {
      const cardId = testCardID;
      const schedule = fake.cards.schedule({ type: ScheduledCardEventType.Close });
      const createResponse = await createSchedule(callAPI, cardId, schedule);
      expect(createResponse.statusCode).equal(201);
      const body = createResponse.body! as unknown as ScheduledCardLimitEvent;
      const { id: eventId } = body;
      expect(getSendRequests()?.length).equal(1);

      const newEffectiveDate = "2025-01-02";
      const newEndDate = "2025-02-03";
      const updateResponse = await updateSchedule(callAPI, cardId, eventId, {
        effectiveDate: newEffectiveDate,
        endDate: newEndDate,
      });
      expect(updateResponse.statusCode).equal(200);
      const requests = getSendRequests();
      Expect.exists(requests);
      expect(requests?.length).equal(3);
      const [r1, r2, r3] = requests;
      expect(r2?.method).equal("PUT");
      expect(r3?.method).equal("POST");
      expect(r1?.body?.eventId).equal(r2?.body?.eventId);
      expect(r3?.body?.effectiveDate).equal(newEndDate);
      expect(r3?.body?.payload.parentEventId).equal(r1?.body?.eventId);
      expect(r3?.body?.payload.childEventId).not.exist;
      expect(r2?.body?.payload.childEventId).equal(r3?.body?.eventId);
      expect(r2?.body?.payload.parentEventId).not.exist;
    });

    it("PUT should call DELETE on the event-scheduler if endDate is removed from a schedule", async ({
      callAPI,
    }) => {
      const cardId = testCardID;
      const schedule = fake.cards.schedule({
        type: ScheduledCardEventType.LimitChange,
        hasEndDate: true,
        limit: 5000,
      });
      const createResponse = await createSchedule(callAPI, cardId, schedule);
      expect(createResponse.statusCode).equal(201);
      const body = createResponse.body! as unknown as ScheduledCardLimitEvent;
      const { id: eventId } = body;
      expect(getSendRequests()?.length).equal(2);

      const newEffectiveDate = "2025-01-02";
      const updateResponse = await updateSchedule(callAPI, cardId, eventId, {
        effectiveDate: newEffectiveDate,
      });
      expect(updateResponse.statusCode).equal(200);
      const requests = getSendRequests();
      Expect.exists(requests);
      expect(requests?.length).equal(4);
      const [r1, r2, r3, r4] = requests;
      expect(r1?.body?.eventId).equal(r3?.body?.eventId);
      expect(r2?.body?.payload.parentEventId).equal(r1?.body?.eventId);
      expect(r2?.body?.payload.childEventId).not.exist;
      expect(r1?.body?.payload.childEventId).equal(r2?.body?.eventId);
      expect(r1?.body?.payload.parentEventId).not.exist;
      expect(r3?.method).equal("PUT");
      expect(r4?.method).equal("DELETE");
      expect(r3?.body?.payload.childEventId).not.exist;
      expect(r3?.body?.payload.parentEventId).not.exist;
      expect(r4?.path.endsWith(r2?.body?.eventId ?? "<OOPS>"));
    });

    it("DELETE should should remove schedule card schedule", async ({ callAPI, ctx }) => {
      const id = testCardID;
      let card = await getCardByID(ctx, id);
      expect(card.scheduledEvents).toHaveLength(0);
      const schedule = fake.cards.schedule({ type: ScheduledCardEventType.AdminUnlock });
      let response = await callAPI<{ errorMessage: string }>({
        httpMethod: "POST",
        url: "/v3.0/{cardID}/schedule",
        pathParams: {
          cardID: id,
        },
        body: schedule,
      });
      schedule.status = ScheduledEventStatus.Pending;
      expect(response.statusCode).equal(201);

      card = await getCardByID(ctx, id);
      const [firstSchedule] = card.scheduledEvents || [];
      Expect.exists(firstSchedule?.id);
      schedule.id = firstSchedule?.id;
      expect(firstSchedule).toEqual({ ...schedule, createdDate: expect.any(String) });

      response = await callAPI<{ errorMessage: string }>({
        httpMethod: "DELETE",
        url: "/v3.0/{cardID}/schedule/{eventId}",
        pathParams: {
          cardID: id,
          eventId: schedule.id!,
        },
      });

      expect(response.statusCode).equal(200);

      card = await getCardByID(ctx, id);
      expect(card.scheduledEvents).toHaveLength(0);
    });

    it("DELETE should fail with 404 if card does not exist", async ({ callAPI }) => {
      const response = await deleteSchedule(callAPI, randomUUID(), randomUUID());

      expect(response.statusCode).equal(404);
    });

    it("DELETE should fail with 404 if schedule does not exist", async ({ callAPI }) => {
      const id = testCardID;

      const response = await deleteSchedule(callAPI, id, randomUUID());

      expect(response.statusCode).equal(404);
    });

    it("should create schedules for a new card", async ({ ctx, callAPI }) => {
      const cardID = testCardID;
      const schedules = [
        fake.cards.schedule({ type: ScheduledCardEventType.Close }),
        fake.cards.schedule({
          type: ScheduledCardEventType.LimitChange,
          hasEndDate: true,
          limit: 100,
        }),
      ];
      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0/schedule/bulk",
        body: [
          {
            cardID,
            schedules,
          },
        ],
      });

      Expect.exists(response);
      expect(response.statusCode).to.equal(204);

      const card = await getCardByID(ctx, cardID);
      expect(card.scheduledEvents).toHaveLength(2);
      expect(card.scheduledEvents?.every(({ status }) => status === "pending")).to.be.true;
      const requests = getSendRequests();
      expect(requests?.length).equal(3);
    });
  });
});

const getSendRequests = () => {
  const { sentRequests } = MockServiceRequest;
  Expect.exists(sentRequests);
  const requests = sentRequests["event-scheduler-v3-0-dev:mock"] as unknown as {
    method: string;
    path: string;
    body?: {
      effectiveDate: string;
      eventId: string;
      payload: CardEventPayload;
      endDate?: string;
    };
  }[];
  return requests;
};

const setCardStatus = (
  caller: IApiCaller,
  cardID: string,
  statusCode: string,
  isAdminLocked?: boolean,
  // eslint-disable-next-line max-params
) =>
  caller<{ errorMessage: string }>({
    httpMethod: "PUT",
    url: "/v3.0/{cardID}/status",
    pathParams: {
      cardID,
    },
    body: {
      statusCode,
      isAdminLocked,
    },
  });

const createSchedule = (
  caller: IApiCaller,
  cardID: string,
  body?: Partial<ScheduledCardLimitEvent>,
) =>
  caller<{ errorMessage: string }>({
    httpMethod: "POST",
    url: "/v3.0/{cardID}/schedule",
    pathParams: {
      cardID,
    },
    body,
  });

const updateSchedule = (
  caller: IApiCaller,
  cardID: string,
  eventId: string,
  body?: Partial<ScheduledCardLimitEvent>,
  // eslint-disable-next-line max-params
) =>
  caller<{ errorMessage: string }>({
    httpMethod: "PUT",
    url: "/v3.0/{cardID}/schedule/{eventId}",
    pathParams: {
      cardID,
      eventId,
    },
    body,
  });

const deleteSchedule = (caller: IApiCaller, cardID: string, eventId: string) =>
  caller({
    httpMethod: "DELETE",
    url: "/v3.0/{cardID}/schedule/{eventId}",
    pathParams: {
      cardID,
      eventId,
    },
  });
