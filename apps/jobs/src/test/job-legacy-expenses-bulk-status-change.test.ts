import { beforeAll, describe, expect, it } from "vitest";

import { Mocks } from "@core/test-utils";

import { ctx, getAPI, setup } from "./setup-unit-tests";

describe("Legacy Expenses Bulk Status Change Job Unit Tests", () => {
  beforeAll(setup);

  let jobID = "";
  it("should create bulk status change jobs", async () => {
    const api = getAPI();
    const options = {
      httpMethod: "POST",
      url: "/v3.0/expenses/bulkstatuschange",
      body: {
        operationType: "archiveAll",
      },
    };

    const response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);

    expect(response.statusCode).to.equal(200);
    jobID = response.body.ID;
  });

  it("should get bulk status change jobs", async () => {
    const api = getAPI();
    const options = {
      httpMethod: "GET",
      url: "/v3.0/expenses/bulkstatuschange/{jobID}",
      pathParams: { jobID },
    };

    const response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);

    expect(response.statusCode).to.equal(200);
    expect(response.body.ID).to.equal(jobID);
  });
});
