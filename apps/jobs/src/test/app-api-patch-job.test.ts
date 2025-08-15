import { beforeAll, describe, expect, it } from "vitest";

import { Utils } from "@core/common";
import { ApiResponse } from "@core/service";

import { JobUtils } from "../jobUtils";
import { ExportFormat, JobStatus, ScheduledJobType } from "../types";
import { createJob, ctx, setup, updateJobStatus } from "./setup-unit-tests";

describe("PATCH /v3.0/{jobID}", () => {
  beforeAll(setup);

  it("should require a jobID", async () => {
    const response = await updateJobStatus("", { status: "blah " }, 400);
    expect(response).to.exist;
  });

  it("should require a requestBody", async () => {
    const response = await updateJobStatus("1234", null, 400);
    expect(response).to.exist;
    expect(response.body.errorMessage).to.equal("Invalid request. Missing request body.");
  });

  it("should respond with 404 if Job does not exist", async () => {
    const response = await updateJobStatus("1234", { status: "blah " }, 404);
    expect(response).to.exist;
    expect(response.body.errorMessage).to.equal("Not found.");
  });

  it("should response with 404 if job type does not allow external updates", async () => {
    const jobID = Utils.newID();
    const jobRecord = {
      orgID: ctx.user.orgID,
      timeStamp: new Date().toISOString(),
      key: jobID,
      childJobKey: JobUtils.getTypeChildKey(ScheduledJobType.exports),
      status: JobStatus.pending,
      type: ScheduledJobType.exports,
      subType: "expenses",
      requestedByUser: ctx.user.ID,
      requestID: ctx.requestID,
      isDeleted: false,
      data: {
        format: ExportFormat.csv,
        startDate: "123456",
        endDate: "123456",
        isDeleted: false,
        name: "test",
      },
      compositeKey: "test",
    };
    await createJob(jobRecord);
    const response = await updateJobStatus(jobID, { status: "blah " }, 404);
    expect(response).to.exist;
    expect(response.body.errorMessage).to.equal("Not found.");
  });

  it("should response with 400 if job type allows external update but unknown status", async () => {
    const jobID = Utils.newID();
    const jobRecord = {
      orgID: ctx.user.orgID,
      timeStamp: new Date().toISOString(),
      key: jobID,
      childJobKey: JobUtils.getTypeChildKey(ScheduledJobType.verifyListItems),
      status: JobStatus.pending,
      type: ScheduledJobType.verifyListItems,
      subType: "expenses",
      requestedByUser: ctx.user.ID,
      requestID: ctx.requestID,
      isDeleted: false,
      data: {},
      compositeKey: "test", // persistJob will set this as status|type|subType
    };
    await createJob(jobRecord);
    const response = await updateJobStatus(jobID, { status: "blah " }, 400);
    expect(response).to.exist;
    expect(response.body.errorMessage).to.equal(ApiResponse.invalidParameter("status").body);
  });

  it("should response with 200 if job type allows external update with known status", async () => {
    const jobID = Utils.newID();
    const jobRecord = {
      orgID: ctx.user.orgID,
      timeStamp: new Date().toISOString(),
      key: jobID,
      childJobKey: JobUtils.getTypeChildKey(ScheduledJobType.verifyListItems),
      status: JobStatus.pending,
      type: ScheduledJobType.verifyListItems,
      subType: "expenses",
      requestedByUser: ctx.user.ID,
      requestID: ctx.requestID,
      isDeleted: false,
      data: {},
      compositeKey: "test", // persistJob will set this as status|type|subType
    };
    await createJob(jobRecord);
    const response = await updateJobStatus(jobID, { status: JobStatus.complete }, 200);
    expect(response).to.exist;
  });
});
