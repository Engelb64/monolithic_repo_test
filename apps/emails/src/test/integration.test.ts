import { beforeAll, describe, expect, it } from "vitest";

import { getAuthToken, TestCredentials } from "@core/test-utils";
import * as Test from "@core/test-utils";

const environment = "stage";
const testTimeout = 30_000;
const ctx = Test.Mocks.getMockContext({
  service: "emails-tests",
  params: {
    IsIntegrationTest: true,
  },
  overrideEnv: environment,
});

describe("Emails 3.0", { timeout: testTimeout, retry: 2 }, () => {
  let fmToken: string;
  let spToken: string;

  beforeAll(async () => {
    const results = await Promise.allSettled([
      getAuthToken(ctx, TestCredentials.v3test.FM),
      getAuthToken(ctx, TestCredentials.v3test.SP3),
    ]);

    [fmToken = "", spToken = ""] = results.map((res) => {
      if (res.status === "fulfilled") return res.value;
      console.log(res);
      return "";
    });
  }, testTimeout);

  it(
    "should return error when called by SP",
    {
      // Why have we been skipping this? Can we just fix the test? Is HTTP 202 correct now?
      skip: true,
    },
    async () => {
      const request = {
        method: "POST",
        url: "/emails/v3.0/reminders/expenses/delinquent",
        data: { customMessage: "Integration Test" },
        dryRun: true,
      };

      const response = await Test.callAPI(environment, spToken, request);
      expect(response?.status).to.equal(403); // currently returns 202
    },
  );

  it("should send unsubmitted expenses reminders when called by FM", async () => {
    const request = {
      method: "POST",
      url: "/emails/v3.0/reminders/expenses/unsubmitted",
      data: { customMessage: "Integration Test" },
      dryRun: true, // no spam please, we're British
    };

    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(202);
  });

  it("should send delinquent expenses reminders when called by FM", async () => {
    const request = {
      method: "POST",
      url: "/emails/v3.0/reminders/expenses/delinquent",
      data: { customMessage: "Integration Test" },
      dryRun: true, // no spam please, we're British
    };

    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(202);
  });

  it("should send unsubmitted expenses reminders when called by FM with passed searchBarFilter", async () => {
    const request = {
      method: "POST",
      url: "/emails/v3.0/reminders/expenses/unsubmitted?searchbarfilter=userFullName[contains]:jason;postedDateTime[range]:2022-02-01T00:00:00-08:00,2022-04-30T23:59:59-07:00;amount[range]:100,10000",
      data: { customMessage: "Integration Test" },
      dryRun: true, // no spam please, we're British
    };

    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(202);
  });

  it("should send delinquent expenses reminders when called by FM with passed searchBarFilter", async () => {
    const request = {
      method: "POST",
      url: "/emails/v3.0/reminders/expenses/delinquent?searchbarfilter=userFullName[contains]:jason;postedDateTime[range]:2022-02-01T00:00:00-08:00,2022-04-30T23:59:59-07:00;amount[range]:100,10000",
      data: { customMessage: "Integration Test" },
      dryRun: true, // no spam please, we're British
    };

    const response = await Test.callAPI(environment, fmToken, request);
    expect(response?.status).to.equal(202);
  });
});
