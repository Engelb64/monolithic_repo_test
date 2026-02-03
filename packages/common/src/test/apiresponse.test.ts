import { describe, expect, it } from "vitest";

import { ApiResponse } from "../classes/ApiResponse";
import type { IContext } from "../interfaces/Types";

describe("ApiResponse", () => {
  describe("ApiResponse Class/formatting", () => {
    it("should identify as an API Response", () => {
      // Typescript should really ensure this, but let's check anyway
      expect(ApiResponse.ok("test").isApiResponse).to.be.true;
    });

    it("should stringify successfully with string body", () => {
      expect(String(ApiResponse.ok("test"))).to.equal("test");
    });

    it("should stringify successfully with object body", () => {
      expect(String(ApiResponse.ok({ foo: "bar" }))).to.equal("ApiResponse: 200");
    });

    it("should jsonify successfully with string body", () => {
      const body = "test";
      // Convert to/from JSON in case the keys change order
      const json = JSON.parse(JSON.stringify(ApiResponse.ok(body)));
      expect(json).to.deep.equal({ statusCode: 200, body });
    });

    it("should jsonify successfully with object body", () => {
      const body = { foo: "bar" };
      // Convert to/from JSON in case the keys change order
      const json = JSON.parse(JSON.stringify(ApiResponse.ok(body)));
      expect(json).to.deep.equal({ statusCode: 200, body });
    });
  });

  describe("serverError()", () => {
    it("should not jsonify origError for serverError", () => {
      const resp = ApiResponse.serverError(new Error("test error"));
      // Convert to/from JSON in case the keys change order
      const json = JSON.parse(JSON.stringify(resp));
      expect(json).to.deep.equal({
        statusCode: 500,
        body: "Internal server error.",
      });
    });

    it("origError should be accessible for serverError", () => {
      const error = new Error("test error");
      const resp = ApiResponse.serverError(error);
      expect(resp.getError()).deep.equal(error);
    });
  });

  describe("unauthorized()", () => {
    it("should return an unauthorized 401 status code", () => {
      const unauthorized = ApiResponse.unauthorized();
      expect(unauthorized.statusCode).to.equal(401);
      expect(unauthorized.headers?.["WWW-Authenticate"]).toBeUndefined();
    });

    it("should return the authURL", () => {
      const url = "example.com";
      const unauthorized = ApiResponse.unauthorized(undefined, url);
      expect(unauthorized.headers?.["WWW-Authenticate"]).toEqual(url);
    });
  });

  describe("Pagination", () => {
    const items = [
      {
        someKey: "key",
        ID: "A",
      },
      {
        someKey: "key",
        ID: "B",
      },
      {
        someKey: "key",
        ID: "C",
      },
    ];

    it("should return an offset when there are some items left", () => {
      const limit = items.length - 1;
      const item = items[limit - 1]!;
      const requestURI = `https://api.centercard.com/expenses/v3.0/?limit=${limit}`;
      const pagedResponse = ApiResponse.pagedCollection(requestURI, items, 25, {} as IContext);

      expect(pagedResponse.body.pagination.offset).to.equal(item.ID);
    });

    it("should return a null offset when there are no items left", () => {
      const requestURI = `https://api.centercard.com/expenses/v3.0/?limit=${items.length}`;
      const pagedResponse = ApiResponse.pagedCollection(requestURI, items, 25, {} as IContext);

      expect(pagedResponse.body.pagination.offset).to.equal(null);
    });
  });

  describe("Pagination Format - single page oriented", () => {
    const items = [
      {
        someKey: "key",
        ID: "A",
      },
      {
        someKey: "key",
        ID: "B",
      },
      {
        someKey: "key",
        ID: "C",
      },
    ];

    it("should return an offset when there are some items left", () => {
      const requestURI = "https://api.centercard.com/expenses/v3.0/?limit=2";
      const pagedResponse: any = ApiResponse.formatPagedCollection(
        requestURI,
        false,
        items,
        "random|12345",
        25,
      );
      expect(pagedResponse.body.pagination.offset).to.equal("random|12345");
    });

    it("should return a null offset when there are no items left", () => {
      const requestURI = "https://api.centercard.com/expenses/v3.0/?limit=3";
      const pagedResponse: any = ApiResponse.formatPagedCollection(
        requestURI,
        false,
        items,
        null,
        25,
      );
      expect(pagedResponse.body.pagination.offset).to.equal(null);
    });

    it("should return page number when total length is known", () => {
      const requestURI = "https://api.centercard.com/expenses/v3.0/?limit=3";
      const pagedResponse: any = ApiResponse.formatPagedCollection(
        requestURI,
        false,
        items,
        null,
        25,
        100,
      );
      expect(pagedResponse.body.pagination.offset).to.equal(null);
      expect(pagedResponse.body.pagination.totalItems).to.equal(100);
      expect(pagedResponse.body.pagination.pages).to.equal(Math.ceil(100 / 3));
    });
  });
});
