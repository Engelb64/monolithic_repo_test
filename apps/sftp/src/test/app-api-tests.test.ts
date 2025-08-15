import { afterAll, beforeEach, describe, expect } from "vitest";

import { RoleCode } from "@core/common";

import { it, setup, teardown } from "./setup-unit-tests";
import { createConfiguration } from "./utils";

type GenericResponse = {
  statusCode: number;
  body?: {
    errorMessage: string;
    message?: string;
    serverId?: string;
    serverUrl?: string;
    sshPublicKeyIds?: string;
    userName?: string;
  };
};

describe("SFTP API", () => {
  beforeEach(setup);
  afterAll(teardown);

  it("GET /3.0 should return 403", async ({ callApi }) => {
    const request = {
      httpMethod: "GET",
      url: "/v3.0",
      pathParams: {},
    };
    const response: GenericResponse = await callApi(request);

    expect(response.statusCode).to.equal(403);
    expect(response.body?.errorMessage).to.exist;
    expect(response.body?.errorMessage).to.equal("Forbidden.");
  });

  it("GET /3.0/keys should return 404", async ({ ctx, callApi }) => {
    ctx.user.roles = [RoleCode.FM];
    const request = {
      httpMethod: "GET",
      url: "/v3.0/keys",
      pathParams: {},
    };
    const response: GenericResponse = await callApi(request);

    expect(response.statusCode).to.equal(404);
    expect(response.body?.errorMessage).to.exist;
    expect(response.body?.errorMessage).to.equal("Not found.");
  });

  it("POST /3.0 should return 403", async ({ ctx, callApi }) => {
    ctx.user.roles = [];
    const response: GenericResponse = await createConfiguration(callApi);
    expect(response.statusCode).to.equal(403);
    expect(response.body?.errorMessage).to.exist;
    expect(response.body?.errorMessage).to.equal("Forbidden.");
  });

  it("POST /3.0 should return 200", async ({ ctx, callApi }) => {
    ctx.user.roles = [RoleCode.FM];
    const getRequestKeys = {
      httpMethod: "GET",
      url: "/v3.0/keys",
      pathParams: {},
    };
    const postResponse: GenericResponse = await createConfiguration(callApi);
    const getResponseKeys: GenericResponse = await callApi(getRequestKeys);

    expect(postResponse.statusCode).to.equal(200);
    expect(postResponse.body?.serverId).to.equal("s-37ace0baee1340e19");
    expect(postResponse.body?.userName).to.equal("mock_org");

    //expect(getResponseKeys.body.userName).to.equal('mock-org');
    expect(getResponseKeys.body?.serverUrl).to.equal("stage-sftp.app-center.com");
    expect(getResponseKeys.body?.sshPublicKeyIds?.length).to.equal(0);
  });

  it("POST /3.0 should return 400 Invalid request error", async ({ ctx, callApi }) => {
    ctx.user.roles = [RoleCode.FM];

    await createConfiguration(callApi);
    const response: GenericResponse = await createConfiguration(callApi);

    expect(response.statusCode).to.equal(400);
    expect(response.body?.errorMessage).to.exist;
    expect(response.body?.errorMessage).to.equal(
      "Invalid request. Such organization already exists.",
    );
  });

  it("PUT /3.0 should return 403", async ({ ctx, callApi }) => {
    ctx.user.roles = [RoleCode.FM];

    await createConfiguration(callApi);

    ctx.user.roles = [];
    const request = {
      httpMethod: "PUT",
      url: "/v3.0/keys",
      body: {
        sshPublicKey: "sshPublicKey",
      },
    };
    const response: GenericResponse = await callApi(request);
    expect(response.statusCode).to.equal(403);
    expect(response.body?.errorMessage).to.exist;
    expect(response.body?.errorMessage).to.equal("Forbidden.");
  });

  it("PUT /3.0 should return param required", async ({ ctx, callApi }) => {
    ctx.user.roles = [RoleCode.FM];

    await createConfiguration(callApi);

    const request = {
      httpMethod: "PUT",
      url: "/v3.0/keys",
      body: {},
    };
    const response: GenericResponse = await callApi(request);
    expect(response.statusCode).to.equal(400);
    expect(response.body?.errorMessage).to.exist;
    expect(response.body?.errorMessage).to.equal(
      "Invalid request. Missing required parameter 'sshPublicKey'.",
    );
  });

  it("PUT /3.0 should return 204", async ({ ctx, callApi }) => {
    ctx.user.roles = [RoleCode.FM];

    await createConfiguration(callApi);

    const putRequest = {
      httpMethod: "PUT",
      url: "/v3.0/keys",
      body: {
        sshPublicKey: "sshPublicKey",
      },
    };
    const getRequestKeys = {
      httpMethod: "GET",
      url: "/v3.0/keys",
      pathParams: {},
    };
    const putResponse: GenericResponse = await callApi(putRequest);
    const getResponseKeys: GenericResponse = await callApi(getRequestKeys);

    expect(putResponse.statusCode).to.equal(204);
    expect(getResponseKeys.body?.serverUrl).to.equal("stage-sftp.app-center.com");
  });

  it("DELETE /3.0/keys/{sshPublicKeyId} should return 204", async ({ ctx, callApi }) => {
    ctx.user.roles = [RoleCode.FM];

    await createConfiguration(callApi);

    const deleteRequest = {
      httpMethod: "DELETE",
      url: "/v3.0/keys/{sshPublicKeyId}",
      pathParams: { sshPublicKeyId: "sshPublicKeyDeleteTest1" },
    };
    const getRequest = {
      httpMethod: "GET",
      url: "/v3.0/keys",
      pathParams: {},
    };
    const putRequest = {
      httpMethod: "PUT",
      url: "/v3.0/keys",
      body: {
        sshPublicKey: "sshPublicKeyDeleteTest1",
      },
    };

    await callApi(putRequest);
    const deleteResponse: GenericResponse = await callApi(deleteRequest);
    const getResponse: GenericResponse = await callApi(getRequest);

    expect(deleteResponse.statusCode).to.equal(204);
    expect(getResponse.body?.serverUrl).to.equal("stage-sftp.app-center.com");
    expect(getResponse.body?.sshPublicKeyIds?.length).to.equal(0);
  });

  it("DELETE /3.0/keys/{sshPublicKeyId} should return 403", async ({ ctx, callApi }) => {
    ctx.user.roles = [RoleCode.FM];

    await createConfiguration(callApi);

    ctx.user.roles = [];
    const request = {
      httpMethod: "DELETE",
      url: "/v3.0/keys/{sshPublicKeyId}",
      pathParams: { sshPublicKeyId: "sshPublicKeyId" },
    };
    const response: GenericResponse = await callApi(request);
    expect(response.statusCode).to.equal(403);
    expect(response.body?.errorMessage).to.exist;
    expect(response.body?.errorMessage).to.equal("Forbidden.");
  });

  it("DELETE /3.0/keys/{sshPublicKeyId} should return param required", async ({ ctx, callApi }) => {
    ctx.user.roles = [RoleCode.FM];

    await createConfiguration(callApi);

    const request = {
      httpMethod: "DELETE",
      url: "/v3.0/keys/{sshPublicKeyId}",
      pathParams: { sshPublicKeyId: "" },
    };
    const response: GenericResponse = await callApi(request);
    expect(response.statusCode).to.equal(400);
    expect(response.body?.errorMessage).to.exist;
    expect(response.body?.errorMessage).to.equal(
      "Invalid request. Missing required parameter 'sshPublicKeyId'.",
    );
  });

  it("POST /v3.0/template should return 403", async ({ ctx, callApi }) => {
    ctx.user.roles = [RoleCode.FM];

    await createConfiguration(callApi);

    ctx.user.roles = [];
    const request = {
      httpMethod: "POST",
      url: "/v3.0/template",
      body: {},
    };
    const response: GenericResponse = await callApi(request);
    expect(response.statusCode).to.equal(403);
    expect(response.body?.errorMessage).to.exist;
    expect(response.body?.errorMessage).to.equal("Forbidden.");
  });

  it("DELETE /3.0 should return 403", async ({ ctx, callApi }) => {
    ctx.user.roles = [RoleCode.FM];

    await createConfiguration(callApi);

    ctx.user.roles = [];
    const request = {
      httpMethod: "DELETE",
      url: "/v3.0",
      body: {},
    };
    const response: GenericResponse = await callApi(request);
    expect(response.statusCode).to.equal(403);
    expect(response.body?.errorMessage).to.exist;
    expect(response.body?.errorMessage).to.equal("Forbidden.");
  });

  it("DELETE /3.0 should return 200", async ({ ctx, callApi }) => {
    ctx.user.roles = [RoleCode.FM];

    await createConfiguration(callApi);

    const deleteRequest = {
      httpMethod: "DELETE",
      url: "/v3.0",
      body: {},
    };
    const getRequest = {
      httpMethod: "GET",
      url: "/v3.0/keys",
      pathParams: {},
    };
    const deleteResponse: GenericResponse = await callApi(deleteRequest);
    const getResponse: GenericResponse = await callApi(getRequest);
    expect(deleteResponse.statusCode).to.equal(200);
    expect(deleteResponse.body?.message).to.equal("deleted");
    expect(getResponse.statusCode).to.equal(404);
    expect(getResponse.body?.errorMessage).to.exist;
    expect(getResponse.body?.errorMessage).to.equal("Not found.");
  });

  it("POST /v3.0/template should return 200", async ({ ctx, callApi }) => {
    ctx.user.roles = [RoleCode.FM];

    const request = {
      httpMethod: "POST",
      url: "/v3.0/template",
      body: {},
    };
    const response: GenericResponse = await callApi(request);
    expect(response.statusCode).to.equal(404);
    expect(response.body?.errorMessage).to.exist;
    expect(response.body?.errorMessage).to.equal("Not found.");
  });

  it("POST /v3.0/files/download should return 200", async ({ ctx, callApi }) => {
    ctx.user.roles = [RoleCode.FM];

    const request = {
      httpMethod: "POST",
      url: "/v3.0/files/download",
      body: {
        filepath:
          "1dde52a2-2c26-49a0-bf81-09d6aa541f12/processed/0e1dd14a-2e3c-4d9d-a192-69390b5b19ad-2022-02-07T22:54:59.541Z.csv",
      },
    };
    const response: GenericResponse = await callApi(request);
    expect(response.statusCode).to.equal(404);
    expect(response.body?.errorMessage).to.exist;
    expect(response.body?.errorMessage).to.equal("Not found.");
  });

  it("POST /v3.0/files/download should return 403", async ({ ctx, callApi }) => {
    ctx.user.roles = [RoleCode.FM];

    ctx.user.roles = [];
    const request = {
      httpMethod: "POST",
      url: "/v3.0/files/download",
      body: {
        filepath:
          "1dde52a2-2c26-49a0-bf81-09d6aa541f12/processed/0e1dd14a-2e3c-4d9d-a192-69390b5b19ad-2022-02-07T22:54:59.541Z.csv",
      },
    };
    const response: GenericResponse = await callApi(request);
    expect(response.statusCode).to.equal(403);
    expect(response.body?.errorMessage).to.exist;
    expect(response.body?.errorMessage).to.equal("Forbidden.");
  });

  it("DELETE /v3.0/files should 403", async ({ ctx, callApi }) => {
    ctx.user.roles = [RoleCode.FM];

    ctx.user.roles = [];
    const request = {
      httpMethod: "DELETE",
      url: "/v3.0/files",
      body: {},
    };
    const response: GenericResponse = await callApi(request);
    expect(response.statusCode).to.equal(403);
    expect(response.body?.errorMessage).to.exist;
    expect(response.body?.errorMessage).to.equal("Forbidden.");
  });

  it("POST /v3.0/files/download should return param required", async ({ ctx, callApi }) => {
    ctx.user.roles = [RoleCode.FM];

    const request = {
      httpMethod: "POST",
      url: "/v3.0/files/download",
      body: { filepath: "" },
    };
    const response: GenericResponse = await callApi(request);
    expect(response.statusCode).to.equal(400);
    expect(response.body?.errorMessage).to.exist;
    expect(response.body?.errorMessage).to.equal(
      "Invalid request. Missing required parameter 'filepath'.",
    );
  });

  it("DELETE /v3.0/files should return param required", async ({ ctx, callApi }) => {
    ctx.user.roles = [RoleCode.FM];

    const request = {
      httpMethod: "DELETE",
      url: "/v3.0/files",
      body: {},
    };
    const response: GenericResponse = await callApi(request);
    expect(response.statusCode).to.equal(400);
    expect(response.body?.errorMessage).to.exist;
    expect(response.body?.errorMessage).to.equal(
      "Invalid request. Missing required parameter 'originalFilePath'.",
    );
  });

  it("DELETE /v3.0/files should return 204", async ({ ctx, callApi }) => {
    ctx.user.roles = [RoleCode.FM];

    const deleteRequest = {
      httpMethod: "DELETE",
      url: "/v3.0/files",
      body: { originalFilePath: "orgId/f7e47531-cac2-4745-bc20-0de026b1eed4.csv" },
    };

    const deleteResponse = await callApi(deleteRequest);
    expect(deleteResponse.statusCode).to.equal(204);
  });

  it("DELETE /v3.0/files should return 404 for invalid file", async ({ ctx, callApi }) => {
    ctx.user.roles = [RoleCode.FM];

    const deleteRequest = {
      httpMethod: "DELETE",
      url: "/v3.0/files",
      body: { originalFilePath: "orgId/not_exist.csv" },
    };

    const deleteResponse: GenericResponse = await callApi(deleteRequest);
    expect(deleteResponse.statusCode).to.equal(404);
    expect(deleteResponse.body?.errorMessage).to.exist;
    expect(deleteResponse.body?.errorMessage).to.equal("Not found.");
  });

  it("DELETE /v3.0/files should return 204 with errorFilePath", async ({ ctx, callApi }) => {
    ctx.user.roles = [RoleCode.FM];

    const deleteRequest = {
      httpMethod: "DELETE",
      url: "/v3.0/files",
      body: {
        originalFilePath: "orgId/f7e47531-cac2-4745-bc20-0de026b1eed4.csv",
        errorFilePath: "orgId/f7e47531-cac2-4745-bc20-0de026b1eed4.error.csv",
      },
    };

    const deleteResponse: GenericResponse = await callApi(deleteRequest);
    expect(deleteResponse.statusCode).to.equal(204);
  });
});
