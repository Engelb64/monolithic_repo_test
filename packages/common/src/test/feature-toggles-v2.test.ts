import _ from "lodash";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import { CenterLogger } from "@core/logger";

import {
  FeatureTogglesV2,
  getCtx,
  loadConfig,
  RoleCode,
  type IContext,
  type IUser,
} from "../index";

const dbStub = vi.spyOn(FeatureTogglesV2, "getDBInstance");
const tableName = "FeatureToggles_dev";
const orgID = "org-id-001";
const orgID2 = "org-id-002";
const orgID3 = "org-id-003";
const user: IUser = {
  ID: "user-id-001",
  orgID,
  cards: [],
  emailAddress: "user001@email.com",
  firstName: "user",
  lastName: "001",
  loginID: "user001@email.com",
  roles: [RoleCode.SP],
  hasToggle: () => false,
  hasRole: () => true,
  highestRole: () => RoleCode.SP,
};

const ctx: IContext = getCtx(
  undefined, // use the synthetic user
  new CenterLogger("ffv2-test", "2", { level: "error" }),
  loadConfig("dev"),
  {},
);

describe("FeatureTogglesV2 tests", () => {
  beforeEach(() => {
    dbStub.mockImplementationOnce(() => ({
      batchGet: (params: any) => ({
        promise: async () => {
          expect(params.RequestItems).to.be.an("object");
          expect(params.RequestItems[tableName]).to.be.an("object");
          expect(params.RequestItems[tableName].Keys).to.be.an("array");
          expect(params.RequestItems[tableName].Keys[0].entityID).to.equal("global");
          if (params.RequestItems[tableName].Keys[1]) {
            expect(
              [orgID, orgID2, orgID3].includes(params.RequestItems[tableName].Keys[1].entityID),
            ).to.be.true;
          }

          const response: any = {
            Responses: {
              [tableName]: [
                {
                  entityID: "global",
                  data: {
                    toggle1: true,
                    toggle2: false,
                    toggle3: true,
                    toggle4: false,
                  },
                  minClientVersions: {
                    toggle1: {
                      ios: "1.1.1",
                      web: "1.5.1",
                      android: "1.2.0",
                    },
                  },
                },
              ],
            },
          };

          switch (params.RequestItems[tableName].Keys[1]?.entityID) {
            case orgID: {
              response.Responses[tableName].push({
                entityID: orgID,
                data: { toggle1: false },
              });
              break;
            }
            case orgID2: {
              console.log("case 2");
              response.Responses[tableName].push({
                entityID: orgID2,
                data: { toggle4: true },
                minClientVersions: {
                  toggle4: {
                    ios: "1.1.1",
                    android: "1.1.1",
                  },
                },
              });
              break;
            }
            case orgID3: {
              response.Responses[tableName].push({
                entityID: orgID3,
                data: { toggle1: true },
                minClientVersions: {},
              });
              break;
            }
            default:
              break;
          }

          if (params.RequestItems[tableName].Keys[2]) {
            expect(params.RequestItems[tableName].Keys[2].entityID).to.equal(user.ID);
            response.Responses[tableName].push({
              entityID: user.ID,
              data: { toggle2: true },
            });
          }

          return response;
        },
      }),
      get: (params: any) => ({
        promise: async () => {
          expect(params.TableName).to.equal(tableName);
          expect(params.Key.entityID).to.be.a("string");

          if (params.Key.entityID == "new-toggle") {
            return null;
          }

          return {
            Item: {
              entityID: params.Key.entityID,
              data: { toggle1: true, toggle2: false, toggle3: true },
            },
          };
        },
      }),
      scan: (params: any) => ({
        promise: async () => {
          expect(params.TableName).to.equal(tableName);
          expect(params.FilterExpression).to.be.a("string");
          expect(params.ExpressionAttributeValues).to.exist;
          expect(params.ExpressionAttributeNames).to.exist;

          if (params.FilterExpression == "contains(entityID, :dash) AND #d.#t = :toggle") {
            return {
              Items: [
                {
                  entityID: "org-id-001",
                  data: {
                    toggle1: true,
                  },
                  minClientVersions: {},
                },
                {
                  entityID: "org-id-002",
                  data: {
                    toggle1: true,
                  },
                  minClientVersions: {},
                },
              ],
            };
          }

          return {
            Items: [],
          };
        },
      }),
      put: (params: any) => ({
        promise: async () => {
          expect(params.TableName).to.equal(tableName);
          expect(params.Item).to.be.an("object");
          expect(params.Item.entityID).to.be.a("string");

          if (params.Item.Key == "remove-toggle") {
            expect(params.Item.data).to.deep.equal({
              toggle1: true,
              toggle2: false,
            });
          }

          if (params.Item.Key == "disable-toggle") {
            expect(params.Item.data).to.deep.equal({
              toggle1: true,
              toggle2: false,
              toggle3: false,
            });
          }

          if (params.Item.Key == "enable-toggle") {
            expect(params.Item.data).to.deep.equal({
              toggle1: true,
              toggle2: true,
              toggle3: true,
            });
          }

          if (params.Item.Key == "new-toggle") {
            expect(params.Item.data).to.deep.equal({ toggle5: true });
          }

          return {};
        },
      }),
    }));
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it("should return global toggles", function (done) {
    FeatureTogglesV2.getGlobal(ctx).then((data) => {
      expect(data).to.deep.equal([
        { ID: "global", name: "toggle1", enabled: true },
        { ID: "global", name: "toggle2", enabled: false },
        { ID: "global", name: "toggle3", enabled: true },
      ]);
    });
  });

  it("should return selected global toggle (true)", function (done) {
    FeatureTogglesV2.isGlobalToggleEnabled("toggle1", ctx).then((data) => {
      expect(data).to.equal(true);
    });
  });

  it("should return selected global toggle (false)", function (done) {
    FeatureTogglesV2.isGlobalToggleEnabled("toggle2", ctx).then((data) => {
      expect(data).to.deep.equal(false);
    });
  });

  it("should return all toggles for org", function (done) {
    FeatureTogglesV2.getCompleteForOrg(orgID, ctx).then((data) => {
      expect(data).to.deep.equal([
        { ID: "org-id-001", name: "toggle1", enabled: false },
        { ID: "org-id-001", name: "toggle2", enabled: false },
        { ID: "org-id-001", name: "toggle3", enabled: true },
        { ID: "org-id-001", name: "toggle4", enabled: false },
      ]);
    });
  });

  it("should return enabled toggles for org", function (done) {
    FeatureTogglesV2.getForOrg(orgID, ctx).then((data) => {
      expect(data).to.deep.equal(["toggle3"]);
    });
  });

  it("should return selected toggle for org (true)", function (done) {
    FeatureTogglesV2.orgHasToggle(orgID, "toggle3", ctx).then((data) => {
      expect(data).to.deep.equal(true);
    });
  });

  it("should return selected toggle for org (false)", function (done) {
    FeatureTogglesV2.orgHasToggle(orgID, "toggle2", ctx).then((data) => {
      expect(data).to.equal(false);
    });
  });

  it("should return all toggles for user", function (done) {
    FeatureTogglesV2.getCompleteForUser(user, ctx).then((data) => {
      expect(data).to.deep.equal([
        { ID: "user-id-001", name: "toggle1", enabled: false },
        { ID: "user-id-001", name: "toggle2", enabled: true },
        { ID: "user-id-001", name: "toggle3", enabled: true },
        { ID: "user-id-001", name: "toggle4", enabled: false },
      ]);
    });
  });

  it("should return enabled toggles for user", function (done) {
    FeatureTogglesV2.getForUser(user, ctx).then((data) => {
      expect(data).to.deep.equal(["toggle2", "toggle3"]);
    });
  });

  it("should return enabled toggles for user with right minClientVersions", function (done) {
    FeatureTogglesV2.getForUser(
      { ...user, orgID: orgID2 },
      getCtx(
        undefined, // use the synthetic user
        new CenterLogger("ffv2-test", "2", { level: "error" }),
        loadConfig("dev"),
        {},
        undefined,
        {
          userAgent: {
            browser: { name: "browser1", version: "1.1.2" },
            os: { name: "ios", version: "15.0.0" },
            isNative: true,
          },
        },
      ),
    ).then((data) => {
      expect(data).to.deep.equal(["toggle1", "toggle2", "toggle3", "toggle4"]);
    });
  });

  it("should return enabled toggles for user with wrong minClientVersions", function (done) {
    FeatureTogglesV2.getForUser(
      { ...user, orgID: orgID2 },
      getCtx(
        undefined, // use the synthetic user
        new CenterLogger("ffv2-test", "2", { level: "error" }),
        loadConfig("dev"),
        {},
        undefined,
        {
          userAgent: {
            browser: { name: "browser1", version: "1.1.0" },
            os: { name: "ios", version: "15.0.0" },
            isNative: true,
          },
        },
      ),
    ).then((data) => {
      expect(data).to.deep.equal(["toggle2", "toggle3"]);
    });
  });

  it("should return enabled toggles for user with wrong minClientVersions (minClientVersions is a empty object at org)", function (done) {
    FeatureTogglesV2.getForUser(
      { ...user, orgID: orgID3 },
      getCtx(
        undefined, // use the synthetic user
        new CenterLogger("ffv2-test", "2", { level: "error" }),
        loadConfig("dev"),
        {},
        undefined,
        {
          userAgent: {
            browser: { name: "browser1", version: "1.1.0" },
            os: { name: "ios", version: "15.0.0" },
            isNative: true,
          },
        },
      ),
    ).then((data) => {
      expect(data).to.deep.equal(["toggle2", "toggle3"]);
    });
  });

  it("should return selected toggle for user (true)", function (done) {
    FeatureTogglesV2.userHasToggle(user, "toggle3", ctx).then((data) => {
      expect(data).to.deep.equal(true);
    });
  });

  it("should return selected toggle for user (false)", function (done) {
    FeatureTogglesV2.userHasToggle(user, "toggle1", ctx).then((data) => {
      expect(data).to.equal(false);
    });
  });

  it("should return list of orgs by toggle", function (done) {
    FeatureTogglesV2.getOrgsByToggle(ctx, "toggle1", true).then((data) => {
      expect(data.length).to.equal(2);
      expect(data[0]).to.equal("org-id-001");
      expect(data[1]).to.equal("org-id-002");
    });
  });

  it("should remove toggle", async () => {
    await FeatureTogglesV2.deleteToggles(["toggle3"], "remove-toggle", ctx);
  });

  it("should disable toggle", async () => {
    await FeatureTogglesV2.disableToggles(["toggle3"], "disable-toggle", ctx);
  });

  it("should enable toggle", async () => {
    await FeatureTogglesV2.enableToggles(["toggle2"], "disable-toggle", ctx);
  });

  it("should update toggle client minimal versions", async () => {
    const toggleName = "toggle2";
    const update = {};
    await FeatureTogglesV2.setToggleClientVersions(
      [toggleName],
      "disable-toggle",
      _.set(update, toggleName, { ios: "30.23.232" }),
      ctx,
    );
  });

  it("should delete toggle client minimal versions", async () => {
    const toggleName = "toggle2";
    const update = {};
    await FeatureTogglesV2.deleteToggleClientVersions(
      [toggleName],
      "disable-toggle",
      _.set(update, toggleName, { ios: null }),
      ctx,
    );
  });

  it.skip("should create new override for enabled toggle", async () => {
    await FeatureTogglesV2.enableToggles(["toggle5"], "new-toggle", ctx);
  });
});
