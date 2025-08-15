import { describe, expect, beforeEach as vitestBeforeEach, it as vitestIt } from "vitest";

import {
  parseMerchantNameAndLocation,
  type IMerchant,
  type TPostMerchantQuery,
} from "@core/center-sdk";
import { RoleCode } from "@core/common";
import { fake } from "@core/fake-data";
import { Expect } from "@core/test-utils";

import { DEFAULT_SIZE_LIMIT, MongoMerchant } from "../MongoMerchant";
import { setup, type MerchantTestContext } from "./setup-unit-tests";

type LocalTestContext = {
  searchableMerchants: number;
  testMerchant: IMerchant;
  totalMerchants: number;
} & MerchantTestContext;

const it = vitestIt<LocalTestContext>;
const beforeEach = vitestBeforeEach<LocalTestContext>;

describe("Merchant API Tests", () => {
  beforeEach(async (context) => {
    const runAfter = await setup(context, { withMongo: true });

    context.totalMerchants = 0;
    context.searchableMerchants = 0;

    context.mongoMerchant = new MongoMerchant(context.ctx);

    // Ensure we have at least one known curated merchant
    context.testMerchant = {
      ...fake.merchant.merchant({
        name: `TEST_MERCHANT ${fake.company.name()}`,
        mcc: fake.merchant.mcc(),
        keywords: ["testKeyword"],
        searchable: true,
      }),
      ID: fake.cid.ID(),
    };
    const checktestMerchant = await context.mongoMerchant.createMerchantIfMissing(
      context.testMerchant,
    );
    expect(checktestMerchant.ID).toBe(context.testMerchant.ID);
    expect(checktestMerchant.searchable).toBe(true);
    context.searchableMerchants++;
    context.totalMerchants++;

    // Create large batch of at least DEFAULT_SIZE_LIMIT so we can test limits, too.
    const work: Promise<unknown>[] = [];
    const extrasToCreate = 2;
    for (let i = 0; i < DEFAULT_SIZE_LIMIT + extrasToCreate; i++) {
      const searchable = fake.datatype.boolean();
      const name = `${fake.company.name()} ${i + 1}`; // make sure names are truly unique
      work.push(
        context.mongoMerchant.createMerchantIfMissing(
          fake.merchant.merchant({ name, mcc: fake.merchant.mcc(), searchable }),
        ),
      );
      context.totalMerchants++;
      if (searchable) {
        context.searchableMerchants++;
      }
    }
    await Promise.all(work);

    // Sanity check
    expect(context.totalMerchants).toBe(DEFAULT_SIZE_LIMIT + extrasToCreate + 1);

    // some tests use search_all=true, which is only accessible to CR
    context.ctx.user.roles.push(RoleCode.CR);

    return runAfter;
  });

  it("should create merchant with i2c search format", async ({ merchantsApi }) => {
    const nameAndLocation = `I2C_TEST_MERCHANT ${fake.company.name()}`;
    const response = await merchantsApi.search({
      body: {
        transID: fake.cid.ID(),
        merchantCategoryCode: fake.merchant.mcc(),
        merchantCode: fake.helpers.replaceSymbols("#######"),
        state: fake.location.state({ abbreviated: true }),
        zipCode: fake.location.zipCode(),
        nameAndLocation,
      },
      expectedStatusCode: 200,
      queryParams: { create_if_not_found: "true" },
    });
    expect(response.body?.items).to.have.lengthOf(1);
    expect(response.body?.items[0]?.name).toBe(parseMerchantNameAndLocation(nameAndLocation).name);
  });

  it("should return only searchable merchants by default", async ({
    merchantsApi,
    searchableMerchants,
  }) => {
    const res = await merchantsApi.getAll({
      expectedStatusCode: 200,
    });

    Expect.paginatedResponse(res);
    expect(res.body.items).to.have.lengthOf(searchableMerchants);
    const merchant = res.body.items[0]!;
    Expect.exists(merchant.name);
    Expect.exists(merchant.friendlyName, "deprecated friendlyName is still populated");
  });

  it("should return all merchants", async ({ merchantsApi, totalMerchants }) => {
    const res = await merchantsApi.getAll({
      expectedStatusCode: 200,
      limit: totalMerchants * 2,
      searchAll: true,
    });

    Expect.paginatedResponse(res);
    expect(res.body.items, "should find all merchants in the test data").to.have.lengthOf(
      totalMerchants,
    );
    const merchant = res.body.items[0]!;
    Expect.exists(merchant.name);
    Expect.exists(merchant.friendlyName, "deprecated friendlyName is still populated");
  });

  it("should return all merchants if limit is -1", async ({ merchantsApi, totalMerchants }) => {
    const res = await merchantsApi.getAll({
      expectedStatusCode: 200,
      searchAll: true,
      limit: -1,
    });

    Expect.paginatedResponse(res);
    Expect.exists(res.body);
    expect(res.body.pagination.limit).toBe(-1);
    expect(res.body.items.length, "should find all merchants in the test data").toBe(
      totalMerchants,
    );
    expect(res.body.items).to.have.length.greaterThan(DEFAULT_SIZE_LIMIT);

    const merchant = res.body.items[0]!;
    Expect.exists(merchant.name);
    Expect.exists(merchant.friendlyName, "deprecated friendlyName is still populated");
  });

  it("should return 1 merchant", async ({ merchantsApi }) => {
    const res = await merchantsApi.getAll({ limit: 1, expectedStatusCode: 200 });
    Expect.paginatedResponse(res);
    expect(res.body.items.length).to.equal(1);
  });

  it("should be able to paginate between merchants", async ({ merchantsApi }) => {
    const limit = 5;
    expect(limit).toBeLessThan(DEFAULT_SIZE_LIMIT);

    const res = await merchantsApi.getAll({ limit, searchAll: true, expectedStatusCode: 200 });

    Expect.paginatedResponse(res);
    Expect.exists(res.body.pagination.offset);
    expect(res.body.items).to.have.lengthOf(limit);

    const res1 = await merchantsApi.getAll({
      limit,
      offset: res.body.pagination.offset,
      searchAll: true,
      expectedStatusCode: 200,
    });

    Expect.paginatedResponse(res1);
    expect(res1.body.items.length).to.equal(5);
    expect(res.body.items[0]).to.not.deep.equal(res1.body.items[0]);
  });

  it("should return merchant by keywords", async ({ merchantsApi, testMerchant }) => {
    const res = await merchantsApi.getAll({
      expectedStatusCode: 200,
      keywords: [testMerchant.keywords[0]!.toUpperCase()],
      searchAll: true,
    });

    Expect.paginatedResponse(res);
    expect(res.body.items).to.have.lengthOf(1);
    expect(res.body.items[0]!.ID).to.equal(testMerchant.ID);
  });

  it("should return merchant by uppercase prefix", async ({ merchantsApi, testMerchant }) => {
    Expect.exists(testMerchant);
    const res = await merchantsApi.getAll({
      prefix: testMerchant.name.slice(0, 5).toUpperCase(),
      searchAll: true,
      expectedStatusCode: 200,
    });

    Expect.paginatedResponse(res);
    expect(res.body.items.length).to.equal(1);
  });

  it("should return merchant by lowercase prefix", async ({ merchantsApi, testMerchant }) => {
    Expect.exists(testMerchant);
    const res = await merchantsApi.getAll({
      prefix: testMerchant.name.slice(0, 5).toLowerCase(),
      searchAll: true,
      expectedStatusCode: 200,
    });

    Expect.paginatedResponse(res);
    expect(res.body.items.length).to.equal(1);
  });

  it("should return merchants with a given mcc", async ({ merchantsApi, testMerchant }) => {
    Expect.exists(testMerchant.mcc, "testMerchant test data should have an MCC");
    const res = await merchantsApi.getAll({
      limit: -1,
      mcc: testMerchant.mcc,
      searchAll: true,
      expectedStatusCode: 200,
    });

    Expect.exists(res.body?.items?.[0]);
    expect(res.body.items[0].mcc).to.equal(testMerchant.mcc);
    Expect.paginatedResponse(res);
  });

  it("should return merchant by ID", async ({ merchantsApi, testMerchant }) => {
    Expect.exists(testMerchant);
    const res = await merchantsApi.getByID(testMerchant.ID, 200);
    Expect.exists(res.body);
    expect(res.body.ID).to.equal(testMerchant.ID);
  });

  it("should return not found for selected vendor", async ({ merchantsApi }) => {
    const res = await merchantsApi.getByID("123467", 404);
    expect(res.body?.ID).to.be.undefined;
  });

  it("query should reject malformed match query", async ({ merchantsApi }) => {
    const body = {
      field: "value",
    };
    await merchantsApi.search({
      body: body as unknown as TPostMerchantQuery,
      expectedStatusCode: 400,
    });
  });

  it("query should be legal but match zero merchants", async ({ merchantsApi }) => {
    const body = {
      nameAndLocation: "ThisMerchantNameDoesNotExist",
    };

    const res = await merchantsApi.search({ body, expectedStatusCode: 200 });
    expect(res.body?.items).to.be.empty;
  });

  it("query should succeed with nulls for some args", async ({ merchantsApi }) => {
    const body = {
      nameAndLocation: "MCDONALD'S F10956      BELLINGHAM    WA",
      city: undefined,
      state: undefined,
      zipCode: undefined,
      merchantCategoryCode: "5814",
    };
    await merchantsApi.search({ body, expectedStatusCode: 200 });
  });

  it("should create merchant for OOP expense and get the same ID next time (upsert).", async ({
    merchantsApi,
  }) => {
    const testMerchantName = "Southwest";

    let res = await merchantsApi.create({
      body: {
        merchantName: testMerchantName,
      },
      expectedStatusCode: 200,
    });

    const merchantID = res.body;

    res = await merchantsApi.create({
      body: {
        merchantName: testMerchantName,
      },
      expectedStatusCode: 200,
    });

    expect(res.body, "should get the ID of previously created merchant").to.equal(merchantID);

    res = await merchantsApi.create({
      body: {
        merchantName: testMerchantName.toLowerCase(),
      },
      expectedStatusCode: 200,
    });

    expect(res.body, "lowercase should get the ID of previously created merchant").to.equal(
      merchantID,
    );

    res = await merchantsApi.create({
      body: {
        merchantName: testMerchantName.toUpperCase(),
      },
      expectedStatusCode: 200,
    });

    expect(res.body, "UPPERCASE should get the ID of previously created merchant").to.equal(
      merchantID,
    );
  });

  it("should create merchant for OOP expense and find the merchant by ID and name", async ({
    merchantsApi,
  }) => {
    const testMerchantName = fake.company.name();

    let merchantResponse = await merchantsApi.create({
      body: {
        merchantName: testMerchantName,
      },
      expectedStatusCode: 200,
    });
    const merchantID = merchantResponse.body;
    merchantResponse = await merchantsApi.getByID(merchantID, 200);

    let merchant = merchantResponse.body;
    Expect.exists(merchant);

    expect(merchant.name).to.equal(testMerchantName);
    expect(merchant.friendlyName, "deprecated friendlyName is still populated").to.equal(
      testMerchantName,
    );
    expect(merchant.ID).to.equal(merchantID);

    const searchResponse = await merchantsApi.search({
      body: {
        nameAndLocation: testMerchantName,
        searchOrgMerchants: true,
      },
      expectedStatusCode: 200,
    });

    Expect.exists(searchResponse?.body?.pagination);
    expect(searchResponse.body.pagination.totalItems).toBe(1);

    merchant = searchResponse.body.items.find((item) => item.name === testMerchantName);
    Expect.exists(merchant);
    expect(merchant.ID).to.equal(merchantID);
  });

  //   it("should update merchant logo", () => {
  //     const merchantLogoUpdateClient = ctx.params!.MerchantLogoUpdateClient as MockSQSClient;
  //     expect(merchantLogoUpdateClient.queuedRecords.length > 0).toBeTruthy();
  //   });
});
