import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { RoleCode, Time, Utils } from "@core/common";
import type { IDBEventItem } from "@core/dynamodb";
import { Expect, type IHTTPResponse } from "@core/test-utils";

import { Mongo } from "../mongo";
import {
  ctx,
  MockServiceRequest,
  MockSQSClient,
  mongoAfter,
  SNS,
  testCardProgram,
  testOrg,
} from "./setup-unit-tests";
import { Utils as TestUtils } from "./utils";

const setupDwollaField = async (customerID: string) => {
  const request = TestUtils.addDwollaInfo(testOrg.ID, { customerID });
  await request.send();
};

const oldOrgID = ctx.user.orgID;
const newCustomerID = Utils.newID();

///MongoDB dwolla api unit test
describe("Dwolla configuration attached to org as a partner", () => {
  beforeEach(async () => {
    ctx.user.roles.push(RoleCode.CR);
    ctx.user.orgID = testOrg.ID;
    await Mongo.deleteAllOrgs(ctx);
    await Mongo.createOrg(ctx, testOrg);
    await Mongo.addCardProgram(ctx, testOrg.ID, testCardProgram);

    MockServiceRequest.clearCalls();
    MockSQSClient.clearCalls();
  });

  afterAll(async () => {
    ctx.user.roles = ctx.user.roles.filter((x) => x !== RoleCode.CR);
    ctx.user.orgID = oldOrgID;
    await mongoAfter();
  });

  it("should add Dwolla customerID to partnerFields of Org", async () => {
    const addDwollaCustomerBody = {
      customerID: newCustomerID,
    };

    const request = TestUtils.addDwollaInfo(testOrg.ID, addDwollaCustomerBody);
    const response: IHTTPResponse = await request.send();
    Expect.httpNoContent(response);
  });

  it("should get Dwolla customer from partnerFields of Org ", async () => {
    const addDwollaCustomerBody = {
      customerID: newCustomerID,
    };

    const request1 = TestUtils.addDwollaInfo(testOrg.ID, addDwollaCustomerBody);
    await request1.send();

    const request2 = TestUtils.getDwollaInfo(testOrg.ID);
    const response = await request2.send();
    Expect.httpSuccess(response);
    expect(response.body.customerID).to.equal(newCustomerID);
  });

  it("should add funding source to Dwolla info in partnerFields", async () => {
    const fundingSourceID = Utils.newID();

    await setupDwollaField(newCustomerID);

    let request = TestUtils.addDwollaFundingSource(testOrg.ID, fundingSourceID);
    let response = await request.send();
    Expect.httpNoContent(response);

    request = TestUtils.getDwollaInfo(testOrg.ID);
    response = await request.send();
    Expect.httpSuccess(response);
    expect(response.body.fundingSources[0].id).to.equal(fundingSourceID);
  });

  it("should remove funding source via the API", async () => {
    const fundingSourceID = Utils.newID();

    await setupDwollaField(newCustomerID);

    let request = TestUtils.addDwollaFundingSource(testOrg.ID, fundingSourceID);
    let response = await request.send();
    Expect.httpNoContent(response);

    request = TestUtils.getDwollaInfo(testOrg.ID);
    response = await request.send();
    Expect.httpSuccess(response);

    expect(response.body.fundingSources.find(({ id }) => id === fundingSourceID)).to.exist;

    request = TestUtils.removeDwollaFundingSource(testOrg.ID, fundingSourceID);
    response = await request.send();
    Expect.httpNoContent(response);

    request = TestUtils.getDwollaInfo(testOrg.ID);
    response = await request.send();
    Expect.httpSuccess(response);

    expect(response.body.fundingSources.find(({ id }) => id === fundingSourceID)).to.not.exist;
  });

  it("should remove the funding source via SNS", async () => {
    const fundingSourceID = Utils.newID();
    await setupDwollaField(newCustomerID);

    let request = TestUtils.addDwollaFundingSource(testOrg.ID, fundingSourceID);
    let response = await request.send();
    Expect.httpNoContent(response);

    request = TestUtils.getDwollaInfo(testOrg.ID);
    response = await request.send();
    Expect.httpSuccess(response);

    expect(response.body.fundingSources.find(({ id }) => id === fundingSourceID)).to.exist;

    const event: IDBEventItem = {
      entityType: "organization",
      eventType: "removeFundingSource",
      key: testOrg.ID,
      data: { fundingSource: { id: fundingSourceID } },
      timeStamp: Time.now(),
    };

    await SNS.sendMessage(event);

    request = TestUtils.getDwollaInfo(testOrg.ID);
    response = await request.send();
    Expect.httpSuccess(response);

    expect(response.body.fundingSources).to.not.deep.include({
      id: fundingSourceID,
    });
  });

  it("should do nothing if removing a funding source that doesn't exist", async () => {
    const fundingSourceID = Utils.newID();
    await setupDwollaField(newCustomerID);

    let request = TestUtils.addDwollaFundingSource(testOrg.ID, fundingSourceID);
    let response = await request.send();
    Expect.httpNoContent(response);

    // try to remove some funding source that doesn't exist
    request = TestUtils.removeDwollaFundingSource(testOrg.ID, Utils.newID());
    response = await request.send();
    Expect.httpNoContent(response);

    request = TestUtils.getDwollaInfo(testOrg.ID);
    response = await request.send();
    Expect.httpSuccess(response);

    expect(MockServiceRequest.calls.length).to.equal(0);
    expect(response.body.fundingSources).to.deep.include({
      id: fundingSourceID,
    });
  });

  it("should delete funding source from Dwolla if initiated from the API", async () => {
    const fundingSourceID = Utils.newID();
    await setupDwollaField(newCustomerID);

    let request = TestUtils.addDwollaFundingSource(testOrg.ID, fundingSourceID);
    await request.send();

    request = TestUtils.removeDwollaFundingSource(testOrg.ID, fundingSourceID);
    await request.send();

    const serviceRequest = MockServiceRequest.getCall(
      "DELETE",
      "/v3.0/funding-sources/{fundingSourceId}",
    );

    expect(serviceRequest).to.exist;
    expect(serviceRequest?.pathParams.fundingSourceId).to.equal(fundingSourceID);
  });

  it("should not try to delete the funding source from Dwolla if initated by SNS", async () => {
    const fundingSourceID = Utils.newID();
    await setupDwollaField(newCustomerID);

    const request = TestUtils.addDwollaFundingSource(testOrg.ID, fundingSourceID);
    await request.send();

    const event: IDBEventItem = {
      entityType: "organization",
      eventType: "removeFundingSource",
      key: testOrg.ID,
      data: { fundingSource: { id: fundingSourceID } },
      timeStamp: Time.now(),
    };

    await SNS.sendMessage(event);

    const serviceRequest = MockServiceRequest.getCall(
      "DELETE",
      "/v3.0/funding-sources/{fundingSourceId}",
    );

    expect(serviceRequest).to.not.exist;
  });

  it("should set the org to indirect if the org is direct and this is the last funding source", async () => {
    const fundingSourceID = Utils.newID();
    await setupDwollaField(newCustomerID);

    let request = TestUtils.addDwollaFundingSource(testOrg.ID, fundingSourceID);
    await request.send();

    request = TestUtils.updateDwollaCustomer(testOrg.ID, {
      isDirectReimbursable: true,
    });
    await request.send();

    let dwollaInfoRequest = TestUtils.getDwollaInfo(testOrg.ID);
    let response = await dwollaInfoRequest.send();

    expect(response.body.isDirectReimbursable).to.be.true;

    request = TestUtils.removeDwollaFundingSource(testOrg.ID, fundingSourceID);
    await request.send();

    const sqsCalls = MockSQSClient.calls;
    dwollaInfoRequest = TestUtils.getDwollaInfo(testOrg.ID);
    response = await dwollaInfoRequest.send();

    expect(sqsCalls).to.have.lengthOf(1);
    expect(sqsCalls[0]).to.deep.equal({
      action: "cancel",
      params: { orgID: testOrg.ID },
    });
    expect(response.body.isDirectReimbursable).to.be.false;
  });

  it("should not set the org to indirect if the org is direct, but there are more funding sources", async () => {
    const fundingSourceID = Utils.newID();
    await setupDwollaField(newCustomerID);

    let request = TestUtils.updateDwollaCustomer(testOrg.ID, {
      isDirectReimbursable: true,
    });
    await request.send();

    // add source that will be removed
    request = TestUtils.addDwollaFundingSource(testOrg.ID, fundingSourceID);
    await request.send();

    // add some other source that won't be removed
    request = TestUtils.addDwollaFundingSource(testOrg.ID, Utils.newID());
    await request.send();

    let dwollaInfoRequest = TestUtils.getDwollaInfo(testOrg.ID);
    let response = await dwollaInfoRequest.send();

    // there should be two funding sources, and direct reimbusrsement should be enabled
    expect(response.body.isDirectReimbursable).to.be.true;
    expect(response.body.fundingSources.length).to.equal(2);

    request = TestUtils.removeDwollaFundingSource(testOrg.ID, fundingSourceID);
    await request.send();

    dwollaInfoRequest = TestUtils.getDwollaInfo(testOrg.ID);
    response = await dwollaInfoRequest.send();

    const sqsCalls = MockSQSClient.calls;

    expect(sqsCalls).to.have.lengthOf(0);
    expect(response.body.isDirectReimbursable).to.be.true;
  });

  it("should send the SQS to error out pending transfers if org is set to indirect", async () => {
    await setupDwollaField(newCustomerID);

    const request = TestUtils.updateDwollaCustomer(testOrg.ID, {
      isDirectReimbursable: false,
    });
    await request.send();

    const sqsCalls = MockSQSClient.calls;
    const dwollaInfoRequest = TestUtils.getDwollaInfo(testOrg.ID);
    const response = await dwollaInfoRequest.send();

    expect(sqsCalls).to.have.lengthOf(1);
    expect(sqsCalls[0]).to.deep.equal({
      action: "cancel",
      params: { orgID: testOrg.ID },
    });
    expect(response.body.isDirectReimbursable).to.be.false;
  });

  it("should update isDirectReimbursable field of Dwolla info in partnerFields", async () => {
    await setupDwollaField(newCustomerID);

    let request = TestUtils.updateDwollaCustomer(testOrg.ID, {
      isDirectReimbursable: true,
    });
    let response = await request.send();
    Expect.httpNoContent(response);

    request = TestUtils.getDwollaInfo(testOrg.ID);
    response = await request.send();
    Expect.httpSuccess(response);
    expect(response.body.isDirectReimbursable).to.equal(true);
  });

  it("should remove dwolla customer from Organization", async () => {
    await setupDwollaField(newCustomerID);

    let request = TestUtils.deleteDwollaCustomer(testOrg.ID);
    let response = await request.send();
    Expect.httpNoContent(response);

    request = TestUtils.getDwollaInfo(testOrg.ID);
    response = await request.send();
    Expect.httpNoContent(response);
  });
});
