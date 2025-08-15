import { describe, it, vi } from "vitest";

import { RoleCode } from "@core/common";

import { handler, type LambdaResponse } from "../main";
import { Service, type CognitoEvent, type UserInfo } from "../Service";

vi.stubEnv("CID_CONFIG_BUCKET", "MockConfigBucket");
vi.stubEnv("TSID_ENVIRONMENT", "dev");

const cognitoEvent: CognitoEvent = {
  version: "1",
  triggerSource: "TokenGeneration_Authentication",
  region: "us-west-2",
  userPoolId: "us-west-2_FGcrwUhB9",
  userName: "4ff24ddb-62c3-4abf-8d9a-d697251f0b92",
  callerContext: {
    awsSdkVersion: "aws-sdk-nodejs-2.1374.0",
    clientId: "35qtq9m240csqa1im1b3tbil38",
  },
  request: {
    userAttributes: {
      sub: "4ff24ddb-62c3-4abf-8d9a-d697251f0b92",
      "cognito:user_status": "CONFIRMED",
      name: "Muskrat, Yellow",
      "custom:orgid": "920109bb-XXXX-XXXX-b1d3-d1519fdb0e7c",
      email: "fm@yellow-muskrat.domain",
      "custom:userid": "0123456789876543210",
    },
    groupConfiguration: {
      groupsToOverride: [],
      iamRolesToOverride: [],
      preferredRole: null,
    },
  },
  response: {
    // @ts-expect-error TS2322
    claimsOverrideDetails: null,
  },
};

const mockResponse: LambdaResponse = {
  body: {
    user: {
      orgID: "920109bb-XXXX-XXXX-b1d3-d1519fdb0e7c",
      ID: "0123456789876543210",
      firstName: "John",
      lastName: "Snow",
      loginID: "fm@yellow-muskrat.domain",
      roles: [RoleCode.FM, RoleCode.SP],
    },
    org: {
      ID: "0123456789876543210",
      sandbox: false,
      name: "Test org",
    },
    userOrgs: [
      {
        userID: "0123456789876543210",
        orgID: "920109bb-XXXX-XXXX-b1d3-d1519fdb0e7c",
        orgName: "Test org",
        sandbox: false,
      },
    ],
  },
};

const invokeLambdaSpyOn = vi.spyOn(Service, "invokeLambda");

describe("Pre-Token Generation Unit Tests", () => {
  it("should return a UserInfo object with the correct data", ({ expect }) => {
    const event = structuredClone(cognitoEvent);
    const expectedFirstName = "Emilia";
    const expectedLastName = "Clarke";
    event.request.userAttributes.name = `${expectedLastName}, ${expectedFirstName}`;

    const user = Service.getUser(event);
    expect(user.ID).to.equal(event.request.userAttributes["custom:userid"]);
    expect(user.loginID).to.equal(event.request.userAttributes.email);
    expect(user.orgID).to.equal(event.request.userAttributes["custom:orgid"]);
    expect(user.firstName).to.equal(expectedFirstName);
    expect(user.lastName).to.equal(expectedLastName);
    expect(user.roles.length).to.equal(0);
  });

  it("should return a context object containing the user's profile", ({ expect }) => {
    const event = structuredClone(cognitoEvent);
    const expectedFirstName = "John";
    const expectedLastName = "Snow";
    event.request.userAttributes.name = `${expectedLastName}, ${expectedFirstName}`;

    const user = Service.getUser(event);
    const context = Service.getContext(user);

    expect(context.principalID).to.equal(user.ID);
    expect(context.user).to.be.an("string");

    const userString = Buffer.from(context.user, "base64").toString("ascii");
    const u = JSON.parse(userString) as UserInfo;

    expect(u.ID).to.equal(context.principalID);
    expect(u.firstName).to.equal(expectedFirstName);
    expect(u.lastName).to.equal(expectedLastName);
  });

  it("should return a Cognito event with custom claims added", ({ expect }) => {
    const event = structuredClone(cognitoEvent);
    const expectedFirstName = "Kal";
    const expectedLastName = "Drago";
    event.request.userAttributes.name = `${expectedLastName}, ${expectedFirstName}`;

    const user = Service.getUser(event);
    user.roles = [RoleCode.FM, RoleCode.SP];

    const org = {
      ID: "1111111111",
      name: "Test org",
      sandbox: true,
    };

    const e = Service.updateEvent({ event, orgInfo: org, userInfo: user });

    const claims = e.response.claimsOverrideDetails.claimsToAddOrOverride;

    expect(claims["custom:orgname"]).to.exist;
    expect(claims["custom:orgname"]).to.equal(org.name);

    expect(claims["custom:roles"]).to.exist;
    expect(claims["custom:roles"]).to.be.an("string");
    expect(claims["custom:roles"]).to.equal("FM,SP");

    expect(claims["custom:sandbox"]).to.exist;
    expect(claims["custom:sandbox"]).to.be.true;
  });

  it("should run successfully for triggerSource different from TokenGeneration_RefreshTokens", async ({
    expect,
  }) => {
    invokeLambdaSpyOn.mockResolvedValueOnce(mockResponse);
    const event = structuredClone(cognitoEvent);
    const expectedEvent = structuredClone(event);
    expectedEvent.response.claimsOverrideDetails = {
      claimsToAddOrOverride: {
        "custom:orgname": "Test org",
        "custom:roles": "FM,SP",
        "custom:sandbox": false,
      },
    };
    // @ts-expect-error TS2554
    await handler(event);

    expect(event).to.deep.equal(expectedEvent);
  });

  it("should run successfully when tokenUserId wasn't passed", async ({ expect }) => {
    invokeLambdaSpyOn.mockResolvedValueOnce(mockResponse);

    const event = structuredClone(cognitoEvent);
    event.triggerSource = "TokenGeneration_RefreshTokens";
    const expectedEvent = structuredClone(event);

    expectedEvent.response.claimsOverrideDetails = {
      claimsToAddOrOverride: {
        "custom:orgname": "Test org",
        "custom:roles": "FM,SP",
        "custom:sandbox": false,
      },
    };
    // @ts-expect-error TS2554
    await handler(event);

    expect(event).to.deep.equal(expectedEvent);
  });

  // call lambda with refresh action and tokenuserid which belongs
  // to the appropriate user record from Cognito.
  // ER: we will receive user id from tokenuserid
  it("should run successfully in happy path scenario", async ({ expect }) => {
    invokeLambdaSpyOn.mockResolvedValueOnce(mockResponse);

    const event = structuredClone(cognitoEvent);
    event.triggerSource = "TokenGeneration_RefreshTokens";
    event.request.userAttributes["custom:userid"] = "0123456789876543212";
    event.request.userAttributes["custom:tokenuserid"] = "0123456789876543210";
    const expectedEvent = structuredClone(event);

    expectedEvent.response.claimsOverrideDetails = {
      claimsToAddOrOverride: {
        "custom:orgname": "Test org",
        "custom:roles": "FM,SP",
        "custom:sandbox": false,
        "custom:orgid": "0123456789876543210",
        "custom:userid": "0123456789876543210",
      },
    };
    // @ts-expect-error TS2554
    await handler(event);

    expect(event).to.deep.equal(expectedEvent);
  });

  // call lambda with refresh action and tokenuserid which doesn’t
  // belong to the appropriate user record from Cognito.
  // ER: we will receive user id from Cognito.
  it("should force userid from cognito if requested userid doesn't belong to a user from the token", async ({
    expect,
  }) => {
    invokeLambdaSpyOn.mockResolvedValueOnce(mockResponse);

    const event = structuredClone(cognitoEvent);
    event.triggerSource = "TokenGeneration_RefreshTokens";
    event.request.userAttributes["custom:userid"] = "0123456789876543212";
    event.request.userAttributes["custom:tokenuserid"] = "0123456789876543211";
    const expectedEvent = structuredClone(event);

    expectedEvent.response.claimsOverrideDetails = {
      claimsToAddOrOverride: {
        "custom:orgname": "Test org",
        "custom:roles": "FM,SP",
        "custom:sandbox": false,
      },
    };
    // @ts-expect-error TS2554
    await handler(event);

    expect(event).to.deep.equal(expectedEvent);
  });
});
