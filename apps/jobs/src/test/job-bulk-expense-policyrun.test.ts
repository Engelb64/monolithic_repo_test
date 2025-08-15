import { beforeAll, describe, expect, it } from "vitest";

import { Utils } from "@core/common";
import { UnitTestRequest } from "@core/test-utils/src/Mocks";

import { JobUtils } from "../jobUtils";
import { JobStatus, ScheduledJobType } from "../types";
import { createJob, ctx, getAPI, getJobStatus, setup } from "./setup-unit-tests";

describe(
  "Bulk expense policyrun job Unit Tests",
  function () {
    beforeAll(setup);

    let jobID = "";

    it("should create bulk expense policyrun job", async () => {
      const api = getAPI();
      const options = {
        httpMethod: "POST",
        url: "/v3.0/bulk",
        body: {
          operationType: "expensePolicyRunGlobal",
          operations: Array.from({ length: 1000 }).fill({
            expenseID: "123456",
          }),
        },
      };

      let response = await UnitTestRequest.callAPI(api, options, ctx);
      jobID = response.body.ID;

      expect(response.statusCode).to.equal(200);

      response = await getJobStatus(jobID, 200);
      expect(response.body.status).to.equal(JobStatus.active);
      expect(response.body.operations.length).to.equal(1000);
    });

    it("should return the existing jobID from last test", async () => {
      const api = getAPI();
      const options = {
        httpMethod: "POST",
        url: "/v3.0/bulk",
        body: {
          operationType: "expensePolicyRunGlobal",
          operations: Array.from({ length: 1000 }).fill({
            expenseID: "123456",
          }),
        },
      };

      const response = await UnitTestRequest.callAPI(api, options, ctx);
      expect(response.body.ID).to.equal(jobID);
    });

    it("should mark job timed out after job update SNS message when no active operations", async () => {
      const newJobID = Utils.newID();
      const jobRecord = {
        orgID: ctx.user.orgID,
        timeStamp: "2019-01-05T00:34:47.886Z",
        lastEventTimeStamp: "2021-10-19T21:32:45.591Z",
        key: newJobID,
        childJobKey: JobUtils.getTypeChildKey(ScheduledJobType.genericBulkOperation),
        status: JobStatus.active,
        type: ScheduledJobType.genericBulkOperation,
        subType: "expensePolicyRunGlobal",
        requestedByUser: ctx.user.ID,
        requestID: "JOBS_SERVICE",
        isDeleted: false,
        data: {
          user: {
            orgID: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
            ID: "JOBS_SERVICE",
            loginID: "jobs-service@centerid.com",
          },
          operations: [
            {
              requestTimeStamp: "2021-10-19T21:32:45.591Z",
              ID: "0e8b7cc3-e350-42f3-a6f1-d897128381a6",
              data: {
                expenseID: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
              },
              status: "failed",
            },
            {
              ID: "a1084b35-13df-40bd-9fac-7d201265e151",
              data: {
                expenseID: "a1084b35-13df-40bd-9fac-7d201265e151",
              },
              status: "pending",
            },
          ],
        },
      };
      await createJob(jobRecord);
      const response = await getJobStatus(newJobID, 200);

      expect(response.body.status).to.equal(JobStatus.failed);
    });
  },
  { timeout: 20000 },
);
