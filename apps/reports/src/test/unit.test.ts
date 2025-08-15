import _ from "lodash";
import { beforeAll, describe, expect, it } from "vitest";

import { Utils } from "@core/common";

import { callAPI, setup } from "./setup-unit-test";

describe("Reporting API", function () {
  beforeAll(setup);
  const year = 2017;

  describe("GET /reports/statements/{year}", function () {
    it("should return a list of objects", async function () {
      const request = {
        httpMethod: "GET",
        url: "/v3.0/statements/{year}",
        pathParams: { year },
      };
      const response: any = await callAPI(request);

      expect(response.statusCode).to.equal(200);
      Utils.dumpJSON(response.body, "Response");
    });
  });

  describe("GET /reports/statements/{year}/{fileName}", function () {
    it("should return a signed URL for the file", async function () {
      const request = {
        httpMethod: "GET",
        url: "/v3.0/statements/{year}",
        pathParams: { year },
      };
      const response: any = await callAPI(request);

      expect(response.statusCode).to.equal(200);
      expect(_.isArray(response.body)).to.be.true;

      if (response.body.length === 0) return;

      const [report] = response.body;

      const requestUri = {
        httpMethod: "GET",
        url: "/v3.0/statements/{year}/{ID}/signeduri",
        pathParams: { year, ID: report.ID },
      };
      const responseUri: any = await callAPI(requestUri);

      expect(responseUri.statusCode).to.equal(200);
      expect(responseUri.body.URI).to.exist;

      Utils.dumpJSON(responseUri.body, "Response");
    });
  });
});
