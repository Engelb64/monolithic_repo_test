import { afterAll, describe } from "vitest";

import type { IGroupEvent } from "@core/center-sdk";
import { ApiResponse } from "@core/common";
import { fake } from "@core/fake-data";
import { Expect, Mocks, type ILambdaErrorBody } from "@core/test-utils";

import { groupEventCollection } from "../schema";
import { beforeEach, it, setup, teardown } from "./setup-unit-tests";

export const { UnitTestRequest } = Mocks;

describe("GroupEvents", function () {
  afterAll(teardown);

  describe("GroupEvent API tests", function () {
    beforeEach(async (context) => {
      return await setup(context, { withMongo: [groupEventCollection] });
    });

    it("should handle data validation when creating a groupEvent", async ({ expect, callAPI }) => {
      const event = fake.travel.groupEvent();

      const request: any = {
        httpMethod: "POST",
        url: "/v3.0/groupEvents",
        queryParams: {},
        body: event,
      };
      let response = await callAPI<ILambdaErrorBody>(request);
      expect(response.statusCode, "new groupEvents should not allow an ID").to.equal(400);
      expect(response.body?.errorMessage).to.equal(
        ApiResponse.invalidRequest("New groupEvents cannot have an ID.").body,
      );
      // @ts-expect-error TS2790
      delete event.ID;

      response = await callAPI<ILambdaErrorBody>(request);
      expect(response.statusCode, "new groupEvents should not allow a userID").to.equal(400);
      expect(response.body?.errorMessage).to.equal(
        ApiResponse.invalidRequest("New groupEvents cannot specify a creatorUserID.").body,
      );
      // @ts-expect-error TS2790
      delete event.creatorUserID;

      response = await callAPI<ILambdaErrorBody>(request);
      expect(response.statusCode, "new groupEvents should not allow a orgID").to.equal(400);
      expect(response.body?.errorMessage).to.equal(
        ApiResponse.invalidRequest("New groupEvents cannot specify an orgID.").body,
      );
      // @ts-expect-error TS2790
      delete event.orgID;

      const response2 = await callAPI(request);
      expect(response2.statusCode).to.equal(201);
    });

    it("should create a groupEvents", async ({ expect, ctx, callAPI }) => {
      const event = fake.travel.groupEvent();
      // @ts-expect-error TS2790
      delete event.ID;
      // @ts-expect-error TS2790
      delete event.orgID;
      // @ts-expect-error TS2790
      delete event.creatorUserID;

      const request: any = {
        httpMethod: "POST",
        url: "/v3.0/groupEvents",
        queryParams: {},
        body: event,
      };
      const response = await callAPI<IGroupEvent>(request);
      expect(response.statusCode).to.equal(201);
      expect(response.body?.ID).to.not.be.null;
      Expect.exists(response.body?.ID);
      expect(response.body?.creatorUserID).to.equal(ctx.user.ID);

      // Add the new properties to our test object so we can compare
      event.ID = response.body.ID;
      event.orgID = ctx.user.orgID; // ensure orgID was set properly
      event.creatorUserID = response.body.creatorUserID;
      event.updatedDateTime = response.body.updatedDateTime;
      event.createdDateTime = response.body.createdDateTime;
      expect(response.body).to.deep.equal(event);
    });

    it("should search groupEvents as an event creator", async ({ expect, ctx, callAPI }) => {
      let event = fake.travel.groupEvent();
      // @ts-expect-error TS2790
      delete event.ID;
      // @ts-expect-error TS2790
      delete event.orgID;
      // @ts-expect-error TS2790
      delete event.creatorUserID;

      let request: any = {
        httpMethod: "POST",
        url: "/v3.0/groupEvents",
        queryParams: {},
        body: event,
      };

      let response = await callAPI<IGroupEvent>(request);
      expect(response.statusCode).to.equal(201);
      event = response.body!;
      expect(event?.ID).to.not.be.null;
      expect(event?.creatorUserID).to.equal(ctx.user.ID);

      request = {
        httpMethod: "GET",
        url: "/v3.0/groupEvents",
        queryParams: {},
      };
      response = await callAPI<IGroupEvent>(request);
      expect(response.body).to.have.lengthOf(1);
      expect(response.body?.[0]).to.deep.equal(event);
    });

    it("should fail to search groupEvents as a non-FM user", async ({ expect, callAPI }) => {
      const request = {
        httpMethod: "GET",
        url: "/v3.0/groupEvents",
        queryParams: { creatoruserid: fake.cid.ID() },
      };
      const response = await callAPI<IGroupEvent>(request);
      expect(response.statusCode).to.equal(404);
    });

    it("should search groupEvents as a FM", async ({ expect, ctx, callAPI, testUsers }) => {
      let event = fake.travel.groupEvent();
      // @ts-expect-error TS2790
      delete event.ID;
      // @ts-expect-error TS2790
      delete event.orgID;
      // @ts-expect-error TS2790
      delete event.creatorUserID;

      let request: any = {
        httpMethod: "POST",
        url: "/v3.0/groupEvents",
        queryParams: {},
        body: event,
      };

      let response = await callAPI<IGroupEvent>(request);
      expect(response.statusCode).to.equal(201);
      event = response.body!;
      expect(event?.ID).to.not.be.null;
      Expect.exists(event?.ID);
      expect(event?.creatorUserID).to.equal(ctx.user.ID);

      const origUser = ctx.user;
      try {
        ctx.user = testUsers.financeManager;
        request = {
          httpMethod: "GET",
          url: "/v3.0/groupEvents",
          queryParams: { creatoruserid: origUser.ID },
        };
        response = await callAPI<IGroupEvent>(request);
        expect(response.body).to.have.lengthOf(1);
        expect(response.body?.[0]).to.deep.equal(event);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should search groupEvents as a user who has access to it", async ({
      expect,
      ctx,
      callAPI,
      testUsers,
    }) => {
      let event = fake.travel.groupEvent();
      // @ts-expect-error TS2790
      delete event.ID;
      // @ts-expect-error TS2790
      delete event.orgID;
      // @ts-expect-error TS2790
      delete event.creatorUserID;
      event.public = false;
      event.sharedWithUsers = [testUsers.spender.ID, "2", "3"];

      let request: any = {
        httpMethod: "POST",
        url: "/v3.0/groupEvents",
        queryParams: {},
        body: event,
      };

      let response = await callAPI<IGroupEvent>(request);
      expect(response.statusCode).to.equal(201);
      event = response.body!;
      expect(event?.ID).to.not.be.null;
      expect(event?.creatorUserID).to.equal(ctx.user.ID);

      const origUser = ctx.user;
      try {
        ctx.user = testUsers.spender;
        request = {
          httpMethod: "GET",
          url: "/v3.0/groupEvents",
          queryParams: {},
        };
        response = await callAPI<IGroupEvent>(request);
        expect(response.body).to.have.lengthOf(1);
        expect(response.body?.[0]).to.deep.equal(event);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should search public groupEvents", async ({ expect, ctx, callAPI, testUsers }) => {
      let event = fake.travel.groupEvent();
      // @ts-expect-error TS2790
      delete event.ID;
      // @ts-expect-error TS2790
      delete event.orgID;
      // @ts-expect-error TS2790
      delete event.creatorUserID;
      event.public = true;
      event.sharedWithUsers = [];

      let request: any = {
        httpMethod: "POST",
        url: "/v3.0/groupEvents",
        queryParams: {},
        body: event,
      };

      let response = await callAPI<IGroupEvent>(request);
      expect(response.statusCode).to.equal(201);
      event = response.body!;
      expect(event?.ID).to.not.be.null;
      expect(event?.creatorUserID).to.equal(ctx.user.ID);

      const origUser = ctx.user;
      try {
        ctx.user = testUsers.spender;
        request = {
          httpMethod: "GET",
          url: "/v3.0/groupEvents",
          queryParams: {},
        };
        response = await callAPI<IGroupEvent>(request);
        expect(response.body).to.have.lengthOf(1);
        expect(response.body?.[0]).to.deep.equal(event);
      } finally {
        ctx.user = origUser;
      }
    });

    it("shouldn't find public groupEvents when looking for private events", async ({
      expect,
      ctx,
      callAPI,
      testUsers,
    }) => {
      let event = fake.travel.groupEvent();
      // @ts-expect-error TS2790
      delete event.ID;
      // @ts-expect-error TS2790
      delete event.orgID;
      // @ts-expect-error TS2790
      delete event.creatorUserID;
      event.public = true;
      event.sharedWithUsers = [];

      let request: any = {
        httpMethod: "POST",
        url: "/v3.0/groupEvents",
        queryParams: {},
        body: event,
      };

      let response = await callAPI<IGroupEvent>(request);
      expect(response.statusCode).to.equal(201);
      event = response.body!;
      expect(event?.ID).to.not.be.null;
      expect(event?.creatorUserID).to.equal(ctx.user.ID);
      expect(event?.public).to.be.true;

      const origUser = ctx.user;
      try {
        ctx.user = testUsers.spender;
        request = {
          httpMethod: "GET",
          url: "/v3.0/groupEvents",
          queryParams: { public: false },
        };
        response = await callAPI<IGroupEvent>(request);
        expect(response.body).to.have.lengthOf(0);
      } finally {
        ctx.user = origUser;
      }
    });

    it("shouldn't find groupEvents as a user who doesn't have access to it", async ({
      expect,
      ctx,
      callAPI,
      testUsers,
    }) => {
      let event = fake.travel.groupEvent();
      // @ts-expect-error TS2790
      delete event.ID;
      // @ts-expect-error TS2790
      delete event.orgID;
      // @ts-expect-error TS2790
      delete event.creatorUserID;
      event.public = false;
      event.sharedWithUsers = ["43", "423"];

      let request: any = {
        httpMethod: "POST",
        url: "/v3.0/groupEvents",
        queryParams: {},
        body: event,
      };

      let response = await callAPI<IGroupEvent>(request);
      expect(response.statusCode).to.equal(201);
      event = response.body!;
      expect(event?.ID).to.not.be.null;
      expect(event?.creatorUserID).to.equal(ctx.user.ID);

      const origUser = ctx.user;
      try {
        ctx.user = testUsers.spender;
        request = {
          httpMethod: "GET",
          url: "/v3.0/groupEvents",
          queryParams: {},
        };
        response = await callAPI<IGroupEvent>(request);
        expect(response.body).to.have.lengthOf(0);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should get a groupEvent by ID as creator", async ({ expect, ctx, callAPI }) => {
      let event = fake.travel.groupEvent();
      // @ts-expect-error TS2790
      delete event.ID;
      // @ts-expect-error TS2790
      delete event.orgID;
      // @ts-expect-error TS2790
      delete event.creatorUserID;

      let request: any = {
        httpMethod: "POST",
        url: "/v3.0/groupEvents",
        queryParams: {},
        body: event,
      };

      let response = await callAPI<IGroupEvent>(request);
      expect(response.statusCode).to.equal(201);
      event = response.body!;
      expect(event?.ID).to.not.be.null;
      expect(event?.creatorUserID).to.equal(ctx.user.ID);

      request = {
        httpMethod: "GET",
        url: "/v3.0/groupEvents/{eventID}",
        pathParams: { eventID: event.ID },
        queryParams: {},
      };
      response = await callAPI<IGroupEvent>(request);
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.deep.equal(event);
    });

    it("should get a groupEvent by ID as FM", async ({ expect, ctx, callAPI, testUsers }) => {
      let event = fake.travel.groupEvent();
      // @ts-expect-error TS2790
      delete event.ID;
      // @ts-expect-error TS2790
      delete event.orgID;
      // @ts-expect-error TS2790
      delete event.creatorUserID;

      let request: any = {
        httpMethod: "POST",
        url: "/v3.0/groupEvents",
        queryParams: {},
        body: event,
      };

      let response = await callAPI<IGroupEvent>(request);
      expect(response.statusCode).to.equal(201);
      event = response.body!;
      expect(event?.ID).to.not.be.null;
      expect(event?.creatorUserID).to.equal(ctx.user.ID);

      const origUser = ctx.user;
      try {
        ctx.user = testUsers.financeManager;
        request = {
          httpMethod: "GET",
          url: "/v3.0/groupEvents/{eventID}",
          pathParams: { eventID: event.ID },
          queryParams: {},
        };
        response = await callAPI<IGroupEvent>(request);
        expect(response.statusCode).to.equal(200);
        expect(response.body).to.deep.equal(event);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should get a groupEvent by ID as a user who has access", async ({
      expect,
      ctx,
      callAPI,
      testUsers,
    }) => {
      let event = fake.travel.groupEvent();
      // @ts-expect-error TS2790
      delete event.ID;
      // @ts-expect-error TS2790
      delete event.orgID;
      // @ts-expect-error TS2790
      delete event.creatorUserID;
      event.public = false;
      event.sharedWithUsers = [testUsers.spender.ID, "2", "3"];

      let request: any = {
        httpMethod: "POST",
        url: "/v3.0/groupEvents",
        queryParams: {},
        body: event,
      };

      let response = await callAPI<IGroupEvent>(request);
      expect(response.statusCode).to.equal(201);
      event = response.body!;
      expect(event?.ID).to.not.be.null;
      expect(event?.creatorUserID).to.equal(ctx.user.ID);

      const origUser = ctx.user;
      try {
        ctx.user = testUsers.spender;
        request = {
          httpMethod: "GET",
          url: "/v3.0/groupEvents/{eventID}",
          pathParams: { eventID: event.ID },
          queryParams: {},
        };
        response = await callAPI<IGroupEvent>(request);
        expect(response.statusCode).to.equal(200);
        expect(response.body).to.deep.equal(event);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should fail to get a groupEvent by ID as a user without access", async ({
      expect,
      ctx,
      callAPI,
      testUsers,
    }) => {
      let event = fake.travel.groupEvent();
      // @ts-expect-error TS2790
      delete event.ID;
      // @ts-expect-error TS2790
      delete event.orgID;
      // @ts-expect-error TS2790
      delete event.creatorUserID;
      event.public = false;
      event.sharedWithUsers = ["43", "423"];

      let request: any = {
        httpMethod: "POST",
        url: "/v3.0/groupEvents",
        queryParams: {},
        body: event,
      };

      let response = await callAPI<IGroupEvent>(request);
      expect(response.statusCode).to.equal(201);
      event = response.body!;
      expect(event?.ID).to.not.be.null;
      expect(event?.creatorUserID).to.equal(ctx.user.ID);

      const origUser = ctx.user;
      try {
        ctx.user = testUsers.spender;
        request = {
          httpMethod: "GET",
          url: "/v3.0/groupEvents/{eventID}",
          pathParams: { eventID: event.ID },
          queryParams: {},
        };
        response = await callAPI<IGroupEvent>(request);
        expect(response.statusCode).to.equal(404);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should update a groupEvent as creator", async ({ expect, ctx, callAPI }) => {
      let event = fake.travel.groupEvent();
      // @ts-expect-error TS2790
      delete event.ID;
      // @ts-expect-error TS2790
      delete event.orgID;
      // @ts-expect-error TS2790
      delete event.creatorUserID;

      let request: any = {
        httpMethod: "POST",
        url: "/v3.0/groupEvents",
        queryParams: {},
        body: event,
      };

      let response = await callAPI<IGroupEvent>(request);
      expect(response.statusCode).to.equal(201);
      event = response.body!;
      expect(event?.ID).to.not.be.null;
      expect(event?.creatorUserID).to.equal(ctx.user.ID);

      const newType = fake.helpers.arrayElement(["training", "conference", "sales"]);

      request = {
        httpMethod: "PATCH",
        url: "/v3.0/groupEvents/{eventID}",
        pathParams: { eventID: event.ID },
        queryParams: {},
        body: [{ op: "replace", path: "/type", value: newType }],
      };
      response = await callAPI<IGroupEvent>(request);
      expect(response.statusCode).to.equal(200);
      const updated = response.body;
      expect(updated?.ID).to.equal(event.ID);
      expect(updated?.createdDateTime).to.equal(event.createdDateTime);
      expect(updated?.updatedDateTime).to.not.equal(event.updatedDateTime);
      expect(updated?.type).to.equal(newType);
    });

    it("should update a groupEvent as FM", async ({ expect, ctx, callAPI, testUsers }) => {
      let event = fake.travel.groupEvent();
      // @ts-expect-error TS2790
      delete event.ID;
      // @ts-expect-error TS2790
      delete event.orgID;
      // @ts-expect-error TS2790
      delete event.creatorUserID;

      let request: any = {
        httpMethod: "POST",
        url: "/v3.0/groupEvents",
        queryParams: {},
        body: event,
      };

      let response = await callAPI<IGroupEvent>(request);
      expect(response.statusCode).to.equal(201);
      event = response.body!;
      expect(event?.ID).to.not.be.null;
      expect(event?.creatorUserID).to.equal(ctx.user.ID);

      const newType = fake.helpers.arrayElement(["training", "conference", "sales"]);

      const origUser = ctx.user;
      try {
        ctx.user = testUsers.financeManager;
        request = {
          httpMethod: "PATCH",
          url: "/v3.0/groupEvents/{eventID}",
          pathParams: { eventID: event.ID },
          queryParams: {},
          body: [{ op: "replace", path: "/type", value: newType }],
        };
        response = await callAPI<IGroupEvent>(request);
        expect(response.statusCode).to.equal(200);
        const updated = response.body;
        expect(updated?.ID).to.equal(event.ID);
        expect(updated?.createdDateTime).to.equal(event.createdDateTime);
        expect(updated?.updatedDateTime).to.not.equal(event.updatedDateTime);
        expect(updated?.type).to.equal(newType);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should fail to update protected properties as a user with access", async ({
      expect,
      ctx,
      callAPI,
      testUsers,
    }) => {
      let event = fake.travel.groupEvent();
      // @ts-expect-error TS2790
      delete event.ID;
      // @ts-expect-error TS2790
      delete event.orgID;
      // @ts-expect-error TS2790
      delete event.creatorUserID;
      event.public = false;
      event.sharedWithUsers = [testUsers.spender.ID, "2", "3"];

      let request: any = {
        httpMethod: "POST",
        url: "/v3.0/groupEvents",
        queryParams: {},
        body: event,
      };

      let response = await callAPI<IGroupEvent>(request);
      expect(response.statusCode).to.equal(201);
      event = response.body!;
      expect(event?.ID).to.not.be.null;
      expect(event?.creatorUserID).to.equal(ctx.user.ID);

      const newType = "newType";
      fake.helpers.arrayElement(["Customer Visit", "Internal Meeting"]);
      const origUser = ctx.user;
      try {
        ctx.user = testUsers.spender;
        request = {
          httpMethod: "PATCH",
          url: "/v3.0/groupEvents/{eventID}",
          pathParams: { eventID: event.ID },
          queryParams: {},
          body: [{ op: "replace", path: "/type", value: newType }],
        };
        response = await callAPI<IGroupEvent>(request);
        expect(response.statusCode).to.equal(403);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should update shared users as a user with access", async ({
      expect,
      ctx,
      callAPI,
      testUsers,
    }) => {
      let event = fake.travel.groupEvent();
      // @ts-expect-error TS2790
      delete event.ID;
      // @ts-expect-error TS2790
      delete event.orgID;
      // @ts-expect-error TS2790
      delete event.creatorUserID;
      event.public = false;
      event.sharedWithUsers = [testUsers.spender.ID];

      let request: any = {
        httpMethod: "POST",
        url: "/v3.0/groupEvents",
        queryParams: {},
        body: event,
      };

      let response = await callAPI<IGroupEvent>(request);
      expect(response.statusCode).to.equal(201);
      event = response.body!;
      expect(event?.ID).to.not.be.null;
      expect(event?.creatorUserID).to.equal(ctx.user.ID);

      const newUserID = fake.cid.ID();
      const sharedUsersUpdated = [testUsers.spender.ID, newUserID];

      const origUser = ctx.user;
      try {
        ctx.user = testUsers.spender;
        request = {
          httpMethod: "PATCH",
          url: "/v3.0/groupEvents/{eventID}",
          pathParams: { eventID: event.ID },
          queryParams: {},
          body: { op: "replace", path: "/sharedWithUsers", value: sharedUsersUpdated },
        };
        response = await callAPI<IGroupEvent>(request);
        expect(response.statusCode).to.equal(200);
        const updated = response.body;
        expect(updated?.ID).to.equal(event.ID);
        expect(updated?.createdDateTime).to.equal(event.createdDateTime);
        expect(updated?.updatedDateTime).to.not.equal(event.updatedDateTime);
        expect(updated?.sharedWithUsers).to.eql(sharedUsersUpdated);
        //	expect(updated.public).to.be.false;
      } finally {
        ctx.user = origUser;
      }
    });

    it("shouldn't update shared users for public event", async ({
      expect,
      ctx,
      callAPI,
      testUsers,
    }) => {
      let event = fake.travel.groupEvent();
      // @ts-expect-error TS2790
      delete event.ID;
      // @ts-expect-error TS2790
      delete event.orgID;
      // @ts-expect-error TS2790
      delete event.creatorUserID;
      event.public = true;

      let request: any = {
        httpMethod: "POST",
        url: "/v3.0/groupEvents",
        queryParams: {},
        body: event,
      };

      let response = await callAPI<IGroupEvent>(request);
      expect(response.statusCode).to.equal(201);
      event = response.body!;
      expect(event?.ID).to.not.be.null;
      expect(event?.creatorUserID).to.equal(ctx.user.ID);
      expect(event?.public).to.be.true;

      const newUserID = fake.cid.ID();
      const sharedUsersUpdated = [testUsers.spender.ID, newUserID];

      const origUser = ctx.user;
      try {
        ctx.user = testUsers.spender;
        request = {
          httpMethod: "PATCH",
          url: "/v3.0/groupEvents/{eventID}",
          pathParams: { eventID: event.ID },
          queryParams: {},
          body: { op: "replace", path: "/sharedWithUsers", value: sharedUsersUpdated },
        };
        response = await callAPI<IGroupEvent>(request);
        expect(response.statusCode).to.equal(403);
      } finally {
        ctx.user = origUser;
      }
    });

    it("shouldn't update shared users as a user without access", async ({
      expect,
      ctx,
      callAPI,
      testUsers,
    }) => {
      let event = fake.travel.groupEvent();
      // @ts-expect-error TS2790
      delete event.ID;
      // @ts-expect-error TS2790
      delete event.orgID;
      // @ts-expect-error TS2790
      delete event.creatorUserID;
      event.public = false;
      event.sharedWithUsers = ["3"];

      let request: any = {
        httpMethod: "POST",
        url: "/v3.0/groupEvents",
        queryParams: {},
        body: event,
      };

      let response = await callAPI<IGroupEvent>(request);
      expect(response.statusCode).to.equal(201);
      event = response.body!;
      expect(event?.ID).to.not.be.null;
      expect(event?.creatorUserID).to.equal(ctx.user.ID);

      const newUserID = fake.cid.ID();
      const sharedUsersUpdated = [newUserID];

      const origUser = ctx.user;
      try {
        ctx.user = testUsers.spender;
        request = {
          httpMethod: "PATCH",
          url: "/v3.0/groupEvents/{eventID}",
          pathParams: { eventID: event.ID },
          queryParams: {},
          body: [{ op: "replace", path: "/sharedWithUsers", value: sharedUsersUpdated }],
        };
        response = await callAPI<IGroupEvent>(request);
        expect(response.statusCode).to.equal(404);
      } finally {
        ctx.user = origUser;
      }
    });
  });
});
