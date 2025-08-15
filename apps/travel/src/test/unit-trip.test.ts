import * as _ from "lodash";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { ITrip } from "@core/center-sdk";
import { ApiResponse, ITravelArrangerUserTypes, RoleCode, Time } from "@core/common";
import { fake } from "@core/fake-data";

import { MongoTrip } from "../MongoTrip";
import { callAPI, ctx, financeManager, setup, spender, teardown } from "./setup-legacy-tests";
import { Users as ExternalUsers, Users } from "./utils";

/** @deprecated Fix any tests that still use this */
const travelManager = Users.create({
  lastName: "Manager",
  firstName: "Travel",
  roles: [RoleCode.TM],
  cards: [{ ID: "id-travelmanager-card" }],
  orgID: ctx.user.orgID,
});

/** @deprecated Fix any tests that still use this */
const expenseApprover = Users.create({
  firstName: "Expense",
  lastName: "Approver",
  roles: [RoleCode.EA],
  cards: [{ ID: "id-expenseapprover-card" }],
  orgID: ctx.user.orgID,
});

/** @deprecated Fix any tests that still use this */
const travelArranger = Users.create(
  {
    firstName: "Arranger",
    lastName: "Travel",
    roles: [RoleCode.travelArranger],
    cards: [{ ID: "id-travelarranger-card" }],
    orgID: ctx.user.orgID,
  },
  [spender.ID],
);

const createTrip = async (propsOverride = {}) => {
  let trip = _.omit(fake.travel.trip(), ["ID", "orgID", "userID", "isAutoCreated"]);

  // TODO: fix in faker, but for now...
  // enforce startDate before endDate
  if (trip.startDateTime > trip.endDateTime) {
    const temp = trip.startDateTime;
    trip.startDateTime = trip.endDateTime;
    trip.endDateTime = temp;
  }

  trip = {
    ...trip,
    ...propsOverride,
  };

  const request: any = {
    httpMethod: "POST",
    url: "/v3.0/trips",
    queryParams: {},
    body: trip,
  };

  return await callAPI<ITrip>(request);
};

describe.sequential("Trips", function () {
  beforeAll(setup);
  afterAll(teardown);

  describe("Trip Object tests", function () {
    it("should do something", async function () {
      // Replace this test once we actually have a trip object
    });
  });

  describe("Trip API tests", function () {
    let firstTravelArranger;
    beforeEach(async function () {
      const mongo = new MongoTrip(ctx, ctx.user.orgID);
      await mongo.deleteAllTrips();
      firstTravelArranger = ExternalUsers.create({
        lastName: ctx.user.lastName,
        firstName: ctx.user.firstName,
        roles: ctx.user.roles,
        ID: ctx.user.ID,
        cards: ctx.user.cards,
      });
    });

    it("should create a trip", async function () {
      const trip = fake.travel.trip();
      trip.userID = ctx.user.ID;
      // @ts-expect-error TS2790
      delete trip.isAutoCreated;

      const request: any = {
        httpMethod: "POST",
        url: "/v3.0/trips",
        queryParams: {},
        body: trip,
      };
      let response = await callAPI<ITrip>(request);
      expect(response.statusCode, "new trips should not allow an ID").to.equal(400);
      // @ts-expect-error TS18046
      expect(response.body?.errorMessage).to.equal(
        ApiResponse.invalidRequest("New trips cannot have an ID.").body,
      );
      // @ts-expect-error TS2790
      delete trip.ID;

      response = await callAPI<ITrip>(request);
      expect(response.statusCode, "new trips should not allow a orgID").to.equal(400);
      // @ts-expect-error TS18046
      expect(response.body?.errorMessage).to.equal(
        ApiResponse.invalidRequest("New trips cannot specify an orgID.").body,
      );
      // @ts-expect-error TS2790
      delete trip.orgID;

      response = await callAPI<ITrip>(request);
      expect(response.statusCode).to.equal(200);
      expect(response.body?.ID).to.not.be.null;
      expect(response.body?.userID).to.equal(ctx.user.ID);

      // Add the new properties to our test object so we can compare
      trip.ID = response.body!.ID;
      trip.orgID = ctx.user.orgID; // ensure orgID was set properly
      trip.userID = response.body!.userID;
      trip.isAutoCreated = response.body!.isAutoCreated;
      trip.updatedDateTime = response.body!.updatedDateTime;
      trip.createdDateTime = response.body!.createdDateTime;
      trip.groupEventID = response.body!.groupEventID;
      expect(response.body).to.deep.equal(trip);
    });

    it("should create a trip for user as user delegate", async function () {
      const trip = fake.travel.trip();
      trip.userID = ctx.user.ID;
      // @ts-expect-error TS2790
      delete trip.ID;
      // @ts-expect-error TS2790
      delete trip.isAutoCreated;
      // @ts-expect-error TS2790
      delete trip.orgID;
      const origUser = ctx.user;
      try {
        ctx.user = spender;
        ctx.user.delegateOf = [
          {
            ID: origUser.ID,
            firstName: origUser.firstName,
            lastName: origUser.lastName,
          },
        ];
        const request: any = {
          httpMethod: "POST",
          url: "/v3.0/trips",
          queryParams: {},
          body: trip,
        };
        const response = await callAPI<ITrip>(request);
        expect(response.statusCode).to.equal(200);
        expect(response.body?.ID).to.not.be.null;
        expect(response.body?.userID).to.deep.equal(origUser.ID);

        // Add the new properties to our test object so we can compare
        trip.ID = response.body!.ID;
        trip.orgID = ctx.user.orgID; // ensure orgID was set properly
        trip.isAutoCreated = response.body!.isAutoCreated;
        trip.updatedDateTime = response.body!.updatedDateTime;
        trip.createdDateTime = response.body!.createdDateTime;
        trip.groupEventID = response.body!.groupEventID;
        expect(response.body).to.deep.equal(trip);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should create a trip for user as user travel arranger", async function () {
      const trip = fake.travel.trip();
      trip.userID = ctx.user.ID;
      // @ts-expect-error TS2790
      delete trip.ID;
      // @ts-expect-error TS2790
      delete trip.isAutoCreated;
      // @ts-expect-error TS2790
      delete trip.orgID;
      const origUser = ctx.user;
      try {
        ctx.user = travelArranger;
        ctx.user.travelArrangerOf = [
          {
            ID: origUser.ID,
            firstName: origUser.firstName,
            lastName: origUser.lastName,
          },
        ];
        ctx.user.travelArrangerOfInfo = {
          userType: ITravelArrangerUserTypes.SelectedUsers,
          users: [
            {
              ID: firstTravelArranger.ID,
              firstName: firstTravelArranger.firstName,
              lastName: firstTravelArranger.lastName,
            },
          ],
        };
        const request: any = {
          httpMethod: "POST",
          url: "/v3.0/trips",
          queryParams: {},
          body: trip,
        };
        const response = await callAPI<ITrip>(request);
        expect(response.statusCode).to.equal(200);
        expect(response.body?.ID).to.not.be.null;
        expect(response.body?.userID).to.deep.equal(origUser.ID);

        // Add the new properties to our test object so we can compare
        trip.ID = response.body!.ID;
        trip.orgID = ctx.user.orgID; // ensure orgID was set properly
        trip.isAutoCreated = response.body!.isAutoCreated;
        trip.updatedDateTime = response.body!.updatedDateTime;
        trip.createdDateTime = response.body!.createdDateTime;
        trip.groupEventID = response.body!.groupEventID;
        expect(response.body).to.deep.equal(trip);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should create a trip for user as a travel manager", async function () {
      const trip = fake.travel.trip();
      trip.userID = ctx.user.ID;
      // @ts-expect-error TS2790
      delete trip.ID;
      // @ts-expect-error TS2790
      delete trip.isAutoCreated;
      // @ts-expect-error TS2790
      delete trip.orgID;
      const origUser = ctx.user;
      try {
        ctx.user = travelManager;
        const request: any = {
          httpMethod: "POST",
          url: "/v3.0/trips",
          queryParams: {},
          body: trip,
        };
        const response = await callAPI<ITrip>(request);
        expect(response.statusCode).to.equal(200);
        expect(response.body?.ID).to.not.be.null;
        expect(response.body?.userID).to.deep.equal(origUser.ID);

        // Add the new properties to our test object so we can compare
        trip.ID = response.body!.ID;
        trip.orgID = ctx.user.orgID; // ensure orgID was set properly
        trip.isAutoCreated = response.body!.isAutoCreated;
        trip.updatedDateTime = response.body!.updatedDateTime;
        trip.createdDateTime = response.body!.createdDateTime;
        trip.groupEventID = response.body!.groupEventID;
        expect(response.body).to.deep.equal(trip);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should not allow a non delegate/arranger/TM to create a trip for user", async function () {
      const trip = fake.travel.trip();
      trip.userID = ctx.user.ID;
      // @ts-expect-error TS2790
      delete trip.ID;
      // @ts-expect-error TS2790
      delete trip.isAutoCreated;
      // @ts-expect-error TS2790
      delete trip.orgID;
      const origUser = ctx.user;
      try {
        ctx.user = spender;
        const request: any = {
          httpMethod: "POST",
          url: "/v3.0/trips",
          queryParams: {},
          body: trip,
        };
        const response = await callAPI(request);
        expect(response.statusCode).to.equal(400);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should handle data validation when creating a trip", async function () {
      const trip = fake.travel.trip();
      // @ts-expect-error TS2790
      delete trip.ID;
      // @ts-expect-error TS2790
      delete trip.orgID;
      // @ts-expect-error TS2790
      delete trip.isAutoCreated;

      const request: any = {
        httpMethod: "POST",
        url: "/v3.0/trips",
        queryParams: {},
        body: trip,
      };
      let response = await callAPI<ITrip>(request);
      expect(response.statusCode, "new trips should not allow an ID").to.equal(400);
      // @ts-expect-error TS2790
      delete trip.ID;

      response = await callAPI<ITrip>(request);
      expect(response.statusCode, "new trips should not allow a userID").to.equal(400);
      // @ts-expect-error TS2790
      delete trip.userID;

      response = await callAPI<ITrip>(request);
      expect(response.statusCode).to.equal(200);
      expect(response.body?.ID).to.not.be.null;
      expect(response.body?.userID).to.equal(ctx.user.ID);

      // Add the new properties to our test object so we can compare
      trip.ID = response.body!.ID;
      trip.orgID = ctx.user.orgID; // ensure orgID was set properly
      trip.userID = response.body!.userID;
      trip.isAutoCreated = response.body!.isAutoCreated;
      trip.updatedDateTime = response.body!.updatedDateTime;
      trip.createdDateTime = response.body!.createdDateTime;
      trip.groupEventID = response.body!.groupEventID;
      expect(response.body).to.deep.equal(trip);
    });
    it("should get a trip", async function () {
      let trip = fake.travel.trip();
      // @ts-expect-error TS2790
      delete trip.ID;
      // @ts-expect-error TS2790
      delete trip.orgID;
      // @ts-expect-error TS2790
      delete trip.userID;
      // @ts-expect-error TS2790
      delete trip.isAutoCreated;

      let request: any = {
        httpMethod: "POST",
        url: "/v3.0/trips",
        queryParams: {},
        body: trip,
      };

      let response = await callAPI<ITrip>(request);
      expect(response.statusCode).to.equal(200);
      trip = response.body!;
      expect(trip?.ID).to.not.be.null;
      expect(trip?.userID).to.equal(ctx.user.ID);

      request = {
        httpMethod: "GET",
        url: "/v3.0/trips/{tripID}",
        pathParams: { tripID: trip.ID },
        queryParams: {},
      };
      response = await callAPI(request);
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.deep.equal(trip);
    });

    it("should search trips as a trip owner", async function () {
      let response = await createTrip();
      expect(response.statusCode).to.equal(200);
      const created = response.body;
      expect(created?.ID).to.not.be.null;
      expect(created?.userID).to.equal(ctx.user.ID);

      const request = {
        httpMethod: "GET",
        url: "/v3.0/trips",
        queryParams: {},
      };
      response = await callAPI(request);
      expect(response.body).to.have.lengthOf(1);
      expect(response.body?.[0]).to.deep.equal(created);
    });

    it("should fail to search trips as a non-owner non-FM", async function () {
      const request = {
        httpMethod: "GET",
        url: "/v3.0/trips",
        queryParams: {
          userid: fake.cid.ID(),
        },
      };
      const response = await callAPI(request);
      expect(response.statusCode).to.equal(404);
    });

    it("should search trips as a FM", async function () {
      let response = await createTrip();
      expect(response.statusCode).to.equal(200);
      const created = response.body;
      expect(created?.ID).to.not.be.null;
      expect(created?.userID).to.equal(ctx.user.ID);

      const origUser = ctx.user;
      try {
        ctx.user = financeManager;
        const request = {
          httpMethod: "GET",
          url: "/v3.0/trips",
          queryParams: {
            userid: origUser.ID,
          },
        };
        response = await callAPI(request);
        expect(response.body).to.have.lengthOf(1);
        expect(response.body?.[0]).to.deep.equal(created);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should 400 if try and mix search with other params", async function () {
      let response = await createTrip();
      expect(response.statusCode).to.equal(200);
      const created = response.body;
      expect(created?.ID).to.not.be.null;
      expect(created?.userID).to.equal(ctx.user.ID);

      const origUser = ctx.user;
      try {
        ctx.user = financeManager;
        const request = {
          httpMethod: "GET",
          url: "/v3.0/trips",
          queryParams: {
            search: true,
            // @ts-expect-error TS2531
            startdate: Time.parseDate(created.startDateTime).toISODate(),
          },
        };
        response = await callAPI(request);
        expect(response.statusCode).to.equal(400);
        // @ts-expect-error TS2339
        expect(response.body?.errorMessage).to.equal(
          ApiResponse.invalidRequest('Trip search only takes in the "userid" and "name" params.')
            .body,
        );
      } finally {
        ctx.user = origUser;
      }
    });

    it("should 400 if try wrong date format: startdate", async function () {
      let response = await createTrip();
      expect(response.statusCode).to.equal(200);
      const created = response.body;
      expect(created?.ID).to.not.be.null;
      expect(created?.userID).to.equal(ctx.user.ID);

      const origUser = ctx.user;
      try {
        ctx.user = financeManager;
        const request = {
          httpMethod: "GET",
          url: "/v3.0/trips",
          queryParams: {
            startdate: created!.startDateTime, // datetime
          },
        };
        response = await callAPI(request);
        expect(response.statusCode).to.equal(400);
        // @ts-expect-error TS2339
        expect(response.body?.errorMessage).to.equal(
          ApiResponse.invalidRequest("startdate should be in format YYYY-MM-DD.").body,
        );
      } finally {
        ctx.user = origUser;
      }
    });

    it("should 400 if try wrong date format: enddate", async function () {
      let response = await createTrip();
      expect(response.statusCode).to.equal(200);
      const created = response.body;
      expect(created?.ID).to.not.be.null;
      expect(created?.userID).to.equal(ctx.user.ID);

      const origUser = ctx.user;
      try {
        ctx.user = financeManager;
        const request = {
          httpMethod: "GET",
          url: "/v3.0/trips",
          queryParams: {
            // @ts-expect-error TS2531
            startdate: Time.parseDate(created.startDateTime).toISODate(),
            enddate: created!.endDateTime, // datetime
          },
        };

        response = await callAPI(request);
        expect(response.statusCode).to.equal(400);
        // @ts-expect-error TS2339
        expect(response.body?.errorMessage).to.equal(
          ApiResponse.invalidRequest("enddate should be in format YYYY-MM-DD.").body,
        );
      } finally {
        ctx.user = origUser;
      }
    });

    it("should 400 if provide enddate before startdate", async function () {
      let response = await createTrip();
      expect(response.statusCode).to.equal(200);
      const created = response.body;
      expect(created?.ID).to.not.be.null;
      expect(created?.userID).to.equal(ctx.user.ID);

      const origUser = ctx.user;
      try {
        ctx.user = financeManager;
        const request = {
          httpMethod: "GET",
          url: "/v3.0/trips",
          queryParams: {
            // @ts-expect-error TS2531
            startdate: Time.parseDate(created.startDateTime).toISODate(),
            // @ts-expect-error TS2531
            enddate: Time.parseDate(created.startDateTime).minus({ days: 7 }).toISODate(),
          },
        };
        response = await callAPI(request);
        expect(response.statusCode).to.equal(400);
        // @ts-expect-error TS2339
        expect(response.body?.errorMessage).to.equal(
          ApiResponse.invalidRequest("startdate must be before enddate.").body,
        );
      } finally {
        ctx.user = origUser;
      }
    });

    it("should search trips as a EA", async function () {
      let response = await createTrip();
      expect(response.statusCode).to.equal(200);
      const created = response.body;
      expect(created?.ID).to.not.be.null;
      expect(created?.userID).to.equal(ctx.user.ID);

      const origUser = ctx.user;
      try {
        ctx.user = expenseApprover;
        const request = {
          httpMethod: "GET",
          url: "/v3.0/trips",
          queryParams: {
            userid: origUser.ID,
          },
        };
        response = await callAPI(request);
        expect(response.body).to.have.lengthOf(1);
        expect(response.body?.[0]).to.deep.equal(created);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should search trips as a TA", async function () {
      let response = await createTrip();
      expect(response.statusCode).to.equal(200);
      const created = response.body;
      expect(created?.ID).to.not.be.null;
      expect(created?.userID).to.equal(ctx.user.ID);

      const origUser = ctx.user;
      try {
        ctx.user = travelArranger;
        ctx.user.travelArrangerOf = [
          {
            ID: origUser.ID,
            firstName: origUser.firstName,
            lastName: origUser.lastName,
          },
        ];
        ctx.user.travelArrangerOfInfo = {
          userType: ITravelArrangerUserTypes.SelectedUsers,
          users: [
            {
              ID: origUser.ID,
              firstName: origUser.firstName,
              lastName: origUser.lastName,
            },
          ],
        };
        const request = {
          httpMethod: "GET",
          url: "/v3.0/trips",
          queryParams: {
            userid: origUser.ID,
          },
        };
        response = await callAPI(request);
        expect(response.body).to.have.lengthOf(1);
        expect(response.body?.[0]).to.deep.equal(created);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should search trips as a TM", async function () {
      let response = await createTrip();
      expect(response.statusCode).to.equal(200);
      const created = response.body;
      expect(created?.ID).to.not.be.null;
      expect(created?.userID).to.equal(ctx.user.ID);

      const origUser = ctx.user;
      try {
        ctx.user = travelManager;
        const request = {
          httpMethod: "GET",
          url: "/v3.0/trips",
          queryParams: {
            userid: origUser.ID,
          },
        };
        response = await callAPI(request);
        expect(response.body).to.have.lengthOf(1);
        expect(response.body?.[0]).to.deep.equal(created);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should search trips as a delegate", async function () {
      let response = await createTrip();
      expect(response.statusCode).to.equal(200);
      const created = response.body;
      expect(created?.ID).to.not.be.null;
      expect(created?.userID).to.equal(ctx.user.ID);

      const origUser = ctx.user;
      try {
        ctx.user = spender;
        ctx.user.delegateOf = [
          {
            ID: origUser.ID,
            firstName: origUser.firstName,
            lastName: origUser.lastName,
          },
        ];

        const request = {
          httpMethod: "GET",
          url: "/v3.0/trips",
          queryParams: {
            userid: origUser.ID,
          },
        };
        response = await callAPI(request);
        expect(response.body).to.have.lengthOf(1);
        expect(response.body?.[0]).to.deep.equal(created);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should update a trip as spender", async function () {
      let response = await createTrip();
      expect(response.statusCode).to.equal(200);
      const trip = response.body;
      expect(trip?.ID).to.not.be.null;
      expect(trip?.userID).to.equal(ctx.user.ID);

      const newEndDate = fake.date.future().toISOString();

      const request = {
        httpMethod: "PATCH",
        url: "/v3.0/trips/{tripID}",
        pathParams: { tripID: trip!.ID },
        queryParams: {},
        body: [{ op: "replace", path: "/endDateTime", value: newEndDate }],
      };
      response = await callAPI(request);
      expect(response.statusCode).to.equal(200);
      const updated = response.body;
      expect(updated?.ID).to.equal(trip!.ID);
      expect(updated?.createdDateTime).to.equal(trip!.createdDateTime);
      expect(updated?.updatedDateTime).to.not.equal(trip!.updatedDateTime);
      expect(updated?.endDateTime).to.equal(newEndDate);
    });

    it("should update a trip as travel arranger", async function () {
      let response = await createTrip();
      expect(response.statusCode).to.equal(200);
      const trip = response.body;
      expect(trip?.ID).to.not.be.null;
      expect(trip?.userID).to.equal(ctx.user.ID);

      const origUser = ctx.user;
      try {
        ctx.user = travelArranger;
        ctx.user.travelArrangerOf = [
          {
            ID: origUser.ID,
            firstName: origUser.firstName,
            lastName: origUser.lastName,
          },
        ];
        ctx.user.travelArrangerOfInfo = {
          userType: ITravelArrangerUserTypes.SelectedUsers,
          users: [
            {
              ID: origUser.ID,
              firstName: origUser.firstName,
              lastName: origUser.lastName,
            },
          ],
        };

        const newEndDate = fake.date.future().toISOString();

        const request = {
          httpMethod: "PATCH",
          url: "/v3.0/trips/{tripID}",
          pathParams: { tripID: trip!.ID },
          queryParams: {},
          body: [{ op: "replace", path: "/endDateTime", value: newEndDate }],
        };
        response = await callAPI(request);
        expect(response.statusCode).to.equal(200);
        const updated = response.body;
        expect(updated?.ID).to.equal(trip!.ID);
        expect(updated?.createdDateTime).to.equal(trip!.createdDateTime);
        expect(updated?.updatedDateTime).to.not.equal(trip!.updatedDateTime);
        expect(updated?.endDateTime).to.equal(newEndDate);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should update a trip as travel manager", async function () {
      let response = await createTrip();
      expect(response.statusCode).to.equal(200);
      const trip = response.body;
      expect(trip?.ID).to.not.be.null;
      expect(trip?.userID).to.equal(ctx.user.ID);
      const origUser = ctx.user;
      try {
        ctx.user = travelManager;

        const newEndDate = fake.date.future().toISOString();

        const request = {
          httpMethod: "PATCH",
          url: "/v3.0/trips/{tripID}",
          pathParams: { tripID: trip!.ID },
          queryParams: {},
          body: [{ op: "replace", path: "/endDateTime", value: newEndDate }],
        };
        response = await callAPI(request);
        expect(response.statusCode).to.equal(200);
        const updated = response.body;
        expect(updated?.ID).to.equal(trip!.ID);
        expect(updated?.createdDateTime).to.equal(trip!.createdDateTime);
        expect(updated?.updatedDateTime).to.not.equal(trip!.updatedDateTime);
        expect(updated?.endDateTime).to.equal(newEndDate);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should update a trip as a delegate", async function () {
      let response = await createTrip();
      expect(response.statusCode).to.equal(200);
      const trip = response.body;
      expect(trip?.ID).to.not.be.null;
      expect(trip?.userID).to.equal(ctx.user.ID);

      const origUser = ctx.user;
      try {
        ctx.user = spender;
        ctx.user.delegateOf = [
          {
            ID: origUser.ID,
            firstName: origUser.firstName,
            lastName: origUser.lastName,
          },
        ];

        const newEndDate = fake.date.future().toISOString();

        const request = {
          httpMethod: "PATCH",
          url: "/v3.0/trips/{tripID}",
          pathParams: { tripID: trip!.ID },
          queryParams: {},
          body: [{ op: "replace", path: "/endDateTime", value: newEndDate }],
        };
        response = await callAPI<ITrip>(request);
        expect(response.statusCode).to.equal(200);
        const updated = response.body!;
        expect(updated.ID).to.equal(trip!.ID);
        expect(updated.createdDateTime).to.equal(trip!.createdDateTime);
        expect(updated.updatedDateTime).to.not.equal(trip!.updatedDateTime);
        expect(updated.endDateTime).to.equal(newEndDate);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should get 404 on update spenders trip as FM", async function () {
      let response = await createTrip();
      expect(response.statusCode).to.equal(200);
      const trip = response.body;
      expect(trip?.ID).to.not.be.null;
      expect(trip?.userID).to.equal(ctx.user.ID);

      const newEndDate = fake.date.future().toISOString();

      ctx.user = financeManager;
      const request = {
        httpMethod: "PATCH",
        url: "/v3.0/trips/{tripID}",
        pathParams: { tripID: trip!.ID },
        queryParams: {},
        body: [{ op: "replace", path: "/endDateTime", value: newEndDate }],
      };
      response = await callAPI(request);
      expect(response.statusCode).to.equal(404);
    });

    it("should get 404 on update spenders trip as expense approver", async function () {
      let response = await createTrip();
      expect(response.statusCode).to.equal(200);
      const trip = response.body;
      expect(trip?.ID).to.not.be.null;
      expect(trip?.userID).to.equal(ctx.user.ID);

      const newEndDate = fake.date.future().toISOString();

      ctx.user = expenseApprover;
      const request = {
        httpMethod: "PATCH",
        url: "/v3.0/trips/{tripID}",
        pathParams: { tripID: trip!.ID },
        queryParams: {},
        body: [{ op: "replace", path: "/endDateTime", value: newEndDate }],
      };
      response = await callAPI(request);
      expect(response.statusCode).to.equal(404);
    });

    it("should add groupEvent to a trip", async function () {
      let response = await createTrip();
      expect(response.statusCode).to.equal(200);
      const trip = response.body;
      expect(trip?.ID).to.not.be.null;
      expect(trip?.userID).to.equal(ctx.user.ID);

      const groupEventID = fake.cid.ID();

      const request = {
        httpMethod: "PATCH",
        url: "/v3.0/trips/{tripID}",
        pathParams: { tripID: trip!.ID },
        queryParams: {},
        body: [{ op: "replace", path: "/groupEventID", value: groupEventID }],
      };
      response = await callAPI(request);
      expect(response.statusCode).to.equal(200);
      const updated = response.body;
      expect(updated?.ID).to.equal(trip!.ID);
      expect(updated?.createdDateTime).to.equal(trip!.createdDateTime);
      expect(updated?.updatedDateTime).to.not.equal(trip!.updatedDateTime);
      expect(updated?.groupEventID).to.equal(groupEventID);
    });

    it("should search trips in a groupEvent as a trip owner", async function () {
      const groupEventID = fake.cid.ID();
      let response = await createTrip({ groupEventID });
      expect(response.statusCode).to.equal(200);
      const trip = response.body;
      expect(trip?.ID).to.not.be.null;
      expect(trip?.userID).to.equal(ctx.user.ID);
      expect(trip?.groupEventID).to.equal(groupEventID);

      const request = {
        httpMethod: "GET",
        url: "/v3.0/trips",
        pathParams: {},
        queryParams: { groupeventid: groupEventID },
      };

      response = await callAPI(request);
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.have.lengthOf(1);
      expect(response.body?.[0]).to.deep.equal(trip);
    });

    it("should search trips in a groupEvent as a FM", async function () {
      const groupEventID = fake.cid.ID();
      let response = await createTrip({ groupEventID });
      expect(response.statusCode).to.equal(200);
      const trip = response.body;
      expect(trip?.ID).to.not.be.null;
      expect(trip?.userID).to.equal(ctx.user.ID);
      expect(trip?.groupEventID).to.equal(groupEventID);
      const origUser = ctx.user;

      try {
        ctx.user = financeManager;
        const request = {
          httpMethod: "GET",
          url: "/v3.0/trips",
          pathParams: {},
          queryParams: { userid: origUser.ID, groupeventid: groupEventID },
        };

        response = await callAPI(request);
        expect(response.body).to.have.lengthOf(1);
        expect(response.body?.[0]).to.deep.equal(trip);
      } finally {
        ctx.user = origUser;
      }
    });
    it("shouldn't find trips in a groupEvent as a non-owner non-FM ", async function () {
      const groupEventID = fake.cid.ID();
      let response = await createTrip({ groupEventID });
      expect(response.statusCode).to.equal(200);
      const trip = response.body;
      expect(trip?.ID).to.not.be.null;
      expect(trip?.userID).to.equal(ctx.user.ID);
      expect(trip?.groupEventID).to.equal(groupEventID);

      const origUser = ctx.user;

      try {
        ctx.user = spender;
        const request = {
          httpMethod: "GET",
          url: "/v3.0/trips",
          pathParams: {},
          queryParams: { groupeventid: groupEventID },
        };

        response = await callAPI(request);
        expect(response.body).to.have.lengthOf(0);
      } finally {
        ctx.user = origUser;
      }
    });

    it("should search trips as a trip owner - queryParams.withExpenses = true", async function () {
      let response = await createTrip();
      expect(response.statusCode).to.equal(200);
      const created = response.body;
      expect(created?.ID).to.not.be.null;
      expect(created?.userID).to.equal(ctx.user.ID);

      const request = {
        httpMethod: "GET",
        url: "/v3.0/trips",
        queryParams: {
          withExpenses: true,
        },
      };
      response = await callAPI(request);
      expect(response.body).to.have.lengthOf(1);
      expect(response.body?.[0]).to.deep.equal({
        ...created,
        status: "Upcoming",
        expenses: {
          ID: created!.ID,
          statuses: ["submitted"],
          expenseCount: 1,
          spent: 500,
          bookingTypes: ["airfare"],
        },
      });
    });
    it("should search trips as a trip owner - queryParams.withExpenses = false", async function () {
      let response = await createTrip();
      expect(response.statusCode).to.equal(200);
      const created = response.body;
      expect(created?.ID).to.not.be.null;
      expect(created?.userID).to.equal(ctx.user.ID);

      const request = {
        httpMethod: "GET",
        url: "/v3.0/trips",
        queryParams: {
          withExpenses: false,
        },
      };
      response = await callAPI(request);
      expect(response.body).to.have.lengthOf(1);
      expect(response.body?.[0]).to.deep.equal(created);
    });

    it("should get trip by ID with trip related expenses, withExpenses=true", async function name() {
      let response = await createTrip();
      expect(response.statusCode).to.equal(200);
      const created = response.body;
      expect(created?.ID).to.not.be.null;
      expect(created?.userID).to.equal(ctx.user.ID);

      const request = {
        httpMethod: "GET",
        url: "/v3.0/trips/{tripID}",
        pathParams: { tripID: created!.ID },
        queryParams: {
          withExpenses: true,
        },
      };

      response = await callAPI(request);
      expect(response.body).to.deep.equal({
        ...created,
        status: "Upcoming",
        expenses: {
          ID: created!.ID,
          statuses: ["submitted"],
          expenseCount: 1,
          spent: 500,
          bookingTypes: ["airfare"],
        },
      });
    });
    it("should get trip by ID without expenses info, withExpenses=false", async function name() {
      let response = await createTrip();
      expect(response.statusCode).to.equal(200);
      const created = response.body;
      expect(created?.ID).to.not.be.null;
      expect(created?.userID).to.equal(ctx.user.ID);

      const request = {
        httpMethod: "GET",
        url: "/v3.0/trips/{tripID}",
        pathParams: { tripID: created!.ID },
        queryParams: {
          withExpenses: false,
        },
      };

      response = await callAPI(request);
      expect(response.body).to.deep.equal(created);
    });
  });
});
