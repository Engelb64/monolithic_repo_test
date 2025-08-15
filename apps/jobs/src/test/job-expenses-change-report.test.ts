import { beforeAll, describe, expect, it } from "vitest";

import { Mocks } from "@core/test-utils";

import { ctx, getAPI, sendSNSMessage, setup } from "./setup-unit-tests";

describe("Expenses Change Report Job Unit Tests", () => {
  beforeAll(setup);

  let jobID = "";
  it("should create change report job", async () => {
    const api = getAPI();
    let options: any = {
      httpMethod: "POST",
      url: "/v3.0/expenses/exports",
      body: {
        start: "123456",
        end: "123456",
      },
    };

    let response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);
    expect(response).to.exist;
    expect(response.body).to.exist;
    jobID = response.body.ID;

    const message = {
      timeStamp: "2019-01-05T00:34:47.886Z",
      data: {
        warning: "There are no expenses in ready to post status in the selected date range",
        ID: jobID,
        status: "complete",
      },
      entityType: "reporter",
      eventType: "jobStatusUpdate",
      key: "UNITTESTORG",
    };

    // We are simulating event from event bus
    // let snsMessage = {
    // 	TopicArn: "eventbus-reporter-jobstatusupdate",
    // 	Message: JSON.stringify(message)
    // };
    await sendSNSMessage(message, "eventbus-reporter-jobstatusupdate");

    options = {
      httpMethod: "POST",
      url: "/v3.0/expenses/exports/{jobID}/changes",
      pathParams: { jobID },
    };

    response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);

    expect(response.statusCode).to.equal(200);
    expect(response).to.exist;
    expect(response.body).to.exist;
  });

  it("should get single expense export with change report", async () => {
    const api = getAPI();
    const options = {
      httpMethod: "GET",
      url: "/v3.0/expenses/exports/{jobID}",
      pathParams: { jobID },
    };

    const response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);

    expect(response.statusCode).to.equal(200);
    expect(response.body.ID).to.equal(jobID);
    // expect(response.body.changeReports.length).to.be.above(0);
  });
});
