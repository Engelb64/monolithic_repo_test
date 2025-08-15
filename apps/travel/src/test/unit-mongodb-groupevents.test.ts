import { afterAll, describe, beforeEach as vitestBeforeEach, it as vitestIt } from "vitest";

import { fake } from "@core/fake-data";

import { MongoGroupEvent } from "../MongoGroupEvent";
import { groupEventCollection } from "../schema";
import { setup, teardown, type TravelTestContext } from "./setup-unit-tests";

type LocalTestContext = {
  mongoGroupEvent: MongoGroupEvent;
} & TravelTestContext;

const it = vitestIt<LocalTestContext>;
const beforeEach = vitestBeforeEach<LocalTestContext>;

describe("Mongo groupEvents", () => {
  const testEvent = fake.travel.groupEvent();

  afterAll(teardown);

  beforeEach(async (context) => {
    const runAfter = await setup(context, { withMongo: [groupEventCollection] });

    testEvent.orgID = context.ctx.user.orgID;

    context.mongoGroupEvent = new MongoGroupEvent(context.ctx, context.ctx.user.orgID);

    context.ctx.user = context.testUsers.financeManager;

    try {
      await context.mongoGroupEvent.createGroupEvent(testEvent);
    } catch (err) {
      console.log(err);
      throw err;
    }

    return runAfter;
  });

  describe("Create, retrieve, and delete groupEvent", () => {
    it("should get groupEvent by ID", async ({ expect, mongoGroupEvent }) => {
      const event = await mongoGroupEvent.getGroupEventByID(testEvent.ID);
      // @ts-expect-error TS18047
      expect(event.ID).to.equal(testEvent.ID);
      // @ts-expect-error TS18047
      expect(event.name).to.equal(testEvent.name);
    });

    it("should get groupEvent by querying all groupEvents", async ({ expect, mongoGroupEvent }) => {
      const events = await mongoGroupEvent.getAllGroupEvents();
      expect(events.length).to.equal(1);
      // @ts-expect-error TS2532
      expect(events[0].ID).to.equal(testEvent.ID);
      // @ts-expect-error TS2532
      expect(events[0].name).to.equal(testEvent.name);
    });

    it("should delete groupEvent", async ({ expect, mongoGroupEvent }) => {
      await mongoGroupEvent.deleteGroupEvent(testEvent.ID);
      const event = await mongoGroupEvent.getGroupEventByID(testEvent.ID);
      expect(event).to.be.null;
    });
  });

  describe("Update groupEvent", () => {
    it("should update groupEvent with a new name", async ({ expect, mongoGroupEvent }) => {
      await mongoGroupEvent.createGroupEvent(testEvent);
      const event = await mongoGroupEvent.getGroupEventByID(testEvent.ID);
      // @ts-expect-error TS18047
      expect(event.ID).to.equal(testEvent.ID);
      const newName = fake.company.buzzPhrase();
      await mongoGroupEvent.updateGroupEvent(testEvent.ID, { $set: { name: newName } });
      const event2 = await mongoGroupEvent.getGroupEventByID(testEvent.ID);
      // @ts-expect-error TS18047
      expect(event2.ID).to.equal(testEvent.ID);
      // @ts-expect-error TS18047
      expect(event2.name).to.equal(newName);
    });
  });
});
