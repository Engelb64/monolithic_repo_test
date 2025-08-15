import { SecretsManager } from "aws-sdk";
import axios from "axios";
import { beforeAll, describe, it } from "vitest";

const ENV = (process.env.TSID_ENVIRONMENT || "stage").toLowerCase();
const REGION = "us-west-2";
const SECRET_KEY = `test.${ENV}.protokengeneration`;

const credentials: {
  loginID?: string;
  oauthURL?: string;
  password?: string;
} = {};

describe("Pre-Token Generation Integration Tests", { timeout: 30_000, retry: 2 }, () => {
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
    const encodedCredentials = Buffer.from(
      `${credentials.loginID}:${credentials.password}`,
    ).toString("base64");

    const response = await axios({
      method: "POST",
      url: credentials.oauthURL,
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
