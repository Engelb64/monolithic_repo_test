import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { IStatementArrivedMessage } from "@core/center-sdk";
import { RoleCode, Time } from "@core/common";
import { Expect } from "@core/test-utils";

import { Mongo } from "../mongo";
import { ctx, mongoAfter, SNS } from "./setup-unit-tests";
import { Utils as TestUtils } from "./utils";

let unitTestOrgID: string;

describe("Credit Statements SNS Events", () => {
  beforeAll(async () => {
    ctx.user.roles.push(RoleCode.CR);

    await Mongo.deleteAllOrgs(ctx);

    const response = await TestUtils.postOrg({
      createdOn: "2018-10-01T23:04:56.478Z",
      currencyCode: "USD",
      name: "MockOrg",
      shippingAddress: {
        address1: "855 106th Ave NE, #100",
        city: "Bellevue",
        country: "USA",
        postalCode: "98004",
        state: "WA",
      },
      timeZone: "America/Los_Angeles",
      sandbox: true,
    }).send();

    unitTestOrgID = response.body.ID;
  });

  afterAll(async () => {
    ctx.user.roles = ctx.user.roles.filter((x) => x !== RoleCode.CR);
    await mongoAfter();
  });

  it("should create a record with creditStatements", async () => {
    const statementType = "AC29";
    const statementName = "MOCK.MOCK.AC00029.03232003.12345678";
    const message: IStatementArrivedMessage = {
      statementType,
      statementName,
      orgID: unitTestOrgID,
      timeStamp: Time.now(),
    };
    await SNS.sendMessage(message);

    const request = TestUtils.getOrg(unitTestOrgID);
    request.pathParams = { organizationID: unitTestOrgID };
    const response = await request.send();
    Expect.httpSuccess(response, null);

    expect(response.body.ID).to.equal(unitTestOrgID);
    expect(response.body.creditStatements).to.exist;
    expect(response.body.creditStatements).to.have.all.keys(statementType);
    expect(response.body.creditStatements[statementType].statementName).to.equal(statementName);
  });

  it("should add a record with another statement type to existing creditStatements", async () => {
    const statementType = "AC30";
    const statementName = "MOCK.MOCK.AC00030.03232003.12345678";
    const statementType29 = "AC29";
    const statementName29 = "MOCK.MOCK.AC00029.03232003.12345678";
    const message: IStatementArrivedMessage = {
      statementType,
      statementName,
      orgID: unitTestOrgID,
      timeStamp: Time.now(),
    };
    await SNS.sendMessage(message);

    const request = TestUtils.getOrg(unitTestOrgID);
    request.pathParams = { organizationID: unitTestOrgID };
    const response = await request.send();
    Expect.httpSuccess(response, null);

    expect(response.body.ID).to.equal(unitTestOrgID);
    expect(response.body.creditStatements).to.exist;
    expect(response.body.creditStatements).to.have.all.keys(statementType, statementType29);
    expect(response.body.creditStatements[statementType].statementName).to.equal(statementName);
    expect(response.body.creditStatements[statementType29].statementName).to.equal(statementName29);
  });

  it("should replace record with same statement type in existing creditStatements", async () => {
    const statementType = "AC30";
    const statementName = "MOCK.MOCK.AC00030.03232003.87654321";
    const statementType29 = "AC29";
    const statementName29 = "MOCK.MOCK.AC00029.03232003.12345678";
    const message: IStatementArrivedMessage = {
      statementType,
      statementName,
      orgID: unitTestOrgID,
      timeStamp: Time.now(),
    };
    await SNS.sendMessage(message);

    const request = TestUtils.getOrg(unitTestOrgID);
    request.pathParams = { organizationID: unitTestOrgID };
    const response = await request.send();
    Expect.httpSuccess(response, null);

    expect(response.body.ID).to.equal(unitTestOrgID);
    expect(response.body.creditStatements).to.exist;
    expect(response.body.creditStatements).to.have.all.keys(statementType, statementType29);
    expect(response.body.creditStatements[statementType].statementName).to.equal(statementName);
    expect(response.body.creditStatements[statementType29].statementName).to.equal(statementName29);
  });

  it("should ignore event with empty statement type", async () => {
    const statementType = "";
    const statementName = "MOCK.MOCK.AC000.03232003.0";
    const statementType30 = "AC30";
    const statementName30 = "MOCK.MOCK.AC00030.03232003.87654321";
    const statementType29 = "AC29";
    const statementName29 = "MOCK.MOCK.AC00029.03232003.12345678";
    const message: IStatementArrivedMessage = {
      statementType,
      statementName,
      orgID: unitTestOrgID,
      timeStamp: Time.now(),
    };
    await SNS.sendMessage(message);

    const request = TestUtils.getOrg(unitTestOrgID);
    request.pathParams = { organizationID: unitTestOrgID };
    const response = await request.send();
    Expect.httpSuccess(response, null);

    expect(response.body.ID).to.equal(unitTestOrgID);
    expect(response.body.creditStatements).to.exist;
    expect(response.body.creditStatements[statementType]).to.not.exist;
    expect(response.body.creditStatements).to.have.all.keys(statementType30, statementType29);
    expect(response.body.creditStatements[statementType30].statementName).to.equal(statementName30);
    expect(response.body.creditStatements[statementType29].statementName).to.equal(statementName29);
  });

  it("should ignore event with incorrect orgID", async () => {
    const statementType = "AC30";
    const statementName = "MOCK.MOCK.AC00030.03232003.12345678";
    const statementName30 = "MOCK.MOCK.AC00030.03232003.87654321";
    const statementType29 = "AC29";
    const statementName29 = "MOCK.MOCK.AC00029.03232003.12345678";
    const message: IStatementArrivedMessage = {
      statementType,
      statementName,
      orgID: `${unitTestOrgID} `,
      timeStamp: Time.now(),
    };
    await SNS.sendMessage(message);

    const request = TestUtils.getOrg(unitTestOrgID);
    request.pathParams = { organizationID: unitTestOrgID };
    const response = await request.send();
    Expect.httpSuccess(response, null);

    expect(response.body.ID).to.equal(unitTestOrgID);
    expect(response.body.creditStatements).to.exist;
    expect(response.body.creditStatements).to.have.all.keys(statementType, statementType29);
    expect(response.body.creditStatements[statementType].statementName).to.equal(statementName30);
    expect(response.body.creditStatements[statementType29].statementName).to.equal(statementName29);
  });

  it("should replace 2 records in partallel with different statement types in existing creditStatements", async () => {
    const statementType30 = "AC30";
    const statementName30 = "MOCK.MOCK.AC00030.03232003.55555555";
    const statementType29 = "AC29";
    const statementName29 = "MOCK.MOCK.AC00029.03232003.55555555";
    const messages: IStatementArrivedMessage[] = [
      {
        statementType: statementType30,
        statementName: statementName30,
        orgID: unitTestOrgID,
        timeStamp: Time.now(),
      },
      {
        statementType: statementType29,
        statementName: statementName29,
        orgID: unitTestOrgID,
        timeStamp: Time.now(),
      },
    ];
    await Promise.all(messages.map((message) => SNS.sendMessage(message)));

    const request = TestUtils.getOrg(unitTestOrgID);
    request.pathParams = { organizationID: unitTestOrgID };
    const response = await request.send();
    Expect.httpSuccess(response, null);

    expect(response.body.ID).to.equal(unitTestOrgID);
    expect(response.body.creditStatements).to.exist;
    expect(response.body.creditStatements).to.have.all.keys(statementType30, statementType29);
    expect(response.body.creditStatements[statementType30].statementName).to.equal(statementName30);
    expect(response.body.creditStatements[statementType29].statementName).to.equal(statementName29);
  });
});
