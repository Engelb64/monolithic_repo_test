import { describe, vi, beforeEach as vitestBeforeEach, it as vitestIt } from "vitest";

import { authTestUser, getCredentialsConfig, TestCredentials } from "../Credentials";
import { Expect } from "../Expect";
import { getMockContext } from "../Mocks";
import { OAuth } from "../OAuth";
import type { BaseTestContext } from "../Types";

/** Override vitest's `it` to make tests less verbose */
export const it = vitestIt<BaseTestContext>;

/** Override vitest's `beforeEach` to make tests less verbose */
export const beforeEach = vitestBeforeEach<BaseTestContext>;

describe("test-utils integration", { timeout: 15_000, retry: 2 }, () => {
  beforeEach((context) => {
    context.ctx = getMockContext({
      service: "test-utils",
      useLogger: false,
      params: { IsIntegrationTest: true },
      overrideEnv: "stage",
    });

    return () => {
      vi.restoreAllMocks();
    };
  }, 15_000);

  it("credentials config is valid", async ({ ctx }) => {
    // Mocking static methods is a pain...
    // eslint-disable-next-line @typescript-eslint/unbound-method
    const getTokenBackup = OAuth.getToken;
    OAuth.getToken = vi.fn().mockResolvedValue({
      access_token: "accessToken",
      refresh_token: "refreshToken",
      expires_in: 0,
      token_type: "Bearer",
    });

    try {
      // First, ensure that all TestCredentials exist in the config
      const credNames = new Set<string>();
      for (const [_testGroup, credentialGroup] of Object.entries(TestCredentials)) {
        for (const [_friendlyName, credentialName] of Object.entries(credentialGroup)) {
          console.log(_testGroup, _friendlyName, credentialName);
          const credentials = await authTestUser(ctx, credentialName);
          Expect.exists(credentials, `credentials for ${credentialName}`);
          credNames.add(credentialName);
        }
      }
      // Next, verify that there aren't any leftover credentials. We don't want this to trigger a failure
      // because it would cause in-progress cleanup branches to break, but at least report it to the console.
      const credentials = await getCredentialsConfig(ctx);
      for (const credentialName of Object.keys(credentials)) {
        if (!credNames.has(credentialName)) {
          console.error(`!!!!! UNUSED CREDENTIAL IN TEST CONFIG FILE: ${credentialName} !!!!!`);
        }
      }
    } finally {
      OAuth.getToken = getTokenBackup;
    }
  });
});
