import _ from "lodash";
import { beforeAll, describe, expect, it } from "vitest";

import { Mocks } from "@core/test-utils";

import { ctx, getAPI, getJobStatus, sendSNSMessage, setup } from "./setup-unit-tests";

/**
 * Don't reorder tests inside describe.
 * each test depends on the state after previous test.
 * State is cleared only once before describe block.
 */
describe.sequential("Export Expenses Job Unit Tests", () => {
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
      },
    };

    const response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);

    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
    expect(response.body).to.exist;
    jobID = response.body.ID;
  });

  it("should start another extract process", async () => {
    const api = getAPI();
    const options = {
      httpMethod: "POST",
      url: "/v3.0/expenses/exports",
      body: {
        start: "123456",
        end: "123456",
      },
    };

    const response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);

    expect(response.statusCode).to.equal(200);
    expect(response).to.exist;
    expect(response.body).to.exist;
    expect(response.body.ID).to.not.equal(jobID);
  });

  it("should contain jobs", async () => {
    const api = getAPI();
    const options = {
      httpMethod: "GET",
      url: "/v3.0",
    };

    const response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);
    const { items } = response.body;

    expect(items.length).to.be.above(0);
    expect(_.find(items, (item) => item.isDeleted === true)).to.be.undefined;
  });

  it("should check status", async () => {
    const response = await getJobStatus(jobID, 200);
    expect(response).to.exist;
    expect(response.statusCode).to.equal(200);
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

  it("should delete jobs", async () => {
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

    options.httpMethod = "GET";
    response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);

    expect(response.statusCode).to.equal(404);
    expect(response.body.errorMessage).to.exist;
    expect(response.body.errorMessage).to.equal("Not found.");
  });

  it("should get undeleted jobs", async () => {
    const api = getAPI();
    const options = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        jobtype: "exports",
        operationtype: "expenses",
      },
    };

    const response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);

    const { items } = response.body;

    expect(items.length).to.be.above(0);
    expect(_.find(items, (item) => item.isDeleted === true)).to.be.undefined;
  });

  it("should not have complete jobs", async () => {
    const api = getAPI();
    const options = {
      httpMethod: "GET",
      url: "/v3.0/expenses/exports",
    };

    const response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);

    const { items } = response.body;

    expect(items.length).to.equal(0);
  });
});
