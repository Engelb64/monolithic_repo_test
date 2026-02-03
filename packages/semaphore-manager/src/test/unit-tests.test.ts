import { describe, expect, it } from "vitest";

import { getCtx, loadConfig, Utils } from "@core/common";

import {
  ENV_TTL,
  MAX_DYNAMO_RECORD_LENGTH,
  MAX_DYNAMO_STREAM_EVENT_LENGTH,
  MAX_ENTITY_IDS_PER_LOCK_EVENT,
  MAX_LOCK_DURATION_IN_MILLIS,
  MINUTE_IN_MILLIS,
} from "../Constants";
import { EventProjector } from "../EventProjector";
import { EventStore } from "../EventStore";
import { SemaphoreManager } from "../SemaphoreManager";
import { Snapshotter } from "../Snapshotter";
import { EntityType, type SemaphoreEventData } from "../Types";

const ctx = getCtx(undefined, undefined, loadConfig(process.env.TSID_ENVIRONMENT));

describe("SemaphoreManager", function () {
  describe("findSemaphore()", function () {
    it("should return a Semaphore object for the specified entity when it is locked", async function () {
      const lockedEntityIDs = getRandomEntityIDs(500);
      const lockEvent = EventStore.createLockStatusChangeEvent(
        ctx.user,
        EntityType.Expense,
        lockedEntityIDs,
        true,
        ctx,
      );

      const unlockedEntityIDs: string[] = [];
      for (let i = 10; i < 20; i++) unlockedEntityIDs.push(lockedEntityIDs[i]!);
      const unlockEvent = EventStore.createLockStatusChangeEvent(
        ctx.user,
        EntityType.Expense,
        unlockedEntityIDs,
        false,
        ctx,
      );

      const semaphoreManager = new SemaphoreManager(EntityType.Expense, ctx);
      semaphoreManager.semaphores = EventProjector.projectEvents(undefined, [
        lockEvent,
        unlockEvent,
      ]);
      const semaphore = semaphoreManager.findSemaphore(lockedEntityIDs[77]!);
      expect(semaphore).to.exist;
    });

    it("should return null when the specified entity is not locked", async function () {
      const lockedEntityIDs = getRandomEntityIDs(500);
      const lockEvent = EventStore.createLockStatusChangeEvent(
        ctx.user,
        EntityType.Expense,
        lockedEntityIDs,
        true,
        ctx,
      );

      const unlockedEntityIDs: string[] = [];
      for (let i = 10; i < 20; i++) unlockedEntityIDs.push(lockedEntityIDs[i]!);
      const unlockEvent = EventStore.createLockStatusChangeEvent(
        ctx.user,
        EntityType.Expense,
        unlockedEntityIDs,
        false,
        ctx,
      );

      const semaphoreManager = new SemaphoreManager(EntityType.Expense, ctx);
      semaphoreManager.semaphores = EventProjector.projectEvents(undefined, [
        lockEvent,
        unlockEvent,
      ]);
      const semaphore = semaphoreManager.findSemaphore(unlockedEntityIDs[5]!);
      expect(semaphore).to.not.exist;
    });
  });

  describe("getLockState()", function () {
    it("should return an object with two empty arrays when no entity IDs are passed", async function () {
      const lockedEntityIDs = getRandomEntityIDs(500);
      const lockEvent = EventStore.createLockStatusChangeEvent(
        ctx.user,
        EntityType.Expense,
        lockedEntityIDs,
        true,
        ctx,
      );

      const unlockedEntityIDs: string[] = [];
      for (let i = 10; i < 20; i++) unlockedEntityIDs.push(lockedEntityIDs[i]!);
      const unlockEvent = EventStore.createLockStatusChangeEvent(
        ctx.user,
        EntityType.Expense,
        unlockedEntityIDs,
        false,
        ctx,
      );

      const semaphoreManager = new SemaphoreManager(EntityType.Expense, ctx);
      semaphoreManager.semaphores = EventProjector.projectEvents(undefined, [
        lockEvent,
        unlockEvent,
      ]);
      const results = semaphoreManager.getLockState([]);

      expect(results.locked).to.exist;
      expect(results.locked.length).to.equal(0);
      expect(results.unlocked).to.exist;
      expect(results.unlocked.length).to.equal(0);
    });

    it("should return an object with locked property populated when all requested entity IDs are locked", async function () {
      const lockedEntityIDs = getRandomEntityIDs(10);
      const lockEvent = EventStore.createLockStatusChangeEvent(
        ctx.user,
        EntityType.Expense,
        lockedEntityIDs,
        true,
        ctx,
      );

      //For this test, all requested entities are locked.
      const requestedEntityIds: string[] = [];
      requestedEntityIds.push(lockedEntityIDs[1]!, lockedEntityIDs[3]!, lockedEntityIDs[5]!);

      const semaphoreManager = new SemaphoreManager(EntityType.Expense, ctx);
      semaphoreManager.semaphores = EventProjector.projectEvents(undefined, [lockEvent]);
      const results = semaphoreManager.getLockState(requestedEntityIds);

      expect(results.locked).to.exist;
      expect(results.locked.length).to.equal(requestedEntityIds.length);
      for (const requestedEntityId of requestedEntityIds) {
        expect(results.locked.indexOf(requestedEntityId!)).to.be.greaterThan(-1);
      }

      expect(results.unlocked).to.exist;
      expect(results.unlocked.length).to.equal(0);
    });

    it("should return an object with unlocked property populated when all requested entity IDs are unlocked", async function () {
      const lockedEntityIDs = getRandomEntityIDs(10);
      const lockEvent = EventStore.createLockStatusChangeEvent(
        ctx.user,
        EntityType.Expense,
        lockedEntityIDs,
        true,
        ctx,
      );

      //For this test, all requested entities are unlocked.
      const requestedEntityIds: string[] = [];
      for (let i = 0; i < 10; i++) {
        requestedEntityIds.push(Utils.newID());
      }

      const semaphoreManager = new SemaphoreManager(EntityType.Expense, ctx);
      semaphoreManager.semaphores = EventProjector.projectEvents(undefined, [lockEvent]);
      const results = semaphoreManager.getLockState(requestedEntityIds);

      expect(results.locked).to.exist;
      expect(results.locked.length).to.equal(0);

      expect(results.unlocked.length).to.equal(requestedEntityIds.length);
      for (const requestedEntityId of requestedEntityIds) {
        expect(results.unlocked.indexOf(requestedEntityId!)).to.be.greaterThan(-1);
      }
    });

    it("should return an object with two populated arrays when entity IDs are passed", async function () {
      const lockedEntityIDs = getRandomEntityIDs(10);
      const lockEvent = EventStore.createLockStatusChangeEvent(
        ctx.user,
        EntityType.Expense,
        lockedEntityIDs,
        true,
        ctx,
      );

      //For this test, one of the requested entity IDs should be locked, and the rest unlocked.
      const requestedEntityIds: string[] = [];
      requestedEntityIds.push(lockedEntityIDs[3]!);
      requestedEntityIds.push(Utils.newID());
      requestedEntityIds.push(Utils.newID());
      requestedEntityIds.push(Utils.newID());

      const semaphoreManager = new SemaphoreManager(EntityType.Expense, ctx);
      semaphoreManager.semaphores = EventProjector.projectEvents(undefined, [lockEvent]);
      const results = semaphoreManager.getLockState(requestedEntityIds);

      expect(results.locked).to.exist;
      expect(results.locked.length).to.equal(1);
      expect(results.locked.indexOf(requestedEntityIds[0]!)).to.be.greaterThan(-1);

      expect(results.unlocked).to.exist;
      expect(results.unlocked.length).to.equal(requestedEntityIds.length - 1);
      for (let i = 1; i < requestedEntityIds.length; i++) {
        expect(results.unlocked.indexOf(requestedEntityIds[i]!)).to.be.greaterThan(-1);
      }
    });
  });
});

describe("Projector", function () {
  describe("projectEvents()", function () {
    it("should return an empty projection when neither a snapshot nor events are provided", async function () {
      const projection = EventProjector.projectEvents(undefined, []);

      expect(projection).to.exist;
      expect(projection.length).to.equal(0);
    });

    it("should return a projection when only a snapshot is provided", async function () {
      const projection = EventProjector.projectEvents(
        {
          lockedEntities: [],
          dateTimestamp: new Date().toISOString(),
        },
        [],
      );

      expect(projection).to.exist;
      expect(projection.length).to.equal(0);
    });

    it("should return a projection when only an array of events are provided", async function () {
      const entityIds = getRandomEntityIDs(10);

      const event = EventStore.createLockStatusChangeEvent(
        ctx.user,
        EntityType.Expense,
        entityIds,
        true,
        ctx,
      );
      const projection = EventProjector.projectEvents(undefined, [event]);

      expect(projection).to.exist;
      expect(projection.length).to.equal(entityIds.length);
    });

    it("should return a projection when a snapshot and an array of events are provided", async function () {
      const entityIds = getRandomEntityIDs(10);

      const snapshot = await Snapshotter.get(ctx.user.orgID, ctx);
      const event = EventStore.createLockStatusChangeEvent(
        ctx.user,
        EntityType.Expense,
        entityIds,
        true,
        ctx,
      );
      const projection = EventProjector.projectEvents(snapshot, [event]);

      //Make sure we returned a projection consisting of an array on semaphores, and not a full snapshot object.
      expect(projection).to.exist;
      expect(projection["lockedEntities"]).to.not.exist;
      expect(projection["dateTimestamp"]).to.not.exist;
      expect(projection.length).to.equal(entityIds.length);
    });

    it("should not return semaphores for unlocked entities", async function () {
      const lockedEntityIds = getRandomEntityIDs(500);
      const lockEvent = EventStore.createLockStatusChangeEvent(
        ctx.user,
        EntityType.Expense,
        lockedEntityIds,
        true,
        ctx,
      );

      const unlockedEntityIds: string[] = [];
      for (let i = 10; i < 20; i++) unlockedEntityIds.push(lockedEntityIds[i]!);
      const unlockEvent = EventStore.createLockStatusChangeEvent(
        ctx.user,
        EntityType.Expense,
        unlockedEntityIds,
        false,
        ctx,
      );

      const semaphores = EventProjector.projectEvents(undefined, [lockEvent, unlockEvent]);

      unlockedEntityIds.forEach((entityId) => {
        const semaphore = semaphores.find((semaphore) => {
          return semaphore.entityId === entityId;
        });

        //Not using expect(semaphore).to.not.exist, because it doesn't support custom error messages.
        expect(semaphore).to.equal(
          undefined,
          `Entity ${entityId} should not be returned in the array of semaphores because it's unlocked.`,
        );
      });

      expect(semaphores.length).to.equal(lockedEntityIds.length - unlockedEntityIds.length);
    });
  });
});

describe("Snapshotter", function () {
  describe("get()", function () {
    it("should return an empty snapshot", async function () {
      const snapshot = await Snapshotter.get(ctx.user.orgID, ctx);
      expect(snapshot).to.exist;
      expect(snapshot.lockedEntities).to.exist;
      expect(snapshot.lockedEntities.length).to.equal(0);
      expect(snapshot.dateTimestamp).to.exist;
    });
  });
});

describe("EventStore", function () {
  describe("createLockStatusChangeEvent()", function () {
    it("should throw an error when no entity IDs are passed", async function () {
      expect(
        EventStore.createLockStatusChangeEvent.bind(
          EventStore,
          ctx.user,
          EntityType.Expense,
          [],
          true,
        ),
      ).to.throw("entityIds must contain at least one entity ID.");
    });

    it("should throw an error when more than 500 entity IDs are passed", async function () {
      expect(
        EventStore.createLockStatusChangeEvent.bind(
          EventStore,
          ctx.user,
          EntityType.Expense,
          getRandomEntityIDs(MAX_ENTITY_IDS_PER_LOCK_EVENT + 1),
          true,
        ),
      ).to.throw(
        `Length of entitiyIds must be less than or equal to ${MAX_ENTITY_IDS_PER_LOCK_EVENT}.`,
      );
    });

    it("should return an event when called with valid parameters", async function () {
      const entityType = "foo";
      const lockedEntityIDs = getRandomEntityIDs(10);

      const lockEvent = EventStore.createLockStatusChangeEvent(
        ctx.user,
        entityType,
        lockedEntityIDs,
        true,
        ctx,
      );
      const eventData = lockEvent.data as SemaphoreEventData;

      expect(lockEvent.entityType).to.equal("semaphore");
      expect(lockEvent.eventType).to.equal("update");
      expect(lockEvent.timeStamp).to.exist;
      expect(lockEvent.data).to.exist;
      expect(eventData.userId).to.equal(ctx.user.ID);
      expect(eventData.entityType).to.equal(entityType);
      expect(eventData.entityIds.length).to.equal(lockedEntityIDs.length);
    });

    it("should return an event less than 400KB (max Dynamo DB record length) for 500 entity IDs", async function () {
      const entityIDs = getRandomEntityIDs(MAX_ENTITY_IDS_PER_LOCK_EVENT);
      const event = EventStore.createLockStatusChangeEvent(
        ctx.user,
        EntityType.Expense,
        entityIDs,
        true,
        ctx,
      );
      const length = getLengthInBytes(event);

      expect(length).to.be.lessThan(
        MAX_DYNAMO_RECORD_LENGTH,
        `Event is too long for Dynamo record.`,
      );
    });

    it("should return an event less than 256KB (max Dynamo DB stream event length) for 500 entity IDs", async function () {
      const entityIDs = getRandomEntityIDs(MAX_ENTITY_IDS_PER_LOCK_EVENT);
      const event = EventStore.createLockStatusChangeEvent(
        ctx.user,
        EntityType.Expense,
        entityIDs,
        true,
        ctx,
      );
      const length = getLengthInBytes(event);

      expect(length).to.be.lessThan(
        MAX_DYNAMO_STREAM_EVENT_LENGTH,
        `Event is too long for Dynamo stream.`,
      );
    });
  });

  describe("getTTLMillis()", function () {
    it("should return the default TTL in milliseconds when TTL is not overidden", async function () {
      const expected = MAX_LOCK_DURATION_IN_MILLIS;
      const actual = EventStore.getTTLMillis();
      expect(actual).to.equal(expected);
    });

    it("should return the TTL in milliseconds when a value is only specified via param", async function () {
      const ttlMinutes = 7;
      const expected = ttlMinutes * MINUTE_IN_MILLIS;

      const actual = EventStore.getTTLMillis(ttlMinutes);
      expect(actual).to.equal(expected);
    });

    it("should return the TTL in milliseconds when a value is only specified via environment variable", async function () {
      const ttlMinutes = 5;
      const expected = ttlMinutes * MINUTE_IN_MILLIS;

      process.env[ENV_TTL] = ttlMinutes.toString();
      const actual = EventStore.getTTLMillis();

      expect(actual).to.equal(expected);
    });

    it("should favor the TTL value from the environment variable over the param", async function () {
      const ttlSpecifiedInCode = 5;
      const ttlSpecifiedInEnvVar = 1;
      const expected = ttlSpecifiedInEnvVar * MINUTE_IN_MILLIS;

      process.env[ENV_TTL] = ttlSpecifiedInEnvVar.toString();
      const actual = EventStore.getTTLMillis(ttlSpecifiedInCode);

      expect(actual).to.equal(expected);
    });

    it("should throw an error when an invalid value is specified", async function () {
      const invalidValues = ["Foo", "0", "150", 0, 150, "null", "undefined"];

      invalidValues.forEach((val) => {
        process.env[ENV_TTL] = val.toString();
        const expected = "TTL must be a number between 1 and 120.";

        expect(EventStore.getTTLMillis.bind(EventStore), `Test Value: ${val}`).to.throw(expected);
      });
    });
  });
});

function getRandomEntityIDs(count: number): string[] {
  const entityIDs: string[] = [];
  for (let i = 0; i < count; i++) {
    entityIDs.push(Utils.newID());
  }
  return entityIDs;
}

function getLengthInBytes(o: object): number {
  const stringifiedObject = JSON.stringify(o, null, 4);
  return Buffer.from(stringifiedObject).length;
}
