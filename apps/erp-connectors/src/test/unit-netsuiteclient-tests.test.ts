import { afterEach, describe, expect, it, vi } from "vitest";

import { type IContext } from "@core/common";
import { Mocks } from "@core/test-utils";
import { MockHttpClient } from "@core/test-utils/src/Mocks/HttpClient";

import { NetsuiteClient } from "../lib/clients/NetsuiteClient";
import { AuthError } from "../lib/connectors/errors/AuthError";
import { PermissionError } from "../lib/connectors/errors/PermissionError";

const ctx: IContext = Mocks.getMockContext({
  service: "erp-connectors-tests",
  useLogger: true,
  params: {
    IsUnitTest: true,
    httpClient: new MockHttpClient(),
  },
});
ctx.user.orgID = "MOCK_ORG";
ctx.user.ID = "MOCK_USER_ID";
ctx.user.loginID = "test@unit-test.domain";
ctx.user.firstName = "Unit";
ctx.user.lastName = "Test";

describe("NetSuiteClient", () => {
  describe("constructor", () => {
    it("should setup correct properties", () => {
      const client = new NetsuiteClient({
        account: "1234567",
        consumerkey: "consumerkey",
        consumersecret: "consumersecret",
        tokenid: "tokenid",
        tokensecret: "tokensecret",
      });

      const setupValues = Object.assign({}, client) as unknown as Record<string, unknown>;

      expect(setupValues.account).to.equal("1234567");
      expect(setupValues.consumerKey).to.equal("consumerkey");
      expect(setupValues.consumerSecret).to.equal("consumersecret");
      expect(setupValues.token).to.equal("tokenid");
      expect(setupValues.tokenSecret).to.equal("tokensecret");
    });
  });

  describe("callAPI()", () => {
    const client = new NetsuiteClient({
      account: "1234567",
      consumerkey: "consumerkey",
      consumersecret: "consumersecret",
      tokenid: "tokenid",
      tokensecret: "tokensecret",
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("should return auth error when get auth error code", async () => {
      vi.spyOn(ctx.params!.httpClient!, "request").mockResolvedValue({
        data: new AuthError(),
      });

      try {
        await client.callAPI(ctx, {
          method: "GET",
          url: "https://fakeurl.com",
        });
      } catch (err) {
        expect(err).to.exist;
        expect(err instanceof AuthError).to.equal(true);
      }
    });

    it("should return permission error when get permission error code", async () => {
      vi.spyOn(ctx.params!.httpClient!, "request").mockResolvedValue({
        data: new PermissionError(),
      });

      try {
        await client.callAPI(ctx, {
          method: "GET",
          url: "https://fakeurl.com",
        });
      } catch (err) {
        expect(err).to.exist;
        expect(err instanceof PermissionError).to.equal(true);
      }
    });

    it("should return regular error when get unknown error code", async () => {
      const errorMessage = "Some unexpected error";
      vi.spyOn(ctx.params!.httpClient!, "request").mockImplementation(() => {
        throw new Error(errorMessage);
      });

      try {
        await client.callAPI(ctx, {
          method: "GET",
          url: "https://fakeurl.com",
        });
      } catch (err) {
        expect(err).to.exist;
        // @ts-expect-error TS18046
        expect(err.message).to.equal(errorMessage);
        expect(err instanceof Error).to.equal(true);
      }
    });
  });
});
