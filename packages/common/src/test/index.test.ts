import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CenterLogger } from "@core/logger";

import packageJSON from "../../package.json";
import * as Utils from "../classes/Utils";
import { getCtx, loadConfig, type IContext } from "../index";
import lambdaServiceRequest from "./mocks/lambdaServiceRequest";

/**
 * These are unit tests but DO NOT set params.IsUnitTest to true because we need to bypass a check in
 * queryConfig that normally prevents dynamoDB access for config during tests.
 */
const ctx: IContext = getCtx(
  undefined, // use the synthetic user
  new CenterLogger(packageJSON.name, packageJSON.version),
  loadConfig(),
  {
    LambdaServiceRequest: lambdaServiceRequest,
    dbClient: {
      get: vi.fn(() => {
        throw new Error("You forgot to override the ctx.params.dbClient.get() mock!");
      }),
    },
  },
);

const configData = {
  name: "my-db-config",
  data: {
    global: {
      isGlobal: true,
      slotName: "stable",
      constant: "no-override",
    },
    f1: { isGlobal: false, slotName: "f1" },
  },
};

describe("index", () => {
  it("ctx should exist and log something useful", () => {
    ctx.logger.info("ctx intact", { ctx });
    expect(ctx.config).to.exist;
    expect(ctx.config?.region).to.exist;
  });
});

describe("queryConfig", () => {
  beforeEach(() => {
    expect(ctx.params).to.exist;
    vi.spyOn(ctx.params!.dbClient, "get").mockImplementation(
      // @ts-expect-error TS2345
      (_tableName: string, key: { name: string }): Promise<unknown> => {
        if (key.name !== configData.name) {
          throw new Error(`Unexpected config key name: ${key.name}`);
        }
        return Promise.resolve(structuredClone(configData));
      },
    );

    // Ensure someone hasn't altered the test data
    expect(configData.data.global.isGlobal).to.be.true;
    expect(configData.data.f1.isGlobal).to.be.exist.and.be.false;
    expect(configData.data.global.slotName).to.not.equal(configData.data.f1.slotName);
    expect(configData.data.f1.slotName).to.equal("f1");
    expect((configData.data.f1 as unknown as { constant: unknown }).constant).to.not.exist;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("ctx query should get stable config from dynamo", async function () {
    ctx.alias = "stable";
    const value = await ctx.queryConfig?.(`${configData.name}.json`);
    expect(value).to.deep.equal(configData.data.global);
  });

  it("ctx query should fall back to global config when slot is undefined", async function () {
    ctx.alias = undefined;
    const value = await ctx.queryConfig?.(`${configData.name}.json`);
    expect(value).to.deep.equal(configData.data.global);
  });

  it("ctx query should get slot config from dynamo when it exists", async function () {
    ctx.alias = "f1";
    const value = await ctx.queryConfig?.(`${configData.name}.json`);
    expect(value.isGlobal).to.equal(configData.data.f1.isGlobal);
    expect(value.slotName).to.equal(configData.data.f1.slotName);
    expect(value.constant).to.equal(configData.data.global.constant);
  });

  it("ctx query should fall back to global config when slot config doesn't exist", async function () {
    ctx.alias = "non-existent-slot";
    const value = await ctx.queryConfig?.(`${configData.name}.json`);
    expect(value).to.deep.equal(configData.data.global);
  });
});

describe("services", () => {
  // CV3-8915 stable should be default alias
  it("should choose correct default alias", function () {
    ctx.alias = undefined;
    const request = Utils.getLambdaServiceRequest(
      "cards",
      3,
      0,
      "GET",
      "/v3.0/{cardReferenceID}/private",
      ctx,
    );

    expect(request.lambdaFunctionName.includes(":stable")).to.be.true;
  });

  // CV3-8915 stable should be default alias
  it("should choose override alias", function () {
    ctx.alias = "slotX";
    const request = Utils.getLambdaServiceRequest(
      "cards",
      3,
      0,
      "GET",
      "/v3.0/{cardReferenceID}/private",
      ctx,
    );

    expect(!request.lambdaFunctionName.includes(":stable")).to.be.true;
  });

  it.skip("should return error when user is CR and orgID is not provided", async function () {
    ctx.alias = undefined;
    const request = Utils.getLambdaServiceRequest(
      "cards",
      3,
      0,
      "GET",
      "/v3.0/{cardReferenceID}/private",
      ctx,
    );

    request.pathParams = { cardReferenceID: "mockReferenceID" };
    try {
      return (await request.send()) as unknown;
    } catch (err: unknown) {
      expect(err).to.exist;
      expect((err as Record<string, unknown>).statusCode).to.not.exist;
      expect((err as Record<string, unknown>).message).to.equal(
        "orgid parameter is invalid: synthetic",
      );
    }
  });

  it.skip("should return error when user is not CR and orgID is not valid uuid", async function () {
    ctx.user.roles = [];
    const request = Utils.getLambdaServiceRequest(
      "cards",
      3,
      0,
      "GET",
      "/v3.0/{cardReferenceID}/private",
      ctx,
    );

    request.pathParams = { cardReferenceID: "mockReferenceID" };
    try {
      return (await request.send()) as unknown;
    } catch (err: unknown) {
      expect(err).to.exist;
      expect((err as Record<string, unknown>).statusCode).to.not.exist;
      expect((err as Record<string, unknown>).message).to.equal(
        "orgid parameter is invalid: synthetic",
      );
    }
  });

  it("should return error when card not found", async function () {
    ctx.user.orgID = "620c0252-46b7-11ed-b878-0242ac120002";
    const request = Utils.getLambdaServiceRequest(
      "cards",
      3,
      0,
      "GET",
      "/v3.0/{cardReferenceID}/private",
      ctx,
    );

    request.pathParams = { cardReferenceID: "mockReferenceID" };
    try {
      return (await request.send()) as unknown;
    } catch (err: unknown) {
      expect(err).to.exist;
      expect((err as Record<string, unknown>).statusCode).to.equal(404);
      expect((err as Record<string, unknown>).body).to.equal("Not found.");
    }
  });
});
