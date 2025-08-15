import _ from "lodash";
import { describe, it, vi } from "vitest";

import { Expect, getAuthToken, Mocks, Notifications, TestCredentials } from "@core/test-utils";

import swagger from "../swagger.json";

// TODO at the moment integration tests can ONLY work with staging. Remove or rewrite this after integration testing refactoring
const environment = "stage";
vi.stubEnv("TSID_ENVIRONMENT", environment);

const ctx = Mocks.getMockContext({
  service: "notifications-integration-tests",
  useLogger: true,
  params: { IsIntegrationTest: true },
  overrideEnv: environment,
});

describe("Notifications 3.0", { timeout: 20_000, retry: 2 }, () => {
  it("should get any notifications for FM", async () => {
    const token = await getAuthToken(ctx, TestCredentials.v3test.FM);

    const notifications = new Notifications(environment, "v3.0", token);
    const options = {
      method: "GET",
      url: String(notifications.resourceURI),
      headers: {
        Authorization: `Bearer ${notifications.accessToken}`,
      },
    };

    const response = await notifications.sendRequest(options);
    Expect.axiosSuccess(response);
    Expect.validSchema(response.data, swagger.definitions, "PaginatedPushNotifications");
  });

  it("should get any notifications for spender", async () => {
    const token = await getAuthToken(ctx, TestCredentials.v3test.SP3);

    const notifications = new Notifications(environment, "v3.0", token);
    const options = {
      method: "GET",
      url: String(notifications.resourceURI),
      headers: {
        Authorization: `Bearer ${notifications.accessToken}`,
      },
    };

    const response = await notifications.sendRequest(options);
    Expect.axiosSuccess(response);
    Expect.validSchema(response.data, swagger.definitions, "PaginatedPushNotifications");
  });
});
