import { beforeAll, describe, expect, it } from "vitest";

import { type IPaginatedResponse } from "@core/common";
import { Expect, GeneralLedger, getAuthToken, Mocks, TestCredentials } from "@core/test-utils";

import OpenAPI from "../swagger.json";
import type { GeneralLedgerAccount } from "../types";
import { glMockData } from "./glData";

const ctx = Mocks.getMockContext({
  service: "test-general-ledgers",
  useLogger: true,
  params: {
    IsIntegrationTest: true,
    OpenAPI,
  },
  overrideEnv: "stage",
});

const environment = ctx.env;

describe("GeneralLedger 3.0", { sequential: true, retry: 2, timeout: 30_000 }, () => {
  let fmToken;

  beforeAll(async () => {
    fmToken = await getAuthToken(ctx, TestCredentials.v3test.FM);
  }, 20_000);

  // Actual tests
  it("should get GL's", async () => {
    const service = new GeneralLedger(environment, "v3.0", fmToken);
    const response = await service.getQuery();
    Expect.axiosSuccess<IPaginatedResponse<GeneralLedgerAccount>>(response);
    const gls = response.data;

    Expect.validContextSchema(gls, ctx, "GeneralLedger");

    for (const entry of gls.items) {
      const response2 = await service.deleteEntry(entry.ID, entry.orgID);
      Expect.axiosNoContent(response2);
    }

    console.log("deletes complete");
  });

  const numberToInsert = 2;
  it("post some GL's", async () => {
    const service = new GeneralLedger(environment, "v3.0", fmToken);
    for (let i = 0; i < numberToInsert; i++) {
      const entry = glMockData[i]!;
      const response = await service.addEntry(entry.name!, entry.code!, entry.orgID);
      Expect.axiosSuccess(response);
    }

    console.log("posts complete");
  });

  // Actual tests
  let foundGLs: IPaginatedResponse<GeneralLedgerAccount> | null = null;
  it("should get newly posted GL's", async () => {
    const service = new GeneralLedger(environment, "v3.0", fmToken);
    const response = await service.getQuery();
    Expect.axiosSuccess<IPaginatedResponse<GeneralLedgerAccount>>(response);
    const gls = response.data;

    Expect.validContextSchema(gls, ctx, "GeneralLedger");
    expect(gls.items).to.have.lengthOf(numberToInsert);

    foundGLs = gls;
  });

  it("delete the GL's", async () => {
    const service = new GeneralLedger(environment, "v3.0", fmToken);
    for (let i = 0; i < numberToInsert; i++) {
      const entry = foundGLs?.items[i];
      Expect.exists(entry);
      const response = await service.deleteEntry(entry.ID, entry.orgID);
      try {
        Expect.axiosNoContent(response);
      } catch (err) {
        console.log({ foundGLs, response, err });
        throw err;
      }
    }

    console.log("deletes complete");
  });

  // Actual tests
  it("should NOT find the newly posted GL's", async () => {
    const service = new GeneralLedger(environment, "v3.0", fmToken);
    for (let i = 0; i < numberToInsert; i++) {
      const entry = foundGLs?.items[i];
      Expect.exists(entry);
      const response = await service.getOne(entry.ID);
      Expect.axiosResponse(response, 404);
    }

    console.log("gets complete");
  });
});
