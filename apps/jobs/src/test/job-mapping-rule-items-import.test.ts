import { beforeAll, describe, expect, it } from "vitest";

import { Mocks } from "@core/test-utils";

import { JobStatus } from "../types";
import { ctx, getAPI, getJobStatus, setup } from "./setup-unit-tests";

describe(
  "Mapping rule items import job",
  function () {
    beforeAll(setup);

    it("should create mapping rule items verify job", async () => {
      let verifyJobID = "";
      const api = getAPI();
      const options = {
        httpMethod: "POST",
        url: "/v3.0/policies/import",
        body: {
          ruleID: "testID",
          fileName: "testFile",
          type: "verify",
        },
      };

      let response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);
      expect(response.body.ID).to.exist;
      verifyJobID = response.body.ID;

      expect(response.statusCode).to.equal(200);

      response = await getJobStatus(verifyJobID, 200);
      expect(response.body.status).to.equal(JobStatus.pending);
    });

    it("should create mapping rule items verify job with sftp params", async () => {
      let importJobID = "";
      const api = getAPI();
      const options = {
        httpMethod: "POST",
        url: "/v3.0/policies/import",
        body: {
          ruleID: "testID",
          fileName: "testFile",
          type: "verify",
          sftp: true,
          bucket: "bucket",
          deactivateExistingItems: false,
        },
      };

      let response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);
      expect(response.body.ID).to.exist;
      importJobID = response.body.ID;

      expect(response.statusCode).to.equal(200);

      response = await getJobStatus(importJobID, 200);
      expect(response.body.status).to.equal(JobStatus.pending);
      expect(response.body.operations).not.to.exist;
    });

    it("should create mapping rule items import job with sftp params", async () => {
      let importJobID = "";
      const api = getAPI();
      const options = {
        httpMethod: "POST",
        url: "/v3.0/policies/import",
        body: {
          ruleID: "testID",
          fileName: "testFile",
          type: "importMappingRules",
          sftp: true,
          bucket: "bucket",
          deactivateExistingItems: false,
        },
      };

      let response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);
      expect(response.body.ID).to.exist;
      importJobID = response.body.ID;

      expect(response.statusCode).to.equal(200);

      response = await getJobStatus(importJobID, 200);
      expect(response.body.status).to.equal(JobStatus.pending);
      expect(response.body.operations).not.to.exist;
    });

    it("should create mapping rule items import job", async () => {
      let importJobID = "";
      const api = getAPI();
      const options = {
        httpMethod: "POST",
        url: "/v3.0/policies/import",
        body: {
          ruleID: "testID",
          fileName: "testFile",
          type: "verify",
          deactivateExistingItems: false,
        },
      };

      let response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);
      expect(response.body.ID).to.exist;
      importJobID = response.body.ID;

      expect(response.statusCode).to.equal(200);

      response = await getJobStatus(importJobID, 200);
      expect(response.body.status).to.equal(JobStatus.pending);
    });

    it("should return error: Invalid request. instance requires property 'ruleID'", async () => {
      const api = getAPI();
      const options = {
        httpMethod: "POST",
        url: "/v3.0/policies/import",
        body: {
          fileName: "testFile",
          type: "verify",
        },
      };

      const response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        'Invalid request. instance requires property "ruleID"',
      );
    });

    it("should return error: Invalid request. instance requires property 'fileName'", async () => {
      const api = getAPI();
      const options = {
        httpMethod: "POST",
        url: "/v3.0/policies/import",
        body: {
          ruleID: "testID",
          type: "verify",
        },
      };

      const response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        'Invalid request. instance requires property "fileName"',
      );
    });

    it("should return error: Invalid request. instance requires property 'type'", async () => {
      const api = getAPI();
      const options = {
        httpMethod: "POST",
        url: "/v3.0/policies/import",
        body: {
          ruleID: "testID",
          fileName: "testFile",
        },
      };

      const response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        'Invalid request. instance requires property "type"',
      );
    });
  },
  { timeout: 20000 },
);
