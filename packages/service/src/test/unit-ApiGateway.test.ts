import { describe, expect, it } from "vitest";

import { ApiResponse, getCtx, loadConfig } from "@core/common";

import * as ApiGateway from "../classes/ApiGateway";
import { getHeaderValue } from "../classes/ApiGateway";

const ctx = getCtx(undefined, undefined, loadConfig(process.env.TSID_ENVIRONMENT));

describe("ApiGateway", () => {
  describe("CORS", () => {
    // We don't need the full ctx, just some mock OpenAPI config.
    const mockCtx = {
      params: {
        OpenAPI: {
          paths: {
            "/cors/{variable}": { POST: true },
            "/v3.0/{proxy+}": { OPTIONS: true },
            "/v3.0/token": { POST: true },
          },
        },
      },
    } as any;
    it("does not inject CORS headers if already present in response", () => {
      const request = {
        httpMethod: "OPTIONS",
        resourcePath: "fake",
        headers: { origin: "http://fake/" },
      } as any;
      const response = {
        headers: { "Access-Control-Allow-Origin": "FAKE" },
      } as any;
      ApiGateway.injectCORSHeaders(response, mockCtx, request);
      expect(response.headers["Access-Control-Allow-Origin"]).to.equal("FAKE");
    });
    it("does not inject CORS headers if request does not exist in API", () => {
      const request = {
        httpMethod: "OPTIONS",
        resourcePath: "fake",
        headers: { origin: "http://fake/" },
      } as any;
      const response = {} as any;
      ApiGateway.injectCORSHeaders(response, mockCtx, request);
      expect(response.headers?.["Access-Control-Allow-Origin"]).to.not.exist;
    });
    it("does not inject CORS headers if request does not include Origin", () => {
      const request = {
        httpMethod: "POST",
        resourcePath: "/v3.0/token",
      } as any;
      const response = {} as any;
      ApiGateway.injectCORSHeaders(response, mockCtx, request);
      expect(response.headers?.["Access-Control-Allow-Origin"]).to.not.exist;
    });
    it("Properly allows/disallows origins", () => {
      const allowedOrigins = [
        // "https://dp7thadc13dfa.cloudfront.net", // dev motherduck
        "https://stage-admin.app-center.com",
        "https://my.app-center.com",
        "https://dev.app-center.com",
        "https://stage.app-center.com",
        "https://f2.app-center.com", // a slot, just for good measure
        "https://cors.app-center.com",
      ];
      for (const origin of allowedOrigins) {
        const request = {
          httpMethod: "OPTIONS",
          resourcePath: "/v3.0/token",
          headers: { origin },
        } as any;
        const response = {} as any;
        ApiGateway.injectCORSHeaders(response, mockCtx, request);
        expect(response.headers["Access-Control-Allow-Origin"]).to.equal(
          origin,
          `${origin} is allowed`,
        );
        expect(response.headers.Vary).to.equal("Origin");
      }
      let request = {
        httpMethod: "OPTIONS",
        resourcePath: "/v3.0/token",
        headers: { origin: "http://fake.com" },
      } as any;
      let response = {} as any;
      ApiGateway.injectCORSHeaders(response, mockCtx, request);
      expect(response.headers["Access-Control-Allow-Origin"]).to.equal(
        "https://my.app-center.com",
        "unknown origin not allowed",
      );
      expect(response.headers.Vary).to.equal("Origin");
      request = {
        httpMethod: "OPTIONS",
        resourcePath: "/v3.0/token",
        headers: {
          origin: "http://my.app-center.com", // note "http" not "https"
        },
      } as any;
      response = {} as any;
      ApiGateway.injectCORSHeaders(response, mockCtx, request);
      expect(response.headers["Access-Control-Allow-Origin"]).to.equal(
        "https://my.app-center.com",
        "http should not be allowed, only https",
      );
      expect(response.headers.Vary).to.equal("Origin");
    });

    it("handles variable query parameter for POST and OPTIONS", () => {
      for (const httpMethod of ["OPTIONS", "POST"]) {
        const request = {
          httpMethod,
          resourcePath: "/cors/{variable}",
          pathParams: {
            variable: "pathVar",
          },
          headers: {
            origin: "https://my.app-center.com",
          },
        } as any;
        const response = {} as any;
        ApiGateway.injectCORSHeaders(response, mockCtx, request);
        expect(response.headers?.["Access-Control-Allow-Origin"]).to.equal(request.headers.origin);
        expect(response.headers.Vary).to.equal("Origin");
        // Regardless of httpMethod, it should allow both OPTIONS and POST
        expect(response.headers?.["Access-Control-Allow-Methods"]).to.equal(
          "OPTIONS,POST",
          `allowed methods should match for ${httpMethod}`,
        );
      }
    });
    it("finds matching POST method for proxy+ OPTIONS request", () => {
      const request = {
        httpMethod: "OPTIONS",
        resourcePath: "/v3.0/{proxy+}",
        pathParams: {
          proxy: "token",
        },
        headers: {
          origin: "https://my.app-center.com",
        },
      } as any;
      const response = {} as any;
      ApiGateway.injectCORSHeaders(response, mockCtx, request);
      expect(response.headers?.["Access-Control-Allow-Origin"]).to.equal(request.headers.origin);
      expect(response.headers.Vary).to.equal("Origin");
      // Regardless of httpMethod, it should allow both OPTIONS and POST
      expect(response.headers?.["Access-Control-Allow-Methods"]).to.equal(
        "OPTIONS,POST",
        "should find both OPTIONS and POST for /v3.0/token",
      );
    });
    it("returns 204 for missing proxy+ OPTIONS request", () => {
      const request = {
        httpMethod: "OPTIONS",
        resourcePath: "/v3.0/{proxy+}",
        pathParams: {
          proxy: "fakeEndpoint",
        },
        headers: {
          origin: "https://my.app-center.com",
        },
      } as any;
      const response = ApiResponse.noContent();
      ApiGateway.injectCORSHeaders(response, mockCtx, request);
      // This test originally checked for 404, but it turns out CORS preflight prefers
      // a 204 for endpoints that don't exist, so it now exists to ensure that injectCORSHeaders
      // does NOT rewrite the response code to a 404.
      expect(response.statusCode).to.equal(204);
      expect(response.headers?.["Access-Control-Allow-Origin"]).to.equal(request.headers.origin);
      expect(response.headers?.Vary).to.equal("Origin");
      // Regardless of httpMethod, it should allow both OPTIONS and POST
      expect(response.headers?.["Access-Control-Allow-Methods"]).to.equal("OPTIONS");
    });
  });

  describe("ProxiedResponse", () => {
    const request = {
      httpMethod: "POST",
      resourcePath: "/v3.0/token",
    } as any;

    it("Should convert empty response to 204", () => {
      const startTime: number = Date.now();
      const response: any = null;
      const proxied = ApiGateway.formatProxiedResponse(startTime, request, response, ctx);
      expect(proxied.statusCode).to.equal(204);
      expect(proxied.body).to.equal(undefined);
    });

    it("Should convert string response to 200", () => {
      const startTime: number = Date.now();
      const response: any = "OK";
      const proxied = ApiGateway.formatProxiedResponse(startTime, request, response, ctx);
      expect(proxied.statusCode).to.equal(200);
      expect(proxied.body).to.equal('"OK"');
    });

    it("Should convert response without body to 204", () => {
      const startTime: number = Date.now();
      const response: any = { statusCode: 201 };
      const proxied = ApiGateway.formatProxiedResponse(startTime, request, response, ctx);
      expect(proxied.statusCode).to.equal(204);
      expect(proxied.body).to.equal(undefined);
    });

    it("Should convert json response to 200", () => {
      const startTime: number = Date.now();
      const response: any = { test: true };
      const proxied = ApiGateway.formatProxiedResponse(startTime, request, response, ctx);
      expect(proxied.statusCode).to.equal(200);
      expect(proxied.body).to.equal('{"test":true}');
    });

    it("Should accept and process error response", () => {
      const startTime: number = Date.now();
      const response: any = { statusCode: 404, errorMessage: "Not found" };
      const proxied = ApiGateway.formatProxiedResponse(startTime, request, response, ctx);
      expect(proxied.statusCode).to.equal(404);
    });

    it("Should accept and process error response", () => {
      const startTime: number = Date.now();
      const response: any = { statusCode: 400, errorMessage: "Bad Request" };
      const proxied = ApiGateway.formatProxiedResponse(startTime, request, response, ctx);
      expect(proxied.statusCode).to.equal(400);
    });

    it("Should accept and process error response", () => {
      const startTime: number = Date.now();
      const response: any = { statusCode: 403, message: "Forbidden" };
      const proxied = ApiGateway.formatProxiedResponse(startTime, request, response, ctx);
      expect(proxied.statusCode).to.equal(500);
    });
  });

  describe("getHeaderValue", () => {
    const headers = { foo: "foo", BAR: "bar" };
    it("getHeaderValue gets undefined for no match", () => {
      const doesNotExist = "DoesNotExist";
      expect(headers[doesNotExist]).toBeUndefined();
      expect(getHeaderValue(headers, doesNotExist.toUpperCase())).toBeUndefined();
    });
    it("getHeaderValue gets correct value for mixed case search", () => {
      expect(getHeaderValue(headers, "Foo")).toEqual(headers.foo);
    });
    it("getHeaderValue gets lower case header for upper case search", () => {
      expect(getHeaderValue(headers, "FOO")).toEqual(headers.foo);
    });
    it("getHeaderValue gets upper case header for lower case search", () => {
      expect(getHeaderValue(headers, "bar")).toEqual(headers.BAR);
    });
  });
});
