import { beforeAll, describe, expect, it } from "vitest";

import { Mocks } from "@core/test-utils";

import { BulkOperationStatus, JobStatus } from "../types";
import { ctx, getAPI, getJobStatus, sendSNSMessage, setup } from "./setup-unit-tests";

describe("Bulk expense status change job Unit Tests", () => {
  beforeAll(setup);

  let jobID = "";
  it("should create bulk expense status change job", async () => {
    const api = getAPI();
    const options = {
      httpMethod: "POST",
      url: "/v3.0/bulk",
      body: {
        operationType: "approveExpenses",
      },
    };

    const response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);

    expect(response.statusCode).to.equal(200);
    jobID = response.body.ID;
  });

  it("should return already running bulk expense status change job instead of creating new one", async () => {
    const api = getAPI();
    const options = {
      httpMethod: "POST",
      url: "/v3.0/bulk",
      body: {
        operationType: "approveExpenses",
      },
    };

    const response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);

    expect(response.statusCode).to.equal(200);
    expect(response.body.ID).to.equal(jobID);
  });

  it("should get job status", async () => {
    const api = getAPI();
    const options = {
      httpMethod: "GET",
      url: "/v3.0/{jobID}",
      pathParams: { jobID },
    };

    const response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);

    expect(response.statusCode).to.equal(200);
    expect(response.body.ID).to.equal(jobID);
    expect(response.body.status).to.equal(JobStatus.active);
    expect(response.body.operations.length).to.equal(2);
    expect(response.body.operations[0].ID).to.equal("8096ff66-939b-4cdc-98c2-f160b6f0cd60");
    expect(response.body.operations[0].status).to.equal(BulkOperationStatus.pending);
    expect(response.body.operations[1].ID).to.equal("ded82d31-0e5c-4785-b246-8cc405343166");
    expect(response.body.operations[1].status).to.equal(BulkOperationStatus.pending);
  });

  it("should start first operation after job create SNS message", async () => {
    const message = {
      timeStamp: "2019-01-05T00:34:47.886Z",
      data: {
        ID: jobID,
        status: JobStatus.pending,
        operations: [
          {
            ID: "8096ff66-939b-4cdc-98c2-f160b6f0cd60",
            status: BulkOperationStatus.pending,
            data: "8096ff66-939b-4cdc-98c2-f160b6f0cd60",
          },
          {
            ID: "ded82d31-0e5c-4785-b246-8cc405343166",
            status: BulkOperationStatus.pending,
            data: "ded82d31-0e5c-4785-b246-8cc405343166",
          },
        ],
      },
      entityType: "job",
      eventType: "create",
      key: "UNITTESTORG",
    };

    await sendSNSMessage(message, "eventbus-job-create");

    const response = await getJobStatus(jobID, 200);

    expect(response.body.status).to.equal(JobStatus.active);
    expect(response.body.operations).to.exist;
    expect(response.body.operations.length).to.equal(2);
    expect(response.body.operations[0].status).to.equal(BulkOperationStatus.active);
  });

  it("should complete first operation after expense approve SNS message", async () => {
    const message = {
      timeStamp: "2019-01-05T00:34:47.886Z",
      data: {
        ID: "8096ff66-939b-4cdc-98c2-f160b6f0cd60",
      },
      entityType: "expense",
      eventType: "approve",
      key: "UNITTESTORG",
    };

    await sendSNSMessage(message, "eventbus-expense-approve");

    const response = await getJobStatus(jobID, 200);

    expect(response.body.status).to.equal(JobStatus.active);
    expect(response.body.operations).to.exist;
    expect(response.body.operations.length).to.equal(2);
    expect(response.body.operations[0].status).to.equal(BulkOperationStatus.completed);
  });

  it("should start next operation after job update SNS message", async () => {
    const message = {
      timeStamp: "2019-01-05T00:34:47.886Z",
      data: {
        ID: jobID,
        status: JobStatus.active,
        operations: [
          {
            ID: "8096ff66-939b-4cdc-98c2-f160b6f0cd60",
            status: BulkOperationStatus.completed,
          },
        ],
      },
      entityType: "job",
      eventType: "update",
      key: "UNITTESTORG",
    };

    await sendSNSMessage(message, "eventbus-job-update");

    const response = await getJobStatus(jobID, 200);

    expect(response.body.status).to.equal(JobStatus.active);
    expect(response.body.operations).to.exist;
    expect(response.body.operations.length).to.equal(2);
    expect(response.body.operations[1].status).to.equal(BulkOperationStatus.active);
  });

  it("should not find next operation after expense approve SNS message with first operation id", async () => {
    const message = {
      timeStamp: "2019-01-05T00:34:47.886Z",
      data: {
        ID: "8096ff66-939b-4cdc-98c2-f160b6f0cd60",
      },
      entityType: "expense",
      eventType: "approve",
      key: "UNITTESTORG",
    };

    await sendSNSMessage(message, "eventbus-expense-approve");

    const response = await getJobStatus(jobID, 200);
    expect(response.body.operations).to.exist;
    expect(response.body.operations.length).to.equal(2);
    expect(response.body.operations[1].status).to.equal(BulkOperationStatus.active);
  });

  it("should fail next operation after expense lock SNS message", async () => {
    const message = {
      timeStamp: "2019-01-05T00:34:47.886Z",
      data: {
        ID: "ded82d31-0e5c-4785-b246-8cc405343166",
      },
      entityType: "expense",
      eventType: "lock",
      key: "UNITTESTORG",
    };

    await sendSNSMessage(message, "eventbus-expense-lock");

    const response = await getJobStatus(jobID, 200);

    expect(response.body.status).to.equal(JobStatus.active);
    expect(response.body.operations).to.exist;
    expect(response.body.operations.length).to.equal(2);
    expect(response.body.operations[1].status).to.equal(BulkOperationStatus.failed);
  });

  it("should complete job after job update SNS message when no more operations", async () => {
    const message = {
      timeStamp: "2019-01-05T00:34:47.886Z",
      data: {
        ID: jobID,
        status: JobStatus.active,
        operations: [
          {
            ID: "ded82d31-0e5c-4785-b246-8cc405343166",
            status: BulkOperationStatus.failed,
          },
        ],
      },
      entityType: "job",
      eventType: "update",
      key: "UNITTESTORG",
    };

    await sendSNSMessage(message, "eventbus-job-update");

    const response = await getJobStatus(jobID, 200);

    expect(response.body.status).to.equal(JobStatus.completeWithWarning);
  });

  it("should delete job", async () => {
    const api = getAPI();
    const options = {
      httpMethod: "DELETE",
      url: "/v3.0/{jobID}",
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
});
