import { beforeAll, describe, expect, it } from "vitest";

import { Mocks } from "@core/test-utils";

import { BulkOperationStatus, JobStatus } from "../types";
import { ctx, getAPI, getJobStatus, sendSNSMessage, setup } from "./setup-unit-tests";

describe("Bulk ERP export job Unit Tests", () => {
  beforeAll(setup);

  let jobID = "";
  it("should create bulk ERP export job", async () => {
    const api = getAPI();
    const options = {
      httpMethod: "POST",
      url: "/v3.0/bulk",
      body: {
        operationType: "erpExpenseExport",
        operations: [
          {
            expenseID: "123456",
            changes: [],
            errors: [],
          },
          {
            expenseID: "234567",
            changes: [],
            errors: [],
          },
        ],
      },
    };

    const response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);

    expect(response.statusCode).to.equal(200);
    jobID = response.body.ID;
  });

  it("should return already running bulk ERP export job instead of creating new one", async () => {
    const api = getAPI();
    const options = {
      httpMethod: "POST",
      url: "/v3.0/bulk",
      body: {
        operationType: "erpExpenseExport",
        operations: [
          {
            expenseID: "123456",
            changes: [],
            errors: [],
          },
          {
            expenseID: "234567",
            changes: [],
            errors: [],
          },
        ],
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
    expect(response.body.operations[0].status).to.equal(BulkOperationStatus.pending);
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
            ID: "123456",
            status: BulkOperationStatus.pending,
            data: {
              expenseID: "123456",
              changes: [],
              errors: [],
            },
          },
          {
            ID: "234567",
            status: BulkOperationStatus.pending,
            data: {
              expenseID: "234567",
              changes: [],
              errors: [],
            },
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
            ID: "123456",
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
    expect(response.body.operations[1].status).to.equal(BulkOperationStatus.completed);
  });

  it("should complete job after job update SNS message when no more operations", async () => {
    const message = {
      timeStamp: "2019-01-05T00:34:47.886Z",
      data: {
        ID: jobID,
        status: JobStatus.active,
        operations: [
          {
            ID: "234567",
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

    expect(response.body.status).to.equal(JobStatus.complete);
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
