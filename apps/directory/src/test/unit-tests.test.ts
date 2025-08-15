import { describe, expect, it, vi } from "vitest";

import { Utils } from "@core/common";
import { Mocks } from "@core/test-utils";

import { API } from "../lib/api";

const ctx = Mocks.getMockContext({
  service: "test-directory",
  params: { IsUnitTest: true },
  useLogger: true,
});
const { UnitTestRequest } = Mocks;

const api = new API(ctx);

vi.stubEnv("CID_DB_ENV", "dev");

// FIXME: Tests are failing because they have not been set up for local dynamoDB and/or try to interact with a live non-test database.
describe.skip("Directory Unit Tests", function () {
  it("should find a user who exists", async function () {
    //Add the user to the DEV environment.
    const user = {
      ID: Utils.newID(),
      emailAddress: "isla@hollywood.com",
      firstName: "Isla",
      lastName: "Fisher",
      loginID: "isla@hollywood.com",
      orgID: Utils.newID(),
    };
    //await addMockSnapshot(user);

    //Now do the lookup.
    const request: any = {
      httpMethod: "GET",
      url: "/v3.0/user",
      queryParams: { email: user.emailAddress },
    };
    const response = await UnitTestRequest.callAPI(api, request, ctx);
    expect(response.statusCode).to.equal(200);
    expect(response.body.firstName).to.equal(user.firstName);
    expect(response.body.lastName).to.equal(user.lastName);
  });

  it("should not find a user who doesn't exist", async function () {
    const response = await UnitTestRequest.callAPI(
      api,
      {
        httpMethod: "GET",
        url: "/v3.0/user",
        queryParams: { email: "nonexistent@company.com" },
      },
      ctx,
    );
    expect(response.statusCode).to.equal(404);
  });
});
