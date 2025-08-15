import * as _ from "lodash";
import { beforeAll, describe, expect, it } from "vitest";

import { Mocks } from "@core/test-utils";

import { ctx, getAPI, getJobStatus, sendSNSMessage, setup } from "./setup-unit-tests";

describe("Insights Export Expenses Job Unit Tests", () => {
  // Don't reorder tests inside describe,
  // each test depends on the state after previous test.
  // State is cleared only once before describe block
  beforeAll(setup);

  let jobID = "";
  it("should start extract process", async () => {
    const api = getAPI();
    const options = {
      httpMethod: "POST",
      url: "/v3.0/expenses/exports",
      body: {
        start: "123456",
        end: "123456",
        jobType: "insights",
        filter: "expenseTypeID[eq]:123456",
      },
    };

    const response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);

    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    expect(response.body).to.exist;
    jobID = response.body.ID;
  });

  it("should contain jobs", async () => {
    const api = getAPI();
    const options = {
      httpMethod: "GET",
      url: "/v3.0/{jobID}",
      pathParams: {
        jobID,
      },
    };

    const response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);
    const job = response.body;
    expect(job).to.exist;
    expect(job.ID).equal(jobID);
    expect(job.jobType).equal("insights");
  });

  it("should check status", async () => {
    const response = await getJobStatus(jobID, 200);
    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    const job = response.body;
    expect(job.status).equal("pending");
  });

  it("should update status after SNS message", async () => {
    const message = {
      timeStamp: "2019-01-05T00:34:47.886Z",
      data: {
        warning: "There are no expenses in ready to post status in the selected date range",
        ID: jobID,
        status: "completeWithWarning",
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

    const response = await getJobStatus(jobID, 200);

    expect(response.body.warning).to.equal(message.data.warning);
  });

  it("should get undeleted jobs", async () => {
    const api = getAPI();
    const options = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        jobtype: "insights",
        operationtype: "expenses",
      },
    };

    const response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);
    const { items } = response.body;

    expect(items.length).to.be.above(0);
    expect(_.find(items, (item) => item.isDeleted === true)).to.be.undefined;
  });

  it("should delete job", async () => {
    const api = getAPI();
    const options = {
      httpMethod: "DELETE",
      url: "/v3.0/expenses/exports/{jobID}",
      pathParams: {
        jobID,
      },
    };

    let response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);

    expect(response.statusCode).to.equal(204);

    const getOptions = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        jobtype: "insights",
        operationtype: "expenses",
      },
    };

    response = await Mocks.UnitTestRequest.callAPI(api, getOptions, ctx);

    const { items } = response.body;
    expect(items.length).equal(0);
  });
});
