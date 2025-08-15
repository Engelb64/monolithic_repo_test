import { beforeAll, describe, expect, it } from "vitest";

import { type IPaginatedResponse, type IUser } from "@core/common";
import { authTestUser, Expect, Flags, TestCredentials, Users } from "@core/test-utils";
import * as Test from "@core/test-utils";

import OpenAPI from "../swagger.json";
import { type IFlag } from "../types/api/Flag";

const environment = "stage";
const ctx = Test.Mocks.getMockContext({
  service: "flags-tests",
  useLogger: true,
  params: { IsIntegrationTest: true, OpenAPI },
  overrideEnv: environment,
});

let fmToken: string;
let fm: IUser;

describe("Flags 3.0", { sequential: true, retry: 2, timeout: 30000 }, () => {
  let customFlagID: string;

  beforeAll(async () => {
    const fmUser = await authTestUser(ctx, TestCredentials.stageCredit.FM);
    fmToken = fmUser.accessToken;

    fm = await Users.getMe(environment, "v3.0", fmToken);
    expect(fm.ID).to.equal(fmUser.userID);
  }, 20_000);

  it("should clear old Flags", async () => {
    const service = new Flags(environment, "v3.0", fmToken);
    const response = await service.getQuery();
    Expect.axiosSuccess<IPaginatedResponse<IFlag>>(response);
    const flags = response.data;
    Expect.validContextSchema(flags, ctx, "Flags");
    for (const entry of flags.items) {
      await service.deleteEntry(entry.ID, fm.orgID);
    }
  });

  // Actual tests
  it("should get default flags", async () => {
    const service = new Flags(environment, "v3.0", fmToken);
    const response = await service.getQuery();
    Expect.axiosSuccess<IPaginatedResponse<IFlag>>(response);
    const flags = response?.data;
    if (flags) {
      Expect.validContextSchema(flags, ctx, "Flags");
      expect(flags.items).to.have.lengthOf(4);
    }
  });

  it("Post a custom flag", async () => {
    const service = new Flags(environment, "v3.0", fmToken);
    const response = await service.addEntry(
      "Custom Flag description",
      "New Custom Flag",
      "delinquentApproval",
      "Custom Group",
      "overdue",
      fm.orgID,
    );
    Expect.axiosSuccess<{ ID: string }>(response);
    Expect.exists(response.data.ID);
    customFlagID = response.data.ID;
  });
  it("should get custom flag", async () => {
    const service = new Flags(environment, "v3.0", fmToken);
    const response = await service.getOne(customFlagID);
    Expect.axiosSuccess<{ ID: string }>(response);
    const flag = response.data;
    Expect.exists(flag?.ID);
    expect(flag.ID).to.equal(customFlagID);
  });
  it("delete the custom flag", async () => {
    const service = new Flags(environment, "v3.0", fmToken);
    const response = await service.deleteEntry(customFlagID, fm.orgID);
    Expect.axiosNoContent(response);
    console.log("delete complete");
  });
  it("should NOT find the custom flag", async () => {
    const service = new Flags(environment, "v3.0", fmToken);
    const response = await service.getOne(customFlagID);
    Expect.axiosResponse(response, 404);
  });
});
