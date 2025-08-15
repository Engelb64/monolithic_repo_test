import { describe, it } from "vitest";

import { EventBus, Expect, getAuthToken, Mocks, TestCredentials } from "@core/test-utils";

const environment = "stage";
const ctx = Mocks.getMockContext({
  service: "event-bus-trigger-tests",
  params: { IsIntegrationTest: true },
  overrideEnv: environment,
});

describe("Event Bus Trigger", { retry: 2 }, () => {
  it(
    "should get the list of event bus topics",
    {
      // This has been skipped for a long time. Even with CR creds, it receives a 403.
      skip: true,
    },
    async () => {
      const token = await getAuthToken(ctx, TestCredentials.CR.CR);
      const eventBus = new EventBus(environment, "v3.0", token);
      const response = await eventBus.getTopics();
      Expect.httpSuccess(response);
      // TODO: add more validations
    },
  );
});
