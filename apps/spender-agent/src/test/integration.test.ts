import { describe, expect, it } from "vitest";

import type { AxiosRequestConfig } from "@core/common";
import { callAPI, Expect, getAuthToken, Mocks, TestCredentials } from "@core/test-utils";

const environment = "stage";
const ctx = Mocks.getMockContext({
  service: "spender-agent-tests",
  useLogger: true,
  params: { IsIntegrationTest: true },
  overrideEnv: environment,
});

describe("Spender Agent Service Integration Tests", { retry: 2, timeout: 30_000 }, () => {
  it("should succeed", async () => {
    const token = await getAuthToken(ctx, TestCredentials.v3test.SP3);

    const options: AxiosRequestConfig = {
      method: "POST",
      url: "/spender-agent/v3.0/spend-data",
      headers: {
        Authorization: `bearer ${token}`,
        Accept: "application/json",
      },
      data: {
        isSplit: false,
        metadata: "test metadata",
        URIs: [
          "https://cid-dev-receipts-9915f5a4-f0c7-4fc6-885d-d6f48db6bb1e.s3.us-west-2.amazonaws.com/414fe9e1-eda7-444d-9bc0-12df3cba6c49/5bce8b935c2fd80b15282fda/unexpensed/52ad5f7a-cd1f-45e2-8b46-1c2a7bc31f31.jpg",
        ],
      },
    };

    const response = await callAPI<{ ID: string }>(environment, token, options);

    Expect.axiosSuccess(response);
    expect(response!.data.ID).to.exist;
  });
});
