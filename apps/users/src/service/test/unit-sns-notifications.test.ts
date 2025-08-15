import _ from "lodash";
import moment from "moment";
import { beforeEach, describe, expect, it } from "vitest";

import { Time, Utils } from "@core/common";
import { EventStoreV1, type IDBEventItem } from "@core/dynamodb";

import {
  addMockSnapshot,
  admin,
  allOrgCostCenters,
  api,
  callAPI,
  clearTables,
  createNewCustomRule,
  createNewRule,
  ctx,
  formatSNSEvent,
  lambdaContext,
  otherAdmin,
  setup,
  spender,
  spenderBV,
  spenderEA,
  userData,
} from "./setup-unit-test";

const {
  TEST_USER_NAME,
  TEST_USER_SURNAME,
  TEST_USER_ORG,
  TEST_USER_PWD,
  TEST_USER_BILLING_ADDRESS,
} = userData;

describe("SNS notifications", () => {
  ctx.user = admin;
  setup();

  beforeEach(async () => {
    await clearTables();
    await Promise.all([
      addMockSnapshot(admin),
      addMockSnapshot(spender),
      addMockSnapshot(spenderBV),
      addMockSnapshot(spenderEA),
    ]);
  });

  it("should add EA role to default approver", async () => {
    const response0 = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/{userID}",
      pathParams: { userID: spender.ID },
    });

    expect(response0.statusCode).to.equal(200);
    expect(_.includes(response0.body.roles, "EA")).to.be.false;

    const event = formatSNSEvent({
      key: ctx.user.orgID,
      entityType: "rule",
      eventType: "create",
      data: createNewRule({ id: "000", userID: spender.ID, approverID: null }),
      timeStamp: moment.utc().toISOString(),
    });
    await api.invoke(event, lambdaContext);
    await Utils.wait(500);

    const response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/{userID}",
      pathParams: { userID: spender.ID },
    });

    expect(response.statusCode).to.equal(200);
    expect(_.includes(response.body.roles, "EA")).to.be.true;
  });

  it("should add EA role to multiple custom approvers", async () => {
    let response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/{userID}",
      pathParams: { userID: spender.ID },
    });

    expect(response.statusCode).to.equal(200);
    expect(_.includes(response.body.roles, "EA")).to.be.false;

    response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/{userID}",
      pathParams: { userID: spenderBV.ID },
    });

    expect(response.statusCode).to.equal(200);
    expect(_.includes(response.body.roles, "EA")).to.be.false;

    const event = formatSNSEvent({
      key: ctx.user.orgID,
      entityType: "rule",
      eventType: "create",
      data: createNewCustomRule({
        id: "000",
        userID: spender.ID,
        approvers: [{ ID: spender.ID }, { ID: spenderBV.ID }],
      }),
      timeStamp: moment.utc().toISOString(),
    });
    await api.invoke(event, lambdaContext);
    await Utils.wait(500);

    response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/{userID}",
      pathParams: { userID: spender.ID },
    });

    expect(response.statusCode).to.equal(200);
    expect(_.includes(response.body.roles, "EA")).to.be.true;

    response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/{userID}",
      pathParams: { userID: spenderBV.ID },
    });

    expect(response.statusCode).to.equal(200);
    expect(_.includes(response.body.roles, "EA")).to.be.true;
  });

  it("should not remove EA role when last default approver rule removed", async () => {
    const response0 = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/{userID}",
      pathParams: { userID: spenderEA.ID },
    });

    expect(response0.statusCode).to.equal(200);
    expect(_.includes(response0.body.roles, "EA")).to.be.true;

    const event = formatSNSEvent({
      key: ctx.user.orgID,
      entityType: "rule",
      eventType: "update",
      data: createNewRule({ id: "001", userID: spenderEA.ID, approverID: null }),
      timeStamp: moment.utc().toISOString(),
    });
    await api.invoke(event, lambdaContext);
    await Utils.wait(500);

    const response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/{userID}",
      pathParams: { userID: spenderEA.ID },
    });

    expect(response.statusCode).to.equal(200);
    expect(_.includes(response.body.roles, "EA")).to.be.true;
  });

  it("should not remove EA role when removed from last default approver rule", async () => {
    const event = formatSNSEvent({
      key: ctx.user.orgID,
      entityType: "rule",
      eventType: "update",
      data: createNewRule({ id: "001", userID: spenderEA.ID, approverID: null, isDeleted: true }),
      timeStamp: moment.utc().toISOString(),
    });
    await api.invoke(event, lambdaContext);
    await Utils.wait(500);

    const response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/{userID}",
      pathParams: { userID: spenderEA.ID },
    });

    expect(response.statusCode).to.equal(200);
    expect(_.includes(response.body.roles, "EA")).to.be.true;
  });

  it("should not remove EA role when replaced in last default approver rule", async () => {
    const event = formatSNSEvent({
      key: ctx.user.orgID,
      entityType: "rule",
      eventType: "update",
      data: createNewRule({ id: "001", userID: spenderEA.ID, approverID: spender.ID }),
      timeStamp: moment.utc().toISOString(),
    });
    await api.invoke(event, lambdaContext);
    await Utils.wait(500);

    const response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/{userID}",
      pathParams: { userID: spenderEA.ID },
    });

    expect(response.statusCode).to.equal(200);
    expect(_.includes(response.body.roles, "EA")).to.be.true;
  });

  it("should not remove EA role when removed from one of many default approver rules", async () => {
    const event = formatSNSEvent({
      key: ctx.user.orgID,
      entityType: "rule",
      eventType: "create",
      data: createNewRule({ id: "002", userID: otherAdmin.ID, approverID: null }),
      timeStamp: moment.utc().toISOString(),
    });
    await api.invoke(event, lambdaContext);
    await Utils.wait(500);

    const response = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/{userID}",
      pathParams: { userID: spender.ID },
    });

    expect(response.statusCode).to.equal(200);
    expect(_.includes(response.body.roles, "EA")).to.be.true;
  });

  it("should update cost center name on user", async () => {
    const updateCostCenterID = "fe056ad4-fef7-453e-aac3-caf679741174";
    const updateCostCenterName = "UPDATED_COST_CENTER_NAME";
    const body = {
      orgID: TEST_USER_ORG,
      loginID: "CC_UPDATE_TEST@UNITTESTORG.com",
      password: TEST_USER_PWD,
      emailAddress: "CC_UPDATE_TEST@UNITTESTORG.com",
      lastName: TEST_USER_SURNAME,
      firstName: TEST_USER_NAME,
      roles: ["SP"],
      costCenterIDs: [updateCostCenterID, "38609db3-1862-4ac2-b3db-95e8a60f1f77"],
      defaultCostCenterID: updateCostCenterID,
      billingAddress: TEST_USER_BILLING_ADDRESS,
    };

    const createUserResponse = await callAPI({
      httpMethod: "POST",
      url: "/v3.0",
      queryParams: { nowelcomeemail: true },
      body,
    });

    const userID = createUserResponse.body.ID;

    for (const userCostCenterID of body.costCenterIDs) {
      const orgCostCenter = _.find(allOrgCostCenters, (cc) => cc.ID === userCostCenterID);
      // @ts-expect-error TS18048
      orgCostCenter.spenders.push(userID);
    }

    // 1. Interesting update - name change
    {
      const client = new EventStoreV1("costCenter", "ID", "EventStore", undefined, ctx as any);
      const event = client.createEvent(
        "rename",
        TEST_USER_ORG,
        {
          ID: updateCostCenterID,
          name: updateCostCenterName,
        },
        Time.now(),
      );
      const newCostCenterNameSNS = formatSNSEvent(event);
      await client.writeEvent(event, ctx as any);

      await api.invoke(newCostCenterNameSNS, lambdaContext);
      await Utils.wait(500);

      const userResponse = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID },
      });
      const updatedUser = userResponse.body;

      expect(_.find(updatedUser.costCenters, (cc) => cc.ID === updateCostCenterID).name).to.equal(
        updateCostCenterName,
      );
      expect(updatedUser.defaultCostCenter.name).to.equal(updateCostCenterName);
    }

    // 2. Non-interesting update
    // CV3-5780 costCenter update event with NO name change should not update the user
    {
      const client = new EventStoreV1("costCenter", "ID", "EventStore", undefined, ctx as any);
      const event = client.createEvent(
        "rename",
        TEST_USER_ORG,
        {
          ID: updateCostCenterID,
          externalID: "NewExternalID",
        },
        Time.now(),
      );
      await client.writeEvent(event, ctx as any);
      const newCostCenterNameSNS = formatSNSEvent(event);

      await api.invoke(newCostCenterNameSNS, lambdaContext);
      await Utils.wait(500);

      const userResponse = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID },
      });
      const updatedUser = userResponse.body;
      expect(_.find(updatedUser.costCenters, (cc) => cc.ID === updateCostCenterID).name).to.equal(
        updateCostCenterName,
      );
      expect(updatedUser.defaultCostCenter.name).to.equal(updateCostCenterName);
    }
  });

  it("should add card to user", async () => {
    const userID = spender.ID;
    const cardID = Utils.newID();
    const costCenterUpdateEvent: IDBEventItem = {
      key: TEST_USER_ORG,
      entityType: "card",
      eventType: "addCard",
      timeStamp: Time.now(),
      data: {
        cardholderID: userID,
        ID: cardID,
      },
    };
    const newCostCenterNameSNS = formatSNSEvent(costCenterUpdateEvent);

    await api.invoke(newCostCenterNameSNS, lambdaContext);
    await Utils.wait(500);

    const userResponse = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/{userID}",
      pathParams: { userID },
    });
    const updatedUser = userResponse.body;
    const card = updatedUser.cards.find((c) => c.ID == cardID);
    expect(card).to.exist;
  });

  it("should add cost center to user", async () => {
    const userID = spender.ID;
    const costCenterID = Utils.newID();
    const costCenterUpdateEvent: IDBEventItem = {
      key: TEST_USER_ORG,
      entityType: "costCenter",
      eventType: "addUser",
      timeStamp: Time.now(),
      data: {
        userID,
        costCenterID,
        costCenterName: "Ralph's Beer Fund",
      },
    };
    const newCostCenterNameSNS = formatSNSEvent(costCenterUpdateEvent);

    await api.invoke(newCostCenterNameSNS, lambdaContext);
    await Utils.wait(500);

    const userResponse = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/{userID}",
      pathParams: { userID },
    });
    const updatedUser = userResponse.body;
    const costCenter = updatedUser.costCenters.find((c) => c.ID == costCenterID);
    expect(costCenter).to.exist;
  });
});
