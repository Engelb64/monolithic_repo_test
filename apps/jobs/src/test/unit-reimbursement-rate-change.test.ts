import { beforeAll, describe, expect, it } from "vitest";

import { Mocks } from "@core/test-utils";

import { ctx, getAPI, sendSNSMessage, setup } from "./setup-unit-tests";

describe("Unit Test for reimbursementRateChange", () => {
  beforeAll(setup);
  it("should invoke next operation after job update SNS message", async () => {
    const message = {
      timeStamp: "2019-01-05T00:34:47.886Z",
      entityType: "forms",
      eventType: "activate",
      key: "UNIQUNITTESTORG",
      formID: "UNITTESTFORMID",
    };

    await sendSNSMessage(message, "eventbus-form-activate");

    const api = getAPI();
    const options = {
      httpMethod: "GET",
      url: "/v3.0",
      queryParams: {
        operationtype: "reimbursementRateChange",
      },
    };

    const response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);
    expect(response.statusCode).to.equal(200);
  });
});
