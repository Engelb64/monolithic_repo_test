import { beforeAll, describe, expect, it } from "vitest";

import * as Test from "@core/test-utils";
import { authTestUser, TestCredentials } from "@core/test-utils";
import type { TTestAuth } from "@core/test-utils/src/Credentials";

const environment = "stage";
const ctx = Test.Mocks.getMockContext({
  service: "directory-tests",
  useLogger: true,
  params: { IsIntegrationTest: true },
  overrideEnv: environment,
});

describe("Directory Integration Tests", { timeout: 20_000, retry: 2 }, () => {
  let crUser: TTestAuth;

  beforeAll(async () => {
    expect(environment).to.equal("stage");
    crUser = await authTestUser(ctx, TestCredentials.CR.CR);
  }, 30000);

  describe("GET /directory/v3.0/user?email={emailAddress}", () => {
    it("should return 404 when a user with the specified email address does not exist", async () => {
      const response = await findUser(environment, crUser.accessToken, "user@doesnot.exist");
      expect(response?.status).to.equal(404);
    });

    it("should return 200 when a user with the specified email address exists", async () => {
      const response = await findUser(environment, crUser.accessToken, crUser.loginID);
      expect(response?.status).to.equal(200);
      expect(response?.data).toHaveLength(1);
      expect(response?.data[0].firstName).to.equal("Center");
      expect(response?.data[0].lastName).to.equal("Root");
      expect(response?.data[0].env).to.equal(environment);
    });

    it("should return the user info regardless of the character case", async () => {
      //Test with lower case email address
      let response = await findUser(environment, crUser.accessToken, crUser.loginID);
      expect(response?.status, "lower case should be found").to.equal(200);
      expect(response?.data).toHaveLength(1);
      expect(response?.data[0].firstName).to.equal("Center");
      expect(response?.data[0].lastName).to.equal("Root");
      expect(response?.data[0].env).to.equal(environment);

      //Test with same email address, but upper.
      response = await findUser(environment, crUser.accessToken, crUser.loginID.toUpperCase());
      expect(response?.status, "capitalized should be found").to.equal(200);
      expect(response?.data).toHaveLength(1);
      expect(response?.data[0].firstName).to.equal("Center");
      expect(response?.data[0].lastName).to.equal("Root");
      expect(response?.data[0].env).to.equal(environment);
    });
  });
});

async function findUser(env, token, emailAddress) {
  const options = {
    method: "GET",
    url: `/directory/v3.0/user?email=${emailAddress}`,
    headers: {
      Authorization: `bearer ${token}`,
      Accept: "application/json",
    },
  };

  return await Test.callAPI(env, token, options);
}
