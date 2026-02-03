import { SecretsManager } from "aws-sdk";
import { beforeAll, describe, it } from "vitest";

import { Env, getHttpClient } from "@core/common";
import { Expect } from "@core/test-utils";

const ENV = (process.env.TSID_ENVIRONMENT || Env.stage).toLowerCase();
const REGION = "us-west-2";
const SECRET_KEY = `test.${ENV}.protokengeneration`;

const credentials: {
  loginID?: string;
  oauthURL?: string;
  password?: string;
} = {};

describe("Pre-Token Generation Integration Tests", { timeout: 30_000, retry: 1 }, () => {
  beforeAll(async () => {
    const sm = new SecretsManager({ region: REGION });
    const results = await sm.getSecretValue({ SecretId: SECRET_KEY }).promise();
    const { loginID, password, oauthURL } = JSON.parse(results.SecretString!) as {
      loginID: string;
      oauthURL: string;
      password: string;
    };

    credentials.loginID = loginID;
    credentials.password = password;
    credentials.oauthURL = oauthURL;
  }, 20_000);

  it("should return a JWT with custom claims encoded in it", async ({ expect }) => {
    Expect.exists(credentials.oauthURL);
    Expect.exists(credentials.loginID);
    Expect.exists(credentials.password);
    const encodedCredentials = Buffer.from(
      `${credentials.loginID}:${credentials.password}`,
    ).toString("base64");

    Expect.exists(credentials.oauthURL);

    const response = await getHttpClient().post(credentials.oauthURL, undefined, {
      headers: {
        Authorization: `Basic ${encodedCredentials}`,
        Accept: "application/json",
      },
    });

    expect(response.status).to.equal(200);
    expect(response.data.access_token).to.exist;
    const accessToken = response.data.access_token;

    const payload = JSON.parse(Buffer.from(accessToken.split(".")[1], "base64").toString("ascii"));

    expect(payload).to.exist;
    // expect(payload["custom:orgname"]).to.exist;
    expect(payload["custom:roles"]).to.exist;
    expect(payload["custom:roles"].split(",").length).to.be.greaterThanOrEqual(1);
    expect(payload["custom:sandbox"]).to.exist;
  });
});
