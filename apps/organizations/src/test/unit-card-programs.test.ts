import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { RoleCode } from "@core/common";
import { Expect } from "@core/test-utils";

import { Mongo } from "../mongo";
import { ctx, mongoAfter } from "./setup-unit-tests";
import { Utils as TestUtils } from "./utils";

let orgID: string;
let unitTestOrgID: string;

describe("POST /organizations/{organizationID}/cardprograms", () => {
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

  it("POST /organizations/{id}/cardprograms should return 'Invalid request' when the KYC/AML check hasn't been completed", async () => {
    const comdataID = {
      accountCode: "testAccountCodeX",
      customerID: "testCustomerID",
    };

    const request = TestUtils.postCardPrograms(unitTestOrgID, "Comdata Credit", comdataID);
    const response = await request.send();
    Expect.httpResponse(response, 400, null);

    expect(response.body.errorMessage).to.equal(
      "Invalid request. KYC/AML verification is not complete.",
    );
  });

  it("should set the kycAMLComplete property on the organization", async () => {
    await TestUtils.verifyOrg(unitTestOrgID).send();

    const request = TestUtils.getOrg(unitTestOrgID);
    request.pathParams = { organizationID: unitTestOrgID };
    const response = await request.send();

    Expect.httpResponse(response, 200, null);

    expect(response.body).to.exist;
    expect(response.body.kycAMLComplete).to.be.true;
  });

  it("should enroll an organization in a card program when the request is valid", async () => {
    const comdataID = {
      accountCode: "testAccountCodeX",
      customerID: "testCustomerID",
    };

    let request = TestUtils.postCardPrograms(unitTestOrgID, "Comdata Credit", comdataID);

    await request.send();
    request = TestUtils.getCardPrograms(orgID);

    const response = await request.send();
    expect(response.statusCode).to.equal(200);
  });
  // Serhii can we look at this test. for whatever reason it fails when run in parallel but not by itself
  it.skip("should fail to enroll an organization in a card program when the account code already exists", async () => {
    const comdataID = {
      accountCode: "testAccountCodeX",
      customerID: "testCustomerID",
    };

    const request = TestUtils.postCardPrograms(unitTestOrgID, "Comdata Credit", comdataID);
    const response = await request.send();
    expect(response.statusCode).to.equal(400);
  });

  // Serhii can we look at this test. for whatever reason it fails when run in parallel but not by itself
  it.skip("should enroll an organization in a card program when the request has a valid defaultLimitProfile", async () => {
    const comdataID = {
      accountCode: "RALPH1",
      customerID: "CUST1",
    };

    let request = TestUtils.postCardPrograms(unitTestOrgID, "Comdata Credit", comdataID);
    request.body.defaultLimitProfile = "009";
    const response1 = await request.send();
    Expect.httpResourceCreated(response1, null);

    request = TestUtils.getCardPrograms(unitTestOrgID);
    const response2 = await request.send();

    Expect.httpSuccess(response2, null);
    expect(response2.statusCode).to.equal(200);
    expect(response2.body[1].defaultLimitProfile).to.equal("009");
  });

  // Serhii can we look at this test. for whatever reason it fails when run in parallel but not by itself
  it.skip("should fail to enroll an organization in a card program when the request has an invalid defaultLimitProfile", async () => {
    const comdataID = {
      accountCode: "RALPH2",
      customerID: "CUST2",
    };

    const request = TestUtils.postCardPrograms(unitTestOrgID, "Comdata Credit", comdataID);
    request.body.defaultLimitProfile = "0009";
    const response = await request.send();

    expect(response.statusCode == 400).to.be.true;
  });
  // Serhii can we look at this test. for whatever reason it fails when run in parallel but not by itself
  it.skip("should fail to enroll an organization in a card program when the organization cannot be found", async () => {
    const comdataID = {
      accountCode: "RALPH3",
      customerID: "CUST3",
    };

    const request = TestUtils.postCardPrograms("pretendOrgID", "Comdata Credit", comdataID);
    request.body.defaultLimitProfile = "0009";
    const response = await request.send();

    expect(response.statusCode == 404).to.be.true;
  });
});
