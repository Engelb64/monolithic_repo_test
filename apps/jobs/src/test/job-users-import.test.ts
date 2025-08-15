import { beforeAll, describe, expect, it } from "vitest";

import { Mocks } from "@core/test-utils";

import { JobStatus } from "../types";
import {
  ctx,
  deleteSQSMessage,
  getAPI,
  getJobStatus,
  receiveSQSMessage,
  sendSNSMessage,
  setup,
} from "./setup-unit-tests";

describe("Users import job", function () {
  beforeAll(setup);

  describe("without sftp", () => {
    it("should create users importUsers job", async () => {
      let importJobID = "";
      const api = getAPI();
      const options = {
        httpMethod: "POST",
        url: "/v3.0/users/import",
        body: {
          type: "importUsers",
          fileName: "testFile",
        },
      };

      let response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);
      expect(response.body.ID).to.exist;
      importJobID = response.body.ID;

      expect(response.statusCode).to.equal(200);

      response = await getJobStatus(importJobID, 200);
      expect(response.body.status).to.equal(JobStatus.pending);
      expect(response.body.operations).to.exist;
      expect(response.body.operations.length).to.equal(9);

      await sendSNSMessage(
        { data: { ID: importJobID }, key: ctx.user.orgID },
        "eventbus-job-create",
      );
      response = await getJobStatus(importJobID, 200);
      expect(response.body.status).to.equal(JobStatus.active);
      expect(response.body.operations).to.exist;
      // should be 5 in future
      expect(response.body.operations.length).to.equal(9);

      const data = await receiveSQSMessage({ VisibilityTimeout: 0 });
      expect(data?.Messages).to.be.an("array");
      expect(data.Messages?.length).to.be.above(0);

      const usersImportMessage = data.Messages?.find((message) => {
        const body = message.Body && JSON.parse(message.Body);
        return body?.type === "importUsers" && body?.key === importJobID;
      });

      expect(usersImportMessage).to.exist;
      const success = await deleteSQSMessage(usersImportMessage);
      expect(success).to.be.an("array");
      expect(success?.[0].receiptHandle).to.equal(usersImportMessage.ReceiptHandle);
      const finalCheck = await receiveSQSMessage({ VisibilityTimeout: 0 });
      expect(finalCheck?.Messages?.length).to.equal(0);
    });

    it("should create users verify job", async () => {
      let importJobID = "";
      const api = getAPI();
      const options = {
        httpMethod: "POST",
        url: "/v3.0/users/import",
        body: {
          type: "verify",
          fileName: "testFile",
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

    it("should return error: Invalid request. instance requires property 'fileName'", async () => {
      const api = getAPI();
      const options = {
        httpMethod: "POST",
        url: "/v3.0/policies/import",
        body: {
          type: "importUsers",
        },
      };

      const response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        'Invalid request. instance requires property "fileName"',
      );
    });
  });

  describe("with sftp", function () {
    beforeAll(setup);

    it("should create users importUsers job with sftp param", async () => {
      let importJobID = "";
      const api = getAPI();
      const options = {
        httpMethod: "POST",
        url: "/v3.0/users/import",
        body: {
          type: "importUsers",
          fileName: "testFile",
          sftp: true,
        },
      };

      let response = await Mocks.UnitTestRequest.callAPI(api, options, ctx);
      expect(response.body.ID).to.exist;
      importJobID = response.body.ID;

      expect(response.statusCode).to.equal(200);

      response = await getJobStatus(importJobID, 200);
      expect(response.body.status).to.equal(JobStatus.pending);
      expect(response.body.operations).to.exist;
      expect(response.body.operations.length).to.equal(9);

      await sendSNSMessage(
        { data: { ID: importJobID }, key: ctx.user.orgID },
        "eventbus-job-create",
      );
      response = await getJobStatus(importJobID, 200);
      expect(response.body.status).to.equal(JobStatus.active);
      expect(response.body.operations).to.exist;
      expect(response.body.operations.length).to.equal(9);

      const data = await receiveSQSMessage({ VisibilityTimeout: 0 });
      expect(data?.Messages).to.be.an("array");
      expect(data.Messages.length).to.be.above(0);

      const usersImportMessage = data.Messages.find((message) => {
        const body = JSON.parse(message.Body);
        return body?.type === "importUsers" && body?.key === importJobID;
      });

      expect(usersImportMessage).to.exist;
      const success = await deleteSQSMessage(usersImportMessage);
      expect(success).to.be.an("array");
      expect(success?.[0].receiptHandle).to.equal(usersImportMessage.ReceiptHandle);
      const finalCheck = await receiveSQSMessage({ VisibilityTimeout: 0 });
      expect(finalCheck?.Messages?.length).to.equal(0);
    });

    it("should create users verify job with sftp param", async () => {
      let importJobID = "";
      const api = getAPI();
      const options = {
        httpMethod: "POST",
        url: "/v3.0/users/import",
        body: {
          type: "verify",
          fileName: "testFile",
          sftp: true,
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
  });
});
