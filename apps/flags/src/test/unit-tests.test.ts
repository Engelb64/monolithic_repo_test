import _ from "lodash";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Time } from "@core/common";
import { Expect, Mocks } from "@core/test-utils";

import { API } from "../api";
import { apiBaseURI, entityType, eventTypes } from "../consts";
import flagsMasterData from "../FlagsMasterData.json";
import swagger from "../swagger.json";
import { type IFlag } from "../types/api/Flag";
import { flagMockData } from "./flagData";
import { getFlagMockEvents, getMockCtx } from "./utils";

const { DELETE, UPSERT } = eventTypes;
const mockFlagId = flagMockData[0].ID;

const ctx = getMockCtx();
const api = new API(ctx.params);
const mockOrgID = ctx.user.orgID;
const callAPI = (request) => Mocks.UnitTestRequest.callAPI(api, request, ctx);

const mergeFlags = (originalValue, newValue) => {
  return _.isObject(originalValue)
    ? _.merge(_.cloneDeep(originalValue), newValue)
    : newValue || originalValue;
};

describe(`DELETE ${apiBaseURI}/{${mockFlagId}}`, () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("Delete", () => {
    const data = { ID: mockFlagId, isDeleted: true };
    const deleteEvent = {
      data,
      entityType,
      eventType: DELETE,
      key: mockOrgID,
      timeStamp: Time.now(),
    };
    let getEventsStub;
    let createDeleteEventStub;
    let writeDeleteEventStub;
    beforeEach(() => {
      const flagMockEvents = getFlagMockEvents(flagMockData, ctx);
      getEventsStub = vi
        .spyOn(ctx.params?.eventStoreClient, "getEvents")
        .mockReturnValue(flagMockEvents[`EventStore_${ctx.env}`]);
      createDeleteEventStub = vi
        .spyOn(ctx.params?.eventStoreClient, "createEvent")
        .mockResolvedValue(deleteEvent);
      writeDeleteEventStub = vi
        .spyOn(ctx.params?.eventStoreClient, "writeEvent")
        .mockResolvedValue({});
    });
    it("should delete flag", async () => {
      const request = {
        httpMethod: "DELETE",
        url: `${apiBaseURI}/{flagID}`,
        pathParams: { flagID: mockFlagId },
      };
      const response = await callAPI(request);
      expect(response).to.exist;
      expect(response.statusCode).to.equal(204);

      expect(getEventsStub).toHaveBeenCalledOnce();
      expect(getEventsStub).toHaveBeenNthCalledWith(1, mockOrgID);

      expect(createDeleteEventStub).toHaveBeenCalledOnce();
      expect(createDeleteEventStub.mock.calls[0]).to.deep.equal([DELETE, mockOrgID, data]);
      expect(writeDeleteEventStub).toHaveBeenCalledOnce();
    });
  });
  describe("Upsert events", () => {
    let getEventsStub;
    let writeUpsertEventStub;
    beforeEach(() => {
      const flagMockEvents = getFlagMockEvents(flagMockData, ctx);
      getEventsStub = vi
        .spyOn(ctx.params?.eventStoreClient, "getEvents")
        .mockReturnValue(flagMockEvents[`EventStore_${ctx.env}`]);
      writeUpsertEventStub = vi
        .spyOn(ctx.params?.eventStoreClient, "writeEvent")
        .mockResolvedValue({});
    });
    describe(`POST {${apiBaseURI}}`, () => {
      const data = {
        description: "flag description",
        title: "flag title",
        type: "amountExceedsPolicy",
        groupName: "Overdue",
        groupType: "overdue",
      };
      const { description, title, type, groupName, groupType } = data;
      const flag = {
        description,
        title,
        type,
        isDeleted: false,
        group: { name: groupName, type: groupType },
      };
      const upsertEvent = {
        data: flag,
        entityType,
        eventType: UPSERT,
        key: mockOrgID,
        timeStamp: Time.now(),
      };
      let createUpsertEventStub;
      beforeEach(() => {
        createUpsertEventStub = vi
          .spyOn(ctx.params?.eventStoreClient, "createEvent")
          .mockResolvedValue(upsertEvent);
      });
      it("should create a new flag and return ID", async () => {
        const request = {
          httpMethod: "POST",
          url: apiBaseURI,
          body: data,
        };

        const response = await callAPI(request);
        expect(response.statusCode).to.equal(200);
        expect(response.body.ID).to.exist;

        expect(getEventsStub).toHaveBeenCalledOnce();
        expect(getEventsStub).toHaveBeenNthCalledWith(1, mockOrgID);

        expect(createUpsertEventStub).toHaveBeenCalledOnce();
        expect(createUpsertEventStub.mock.calls[0][0]).to.equal(UPSERT);
        expect(createUpsertEventStub.mock.calls[0][1]).to.equal(mockOrgID);
        expect(createUpsertEventStub.mock.calls[0][2]).toMatchObject(flag);
        // assert.calledWith(createUpsertEventStub, UPSERT, mockOrgID, match(flag));
      });
    });
    describe(`PATCH ${apiBaseURI}/{${mockFlagId}}`, () => {
      const [originalFlag] = flagMockData;
      const dataToUpdate = {
        title: "Updated flag title",
        description: "Updated flag",
      };
      const flag = _.mergeWith(_.cloneDeep(originalFlag), dataToUpdate, mergeFlags);
      const upsertEvent = {
        data: flag,
        entityType,
        eventType: UPSERT,
        key: mockOrgID,
        timeStamp: Time.now(),
      };
      let createUpsertEventStub;
      beforeEach(() => {
        createUpsertEventStub = vi
          .spyOn(ctx.params?.eventStoreClient, "createEvent")
          .mockResolvedValue(upsertEvent);
      });
      it("should return 400 when flag title duplicated", async function () {
        const request = {
          httpMethod: "PATCH",
          url: `${apiBaseURI}/{flagID}`,
          body: {
            title: originalFlag.title,
          },
          pathParams: { flagID: mockFlagId },
        };

        try {
          await callAPI(request);
        } catch (err) {
          // @ts-expect-error this needs to be looked at
          expect(err.statusCode).to.equal(404);
          // @ts-expect-error this needs to be looked at
          expect(err.body).to.be.equal("Not found.");
        }

        expect(getEventsStub).toHaveBeenCalledOnce();
        expect(getEventsStub).toHaveBeenNthCalledWith(1, mockOrgID);

        expect(createUpsertEventStub).not.toHaveBeenCalled();
        expect(writeUpsertEventStub).not.toHaveBeenCalled();
      });
      it("should update a flag", async function () {
        const request = {
          httpMethod: "PATCH",
          url: `${apiBaseURI}/{flagID}`,
          body: dataToUpdate,
          pathParams: { flagID: mockFlagId },
        };
        const response = await callAPI(request);
        expect(response).to.exist;

        expect(getEventsStub).toHaveBeenCalledOnce();
        expect(getEventsStub).toHaveBeenNthCalledWith(1, mockOrgID);

        expect(createUpsertEventStub).toHaveBeenCalledOnce();
        expect(createUpsertEventStub.mock.calls[0][0]).to.equal(UPSERT);
        expect(createUpsertEventStub.mock.calls[0][1]).to.equal(mockOrgID);
        expect(createUpsertEventStub.mock.calls[0][2]).toMatchObject({
          title: dataToUpdate.title,
          description: dataToUpdate.description,
          type: originalFlag.type,
          group: originalFlag.group,
        });
        expect(writeUpsertEventStub).toHaveBeenCalledOnce();
      });
      it("should return 400 when there is no request body", async function () {
        const request = {
          httpMethod: "PATCH",
          url: `${apiBaseURI}/{flagID}`,
          pathParams: { flagID: mockFlagId },
        };

        try {
          await callAPI(request);
        } catch (err) {
          // @ts-expect-error this needs to be looked at
          expect(err.statusCode).to.equal(400);
          // @ts-expect-error this needs to be looked at
          expect(err.body).to.equal("Invalid request. You must pass the Flag in the request body");
        }

        expect(getEventsStub).not.toHaveBeenCalled();
        expect(createUpsertEventStub).not.toHaveBeenCalled();
        expect(writeUpsertEventStub).not.toHaveBeenCalled();
      });
      it("should return 400 when trying to mark a flag deleted", async function () {
        const request = {
          httpMethod: "PATCH",
          url: `${apiBaseURI}/{flagID}`,
          body: {
            title: "Updated flag",
            isDeleted: true,
          },
          pathParams: { flagID: mockFlagId },
        };

        try {
          await callAPI(request);
        } catch (err) {
          // @ts-expect-error this needs to be looked at
          expect(err.statusCode).to.equal(400);
          // @ts-expect-error this needs to be looked at
          expect(err.body).to.equal(
            "Invalid request. Please use DELETE flags end point to delete a flag.",
          );
        }

        expect(getEventsStub).not.toHaveBeenCalled();
        expect(createUpsertEventStub).not.toHaveBeenCalled();
        expect(writeUpsertEventStub).not.toHaveBeenCalled();
      });
      it("should return 404 when flag not found", async function () {
        const request = {
          httpMethod: "PATCH",
          url: `${apiBaseURI}/{flagID}`,
          body: {
            title: "flag title",
          },
          pathParams: { flagID: "someId" },
        };

        try {
          await callAPI(request);
        } catch (err) {
          // @ts-expect-error this needs to be looked at
          expect(err.statusCode).to.equal(404);
          // @ts-expect-error this needs to be looked at
          expect(err.body).to.be.equal("Not found.");
        }

        expect(getEventsStub).toHaveBeenCalledOnce();
        expect(getEventsStub).toHaveBeenNthCalledWith(1, mockOrgID);
        expect(createUpsertEventStub).not.toHaveBeenCalled();
        expect(writeUpsertEventStub).not.toHaveBeenCalled();
      });
    });
  });
  describe(`GET ${apiBaseURI}/{${mockFlagId}}`, () => {
    let getEventsStub;
    beforeEach(() => {
      const flagMockEvents = getFlagMockEvents(flagMockData, ctx);
      getEventsStub = vi
        .spyOn(ctx.params?.eventStoreClient, "getEvents")
        .mockReturnValue(flagMockEvents[`EventStore_${ctx.env}`]);
    });
    it("should return single flag (by ID)", async () => {
      const request = {
        httpMethod: "GET",
        url: `${apiBaseURI}/{flagID}`,
        pathParams: { flagID: mockFlagId },
      };

      const response = await callAPI(request);

      expect(getEventsStub).toHaveBeenCalledOnce();
      expect(getEventsStub).toHaveBeenNthCalledWith(1, mockOrgID);
      expect(response.body).to.have.property("ID", flagMockData[0].ID);
      expect(response.body).to.have.property("title", flagMockData[0].title);
      expect(response.body).to.have.property("description", flagMockData[0].description);
      expect(response.body).to.have.property("type", flagMockData[0].type);
      expect(response.body).to.have.nested.property("group.name", flagMockData[0].group.name);
      expect(response.body).to.have.nested.property("group.type", flagMockData[0].group.type);
    });
    it("should throw not found error", async () => {
      try {
        const request = {
          httpMethod: "GET",
          url: `${apiBaseURI}/{flagID}`,
          pathParams: { flagID: "someID" },
        };

        await callAPI(request);
      } catch (err) {
        // @ts-expect-error this needs to be looked at
        expect(err.statusCode).to.be.equal(404);
        // @ts-expect-error this needs to be looked at
        expect(err.body).to.be.equal("Not found.");
      }
    });
  });
  describe(`GET ${apiBaseURI}`, () => {
    describe("with mock events", () => {
      let getEventsStub;
      beforeEach(() => {
        const flagMockEvents = getFlagMockEvents(flagMockData, ctx);
        getEventsStub = vi
          .spyOn(ctx.params?.eventStoreClient, "getEvents")
          .mockReturnValue(flagMockEvents[`EventStore_${ctx.env}`]);
      });
      it("should return whole flags collection", async () => {
        const request = {
          httpMethod: "GET",
          url: apiBaseURI,
          queryParams: { limit: 200 },
        };

        const response = await callAPI(request);
        Expect.validSchema(response.body, swagger.definitions, "Flags");

        expect(getEventsStub).toHaveBeenCalledOnce();
        expect(getEventsStub).toHaveBeenNthCalledWith(1, mockOrgID);
        expect(response.body.items.length).to.be.equal(flagMockData.length);
        expect(response.body.items[0].title).to.equal(flagMockData[0].title);
        expect(response.body.items[1].title).to.equal(flagMockData[1].title);
        expect(response.body.items[2].title).to.equal(flagMockData[2].title);
        expect(response.body.items[3].title).to.equal(flagMockData[3].title);
      });
    });
    describe("no mock events", () => {
      let getEventsStub;
      beforeEach(() => {
        const defaultFlagMockEvents = getFlagMockEvents(flagsMasterData, ctx);
        getEventsStub = vi
          .spyOn(ctx.params?.eventStoreClient, "getEvents")
          .mockReturnValueOnce([])
          .mockReturnValueOnce(defaultFlagMockEvents[`EventStore_${ctx.env}`]);
      });
      it("should return default flags if organization has not any", async () => {
        const request = {
          httpMethod: "GET",
          url: apiBaseURI,
          queryParams: { limit: 200 },
        };

        const response = await callAPI(request);
        Expect.validSchema(response.body, swagger.definitions, "Flags");

        expect(getEventsStub).toHaveBeenCalledWith(mockOrgID);
        expect(response.body.items.length).to.be.equal(flagsMasterData.length);
        expect(response.body.items[0].title).to.equal(flagsMasterData[0]?.title);
        expect(response.body.items[1].title).to.equal(flagsMasterData[1]?.title);
        expect(response.body.items[2].title).to.equal(flagsMasterData[2]?.title);
        expect(response.body.items[3].title).to.equal(flagsMasterData[3]?.title);
      });
    });
  });
});
