import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { callAPI, ctx, fm, setup, userData } from "./setup-unit-test";

const { TEST_USER_ORG, TEST_USER_PWD, TEST_USER_ROLES, TEST_USER_BILLING_ADDRESS } = userData;

describe("Export Users", () => {
  setup();

  let backupUser;

  beforeEach(() => {
    backupUser = ctx.user;
    ctx.user = fm;
  });

  afterEach(() => {
    ctx.user = backupUser;
  });

  it("Get formatted users list", async () => {
    const mainPart = {
      orgID: TEST_USER_ORG,
      password: TEST_USER_PWD,
      lastName: "lastName",
      firstName: "firstName",
      roles: TEST_USER_ROLES,
      costCenterIDs: [
        "fe056ad4-fef7-453e-aac3-caf679741174",
        "38609db3-1862-4ac2-b3db-95e8a60f1f77",
      ],
      defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
      billingAddress: TEST_USER_BILLING_ADDRESS,
    };
    const body = {
      ...mainPart,
      loginID: "testExportUsers1@test.com",
      firstName: "firstNameONE",
      emailAddress: "testExportUsers1@test.com",
    };
    const request: any = {
      httpMethod: "POST",
      url: "/v3.0",
      queryParams: {
        nowelcomeemail: true,
      },
      body,
    };
    const createUserResponse = await callAPI(request);
    expect(createUserResponse.statusCode).to.equal(200);
    expect(createUserResponse.body.ID).to.exist;

    const body2 = {
      ...mainPart,
      loginID: "testExportUsers2@test.com",
      emailAddress: "testExportUsers2@test.com",
      firstName: "firstNameTWO",
      roles: [...mainPart.roles, "expenseDelegate"],
      delegateOf: [createUserResponse.body.ID],
    };
    const createUserResponse2 = await callAPI({
      httpMethod: "POST",
      url: "/v3.0",
      queryParams: {
        nowelcomeemail: true,
      },
      body: body2,
    });
    expect(createUserResponse2.statusCode).to.equal(200);
    expect(createUserResponse2.body.ID).to.exist;

    const patchUser2Body = [{ op: "add", path: "/reimbursementPolicy", value: "InDirect" }];
    const patchUserResponse2 = await callAPI({
      httpMethod: "PATCH",
      url: "/v3.0/{userID}",
      body: patchUser2Body,
      pathParams: {
        userID: createUserResponse2.body.ID,
      },
    });
    expect(patchUserResponse2.statusCode).to.equal(204);

    const exportResponse = await callAPI({
      httpMethod: "GET",
      url: "/v3.0/export",
      queryParams: { archived: "false" },
    });

    expect(exportResponse.body).to.exist;

    const url = new URL(exportResponse.body.downloadURI);
    const bucket = url.hostname;
    const key = url.pathname.replace("/", "");
    const s3 = new ctx.params!.S3!({});
    const getObjectResponse = await s3.getObject({ Bucket: bucket, Key: key }).promise();
    expect(getObjectResponse.Body).to.exist;
    const exportData = getObjectResponse.Body?.toString("utf8");

    expect(exportData).to.contain(",reimbursementPolicy");
    expect(exportData).to.contain(",Indirect");
  });
});
