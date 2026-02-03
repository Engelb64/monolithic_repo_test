import { S3 } from "aws-sdk";
import _ from "lodash";
import { beforeAll, describe, expect, it } from "vitest";

import type { IMerchant } from "@core/center-sdk";
import { Utils, type IPaginatedResponse, type IUserExternal } from "@core/common";
import * as Test from "@core/test-utils";
import { Expect, Merchants, Mocks, TestCredentials } from "@core/test-utils";

import swagger from "../swagger.json";

const ctx = Mocks.getMockContext({
  service: "merchant-tests",
  overrideEnv: "stage",
  params: {
    IsIntegrationTest: true,
    OpenAPI: swagger,
    S3,
  },
  useLogger: true,
});
const environment = ctx.env;

describe("Mongo Merchants Integration Tests", { retry: 3, timeout: 200_000 }, () => {
  let fmToken: string;
  let fm: IUserExternal;

  beforeAll(
    async () => {
      const fmTestUser = await Test.authTestUser(ctx, TestCredentials.v3test.FM);
      fmToken = fmTestUser.accessToken;

      // load the FM user
      fm = await Test.Users.getMe(environment, "v3.0", fmToken);
      expect(fm.ID).to.exist;
    },
    // Long timeout to account for lambda cold starts
    30_000,
  );

  it("should find Chick-fil-a", async () => {
    const query = {
      transID: "580038703688708",
      merchantCategoryCode: "5814",
      merchantCode: "406121",
      state: "TX",
      zipCode: "77081",
      nameAndLocation: "CHICK-FIL-A #03283 HOUSTON TX",
    };
    const response = await Merchants.asyncPostQuery(
      environment,
      "v3.0",
      query,
      fmToken,
      "limit=3&create_if_not_found=true",
    );
    Expect.axiosSuccess<IPaginatedResponse<IMerchant>>(response);

    const [firstMerchant] = response.data.items;
    Expect.exists(firstMerchant);
    expect(firstMerchant.name.toLowerCase().includes("chick")).to.be.true;
  });

  it("should find Uber", async () => {
    const uberQuery = {
      merchantCode: "445197950998",
      nameAndLocation: "UBER   * PENDING       SAN FRANCISCO CA",
      zipCode: "94105",
      merchantCategoryCode: "4121",
      state: "CA",
    };
    const response = await Merchants.asyncPostQuery(
      environment,
      "v3.0",
      uberQuery,
      fmToken,
      "limit=3&create_if_not_found=true",
    );
    Expect.axiosSuccess<IPaginatedResponse<IMerchant>>(response);

    const [firstMerchant] = response.data.items;
    Expect.exists(firstMerchant);
    expect(firstMerchant.name.toLowerCase().includes("uber")).to.be.true;
  });

  it("should find Doordash", async () => {
    const doordashQuery = {
      transID: "580009674137541",
      merchantCategoryCode: "5812",
      merchantCode: null,
      state: "CA",
      zipCode: "941030000",
      nameAndLocation: "DOORDASH*YAFO KITCHEN  +16506819470  CA",
    };

    const response = await Merchants.asyncPostQuery(
      environment,
      "v3.0",
      doordashQuery,
      fmToken,
      "limit=3&create_if_not_found=true",
    );
    Expect.axiosSuccess<IPaginatedResponse<IMerchant>>(response);

    const [firstMerchant] = response.data.items;
    Expect.exists(firstMerchant);
    expect(firstMerchant.name.toLowerCase().includes("doordash")).to.be.true;
  });

  it("expenses new merchant query", async () => {
    const expensesQuery = {
      transID: "469305732023474",
      merchantCategoryCode: "7338",
      merchantCode: null,
      state: "WA",
      zipCode: "98004",
      nameAndLocation: "FEDEX OFFIC79800007989",
    };
    const response = await Merchants.asyncPostQuery(
      environment,
      "v3.0",
      expensesQuery,
      fmToken,
      "limit=1&create_if_not_found=true",
    );
    Expect.axiosSuccess<IPaginatedResponse<IMerchant>>(response);

    const merchants = response.data.items;
    expect(merchants.length > 0).to.be.true;

    const [firstMerchant] = merchants;
    Expect.exists(firstMerchant);
    expect(firstMerchant.name.toLowerCase().includes("fedex")).to.be.true;
  });

  it("should find Uber Eats", async () => {
    const uberQuery = {
      merchantCode: "445197950998",
      nameAndLocation: "UBER   *EATS           SAN FRANCISCO CA",
      merchantCategoryCode: "5812",
      state: "CA",
    };
    const response = await Merchants.asyncPostQuery(
      environment,
      "v3.0",
      uberQuery,
      fmToken,
      "limit=1&create_if_not_found=true",
    );
    Expect.axiosSuccess<IPaginatedResponse<IMerchant>>(response);

    const [firstMerchant] = response.data.items;
    Expect.exists(firstMerchant);
    expect(firstMerchant.name.toLowerCase().includes("uber eats")).to.be.true;
  });

  it("should find GITHUB instead of OPENTABLE", async () => {
    const merchantQuery = {
      merchantCode: "445120538993",
      nameAndLocation: "GITHUB                 SAN FRANCISCO CA",
      merchantCategoryCode: "7372",
      state: "CA",
    };
    const response = await Merchants.asyncPostQuery(
      environment,
      "v3.0",
      merchantQuery,
      fmToken,
      "limit=1&create_if_not_found=true",
    );
    Expect.axiosSuccess<IPaginatedResponse<IMerchant>>(response);

    const merchants = response.data.items;
    expect(merchants.length > 0).to.be.true;
    const [firstMerchant] = merchants;
    Expect.exists(firstMerchant);
    expect(firstMerchant.name.toLowerCase().includes("github")).to.be.true;
  });

  it("should find McDonalds even with null state", async () => {
    const mcQuery = {
      nameAndLocation: "MCDONALD'S",
      city: null,
      state: null,
      zipCode: null,
      merchantCategoryCode: "5814",
    };
    const response = await Merchants.asyncPostQuery(
      environment,
      "v3.0",
      mcQuery,
      fmToken,
      "limit=3&create_if_not_found=true",
    );
    Expect.axiosSuccess<IPaginatedResponse<IMerchant>>(response);

    const [firstMerchant] = response.data.items;
    Expect.exists(firstMerchant);
    expect(firstMerchant.name.toLowerCase().includes("mcdonald")).to.be.true;
  });

  it("should run a search query and return empty results", async () => {
    const mcQuery = {
      nameAndLocation: "ThisMerchantNameShouldNotExistInTheStagingDatabase",
    };
    const response = await Merchants.asyncPostQuery(
      environment,
      "v3.0",
      mcQuery,
      fmToken,
      "limit=3",
    );
    Expect.axiosSuccess<IPaginatedResponse<IMerchant>>(response);

    const merchants = response.data.items;
    expect(_.isEmpty(merchants)).to.be.true;
  });

  it("should synthesize a new merchant if not found", async () => {
    const query = {
      nameAndLocation: Utils.newID(),
      city: null,
      state: null,
      zipCode: null,
      merchantCategoryCode: "9999",
    };
    const response = await Merchants.asyncPostQuery(
      environment,
      "v3.0",
      query,
      fmToken,
      "limit=3&create_if_not_found=true",
    );
    Expect.axiosSuccess<IPaginatedResponse<IMerchant>>(response);

    const [firstMerchant] = response.data.items;
    Expect.exists(firstMerchant?.ID);
    expect(query.nameAndLocation.toLowerCase().includes(firstMerchant.name.toLowerCase())).to.be
      .true;
  });
});
