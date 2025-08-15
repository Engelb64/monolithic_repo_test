import { cloneDeep } from "lodash";
import { afterAll, describe } from "vitest";

import { fake } from "@core/fake-data";
import { type BaseAPITestContext } from "@core/test-utils";

import { Mongo } from "../mongo";
import { NotificationType } from "../types";
import { beforeEach, it, setup, teardown } from "./setup-unit-tests";

const testNotifications = {
  ID: fake.cid.ID(),
  data: [
    {
      type: NotificationType.LOW_CARD_BALANCE,
      recipients: ["user1", "user2"],
      meta: {
        threshold: 0.2,
      },
      isEnabled: false,
    },
  ],
};

describe("Mongo Notifications", () => {
  beforeEach(async (context: BaseAPITestContext) => {
    const runAfter = await setup(context, { withMongo: true });

    context.ctx.user.orgID = testNotifications.ID;

    return runAfter;
  });

  afterAll(teardown);

  describe("Create an org notification", () => {
    it("should create a new notification", async ({ ctx, expect }) => {
      await Mongo.createOrgNotifications(ctx, testNotifications);
      const orgNotifications = await Mongo.getOrgNotificationByOrgID(ctx);
      expect(orgNotifications).to.have.lengthOf(1);
      expect(orgNotifications).to.deep.equal(testNotifications.data);
    });
  });

  describe("Update an org notification", () => {
    it("should get organization by ID", async ({ ctx, expect }) => {
      await Mongo.createOrgNotifications(ctx, testNotifications);
      const updatedData = cloneDeep(testNotifications);
      // @ts-expect-error this needs to be looked at
      updatedData.data[0].recipients = ["New recipient"];
      // @ts-expect-error this needs to be looked at
      updatedData.data[0].meta.threshold = 0.9;
      await Mongo.updateOrgNotifications(ctx, updatedData.data);

      const orgNotifications = await Mongo.getOrgNotificationByOrgID(ctx);
      expect(orgNotifications[0]?.recipients).to.have.lengthOf(1);
      expect(orgNotifications).to.deep.equal(updatedData.data);
    });
  });
});
