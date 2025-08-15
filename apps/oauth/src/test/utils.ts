import type { IExpense } from "@core/center-sdk";
import { Utils } from "@core/common";
import { fake } from "@core/fake-data";
import { transformToMongoID } from "@core/mongo";
import type { IApiCaller, IHTTPResponse } from "@core/test-utils";

import { Service } from "../service";
import { LoginOptions, type ILoginSettings } from "../types";

export const EMAIL_ADDRESS = "tmfa02188@gmail.com";
export const LOGIN_ID = EMAIL_ADDRESS;
export const PASSWORD = fake.internet.password();
export const VERIFICATION_CODE = "123456";

// DO NOT USE THESE KEYS IN ANY ENVIRONMENT EXCEPT FOR UNIT TESTS!!!
export const testx509CertBase64Encoded =
  "LS0tLS1CRUdJTiBDRVJUSUZJQ0FURS0tLS0tDQpNSUlDckRDQ0FoV2dBd0lCQWdJQkFEQU5CZ2txaGtpRzl3MEJBUTBGQURCek1Rc3dDUVlEVlFRR0V3SjFjekVUDQpNQkVHQTFVRUNBd0tWMkZ6YUdsdVozUnZiakVSTUE4R0ExVUVDZ3dJUTJWdWRHVnlTVVF4RmpBVUJnTlZCQU1NDQpEV2RsZEdObGJuUmxjaTVqYjIweEpEQWlCZ2txaGtpRzl3MEJDUUVXRlc5c1pXdHphV2xBWjJWMFkyVnVkR1Z5DQpMbU52YlRBZUZ3MHlNVEV5TWpFeE9USXlORGhhRncweU1qRXlNakV4T1RJeU5EaGFNSE14Q3pBSkJnTlZCQVlUDQpBblZ6TVJNd0VRWURWUVFJREFwWFlYTm9hVzVuZEc5dU1SRXdEd1lEVlFRS0RBaERaVzUwWlhKSlJERVdNQlFHDQpBMVVFQXd3TloyVjBZMlZ1ZEdWeUxtTnZiVEVrTUNJR0NTcUdTSWIzRFFFSkFSWVZiMnhsYTNOcGFVQm5aWFJqDQpaVzUwWlhJdVkyOXRNSUdmTUEwR0NTcUdTSWIzRFFFQkFRVUFBNEdOQURDQmlRS0JnUUNuZkdlczRVTVpSd2Y4DQpaNjlzYWFkVUhXOUxwcnVRbXROY0hzL0tLTGlZUktBUFkvRFpmbmVBZUtCZnRrNElCUHlzODM1VzRzVmFLT0lYDQpDOVlkaGxpbzBNTGIzOVlsRWdiWXA2M3JUNlJsUWMxdndwT0x1bDE0dngwSE40bUE0T0FZQ1BZS1hzS1JsWHpkDQo2SGhTVGxEcldScXpPaVV0blRzSDdobGNwOUxTRFFJREFRQUJvMUF3VGpBZEJnTlZIUTRFRmdRVU0ySUZWK1lCDQpWSTlRQ3Nvbk5Rc1RUZEVOM0d3d0h3WURWUjBqQkJnd0ZvQVVNMklGVitZQlZJOVFDc29uTlFzVFRkRU4zR3d3DQpEQVlEVlIwVEJBVXdBd0VCL3pBTkJna3Foa2lHOXcwQkFRMEZBQU9CZ1FCaFBWZFhpUmpsWUx6KzVRWExvam1NDQo2aWV3UitDZmRoK2EyWmhPa1dQSUJEQjA2WjY5MHhEQSs5SThQbXBKbW94MzlXYnk1RWZkd0UrbnpMQ055UWdTDQpDSHEyQlNnWHp4NERZdkQ5V0dnWDNGS092RVZkVitRaFVmMWJZb2dIN0cxelNtNXdSY0dvdG1MM2VzM0JRRTYvDQprbGZGbEYyM2Zrb2c2YU9wN2RacUNRPT0NCi0tLS0tRU5EIENFUlRJRklDQVRFLS0tLS0=";

export const testKeyBase64Encoded =
  "LS0tLS1CRUdJTiBQUklWQVRFIEtFWS0tLS0tDQpNSUlDZFFJQkFEQU5CZ2txaGtpRzl3MEJBUUVGQUFTQ0FsOHdnZ0piQWdFQUFvR0JBS2Q4WjZ6aFF4bEhCL3huDQpyMnhwcDFRZGIwdW11NUNhMDF3ZXo4b291SmhFb0E5ajhObCtkNEI0b0YrMlRnZ0UvS3p6ZmxiaXhWb280aGNMDQoxaDJHV0tqUXd0dmYxaVVTQnRpbnJldFBwR1ZCelcvQ2s0dTZYWGkvSFFjM2lZRGc0QmdJOWdwZXdwR1ZmTjNvDQplRkpPVU90WkdyTTZKUzJkT3dmdUdWeW4wdElOQWdNQkFBRUNnWUFLZnU1VVZDMkxTUHRFSXc5SVFQcStkN1hBDQp6T3NXTGMydkNUTkdYUFRzZmVoMTduSnFmdFZvVktiZ09LRjlPU3JJZjkzYi9nd1dFVmZSeitrVUlwWXRyQ3FQDQp5aTJFWkZEaWs5S0EyQ00zNndxUXNHcm1uWHc5Sit5WGtJRWNTNUt5ZjRJOW9PUkFjYlc1aVZUbTBScFkrR1p5DQpJVHczdDdjYW9rM1pLVWZIb1FKQkFOS3huRCtzWURJMWZ0ZjExNDk2WjlXNHZTdEVNaXJxUUkyTGt4RGNlK0diDQpucVlLbkxCZnA5YmQ1K3VmSFhSekVIemtkNFgvemtNUHlVK05xc28rVjlrQ1FRRExnRVFCVWhBT3pKN0UvaWpuDQpYZ2pBSXl6emRvNFZLYUNIT3BnTWREODhTcVFDVWdUMFJNa1ZzR1lPNWNuVFg3QnRhNzV2WHhoc0FkV0FTTWhzDQpBMzlWQWtCcVk5ODNVODZiYStIcUlTekJPWmtYRlpzSUx2NTZKeUdEbC9naUtvT3ZqNHBUNDhYdFZkQUZzclg2DQpoN1V5NlN0cE5XQ1pYR3VGOTRHNjF4bG4ySVU1QWtCYWxHNHd0RWxIZlJiU2tscThtV09GdW1LQXYrMkFSL1lYDQpHeUtnc0lHUklad2RHRXJ5TzBmU0txRlMwajlpb1g0VFJsa09rNko0T056Q2JDTWh5UEM5QWtBVFlDcndYRllMDQpFdzJZVGRzTlpiTERVN1lYOFVrWVUrdmdlVGROMDZ5dUtXeWJ2TmRrc25FdTA3Q2xoWU9hcXJQbzk1L0lzN0JWDQpOc04rc2VnVExrMHUNCi0tLS0tRU5EIFBSSVZBVEUgS0VZLS0tLS0=";

export const samlRequestGood =
  "fZLJTsMwEIbvPEXkuxPX2YrVBFUgpErlQGk5cKncxC0W9Th4nLI8PW5KEVw42vqX0TczuXo3++igHGoLFRnFjEQKGttq2FVktbylY3JVX0xQmj3vxLT3z7BQr71CH00RlfPBd20Be6Pcg3IH3ajVYl6RZ+87FEnSqgN21oMEGcvgjnukb8FNeSyN/LShawfa27ixJhlaEt12TgUToCLRTdBqkH4Y7xxa5HlORyWjnKW0KCjPyhh2zr7E2ib2WDNEdQmiJdHspiLrccs2eVE0NN+kBc2y7YbKtAgplzLNUpmXl1kbpIi9mgF6Cb4inHFO2YjycslywZhIx3Fe8icSPZ6B8SOwgBBQnBBVpHcgrESNAqRRKHwjHqZ3cxGkonPW28buSX0iKoZCF91aZ6T/33v80S3dDlKhwGv/8af7f7s8b4vUR9kJvvimL7ATP4tZc6MXGef3ZpL8nrL+fv49g/oL";

export const publicKey =
  "-----BEGIN CERTIFICATE-----\n" +
  "MIICfDCCAeWgAwIBAgIUWEx+dUA937eaFB1FXxkdnNBRBYMwDQYJKoZIhvcNAQEL\n" +
  "BQAwUDELMAkGA1UEBhMCVVMxCzAJBgNVBAgMAldBMREwDwYDVQQHDAhCZWxsZXZ1\n" +
  "ZTEhMB8GA1UECgwYSW50ZXJuZXQgV2lkZ2l0cyBQdHkgTHRkMB4XDTIyMDIyNTA2\n" +
  "MzUyNFoXDTIyMDMyNzA2MzUyNFowUDELMAkGA1UEBhMCVVMxCzAJBgNVBAgMAldB\n" +
  "MREwDwYDVQQHDAhCZWxsZXZ1ZTEhMB8GA1UECgwYSW50ZXJuZXQgV2lkZ2l0cyBQ\n" +
  "dHkgTHRkMIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQCp3UycDnTQ48yYrVwi\n" +
  "vbfHpL7JnEfR0SR8khH+t6N9QA5DzJzO1dmtvYVArthVgosaex6HXhgdSeWFrERx\n" +
  "iC3aSMYlLpr3O5kqHz9Nr/5pT01i8NuJONdjD9CHcY2AM1De5Fl0aU1FVvi2MkKM\n" +
  "KgfWu2mMM8FvanS4Prw4i1fZPQIDAQABo1MwUTAdBgNVHQ4EFgQUOLVxLF8MZyws\n" +
  "itpWrUm4+G25bFQwHwYDVR0jBBgwFoAUOLVxLF8MZywsitpWrUm4+G25bFQwDwYD\n" +
  "VR0TAQH/BAUwAwEB/zANBgkqhkiG9w0BAQsFAAOBgQA84pMPYdZiTm5MMzaDG+Oo\n" +
  "eYXpmq8wDi9Elb/QN12jmokYlJSdHclplamDT6tbaNCQA/AKOijXOpm4tMADdhL+\n" +
  "jBHJESOERqplivBSlstntjLLbq4/WQfPOmuwPFOJvoZbeS2idyLYD45nuY9yZ81K\n" +
  "soG/tPcRnxPRXr7gg9h74w==\n" +
  "-----END CERTIFICATE-----";

export const privateKey =
  "-----BEGIN RSA PRIVATE KEY-----\n" +
  "MIICXAIBAAKBgQCp3UycDnTQ48yYrVwivbfHpL7JnEfR0SR8khH+t6N9QA5DzJzO\n" +
  "1dmtvYVArthVgosaex6HXhgdSeWFrERxiC3aSMYlLpr3O5kqHz9Nr/5pT01i8NuJ\n" +
  "ONdjD9CHcY2AM1De5Fl0aU1FVvi2MkKMKgfWu2mMM8FvanS4Prw4i1fZPQIDAQAB\n" +
  "AoGAXP/dVr+Pc2KU/K5FeHvYZ8Sp9CXNKHHSASXUFloid4ufg709yPxKTpYpo41W\n" +
  "whJT6G6p+0EoALkZocL8QhBl0W2TNqh5060TwXLmc6hxnp2QoFxDfueOocGThDn7\n" +
  "YqdBCZc5aRBUhv3fksA2lIDjaGI+/V06ARBaue5JkkW2S90CQQDTfoIJO69x5iiU\n" +
  "LZJH9G3XKU2A8MiGpERxl6Qeu91MmI4y6Lo9I6bma7fBw5AMNQkij8/Gu3dp6p1F\n" +
  "cMU2nHZDAkEAzZwjkp18m1IVprlblMAJs6Ks1+RWYbHxluoSiZDxB1s1YwQJBRa5\n" +
  "U9RfQGuLeHhrOfMEXQvNiKnwNynI93o6fwJARqJ5y5ujfObhppuRv3ZjOPkSaX4B\n" +
  "evZh5Y4/wgP8ZRiOZXJUwRanJ03SkWQ/N9R+uIxPWJBD0ZwJ6qc/Nn4LAQJBAJCq\n" +
  "69ydMq+WceV9RhLDjA/4xeShpKXYrkOhLqnccbrbUhT5Id+SvZNeOib5hIifMdL0\n" +
  "Sn2tcFBYQcyOefim58ECQD3dmbgEdva4VhEQ7NPJe642P/a4dYUpD2e6kAPkoxzd\n" +
  "gGM92rF/HrJse0TleVhkleV5aIpiBkDpRX04lFivBAE=\n" +
  "-----END RSA PRIVATE KEY-----";

export const configBucket = "MockConfigBucket";

export const fakeOrgID = "6102e2b6-e4e6-4651-809a-38d528d0df87";

export const domainsMock = [
  ...Array.from({ length: 3 })
    .fill(0)
    .map(() => ({
      domain: fake.internet.domainName(),
      isVerified: fake.datatype.boolean(),
    })),
  {
    domain: fake.internet.domainName(),
    isVerified: true, // some tests may fail if there is no verified domain
  },
];

export const mockLoginSettings: ILoginSettings = {
  _id: transformToMongoID(fakeOrgID),
  loginOption: LoginOptions.sso,
  publicCertificate:
    "-----BEGIN CERTIFICATE-----\nMIIDqDCCApCgAwIBAgIGAYP21FXJMA0GCSqGSIb3DQEBCwUAMIGUMQswCQYDVQQGEwJVUzETMBEG\nA1UECAwKQ2FsaWZvcm5pYTEWMBQGA1UEBwwNU2FuIEZyYW5jaXNjbzENMAsGA1UECgwET2t0YTEU\nMBIGA1UECwwLU1NPUHJvdmlkZXIxFTATBgNVBAMMDGRldi0xMjgxNDEwNDEcMBoGCSqGSIb3DQEJ\nARYNaW5mb0Bva3RhLmNvbTAeFw0yMjEwMjAxOTE2MzRaFw0zMjEwMjAxOTE3MzRaMIGUMQswCQYD\nVQQGEwJVUzETMBEGA1UECAwKQ2FsaWZvcm5pYTEWMBQGA1UEBwwNU2FuIEZyYW5jaXNjbzENMAsG\nA1UECgwET2t0YTEUMBIGA1UECwwLU1NPUHJvdmlkZXIxFTATBgNVBAMMDGRldi0xMjgxNDEwNDEc\nMBoGCSqGSIb3DQEJARYNaW5mb0Bva3RhLmNvbTCCASIwDQYJKoZIhvcNAQEBBQADggEPADCCAQoC\nggEBALxjslgnW/RRdPZ5A7QK5iZfcoZ5gOgRAWbv9xhI3Pe5IFx7Yl+xDAJMjEPPEcY0ZPoRRdQt\nR2R7iPTHvcH64jtmZ2QX2CkIhVGe+gR20nRYcfMH0Y/fSU9CBjxwqWDEI1ithVSdrEfkqmTv+yOZ\n/4xRUP/MGeQxuxo++cB8ZGdWLSFhgCNVKfXD+hkbne2YDXvv2HpQI+UTA7QcxYkAzsd/bt3Qgyt5\nn9PfHAjGfw20TgaTORPQuOhYET62xNzF5WeXZwFZ3ov6txYLesWpamCTqOLMuSf2jk4Cwo4okBEo\nTOmRPEHY53IhKDqC0+MoFC2hnihFH6aF6DNmCu9OVysCAwEAATANBgkqhkiG9w0BAQsFAAOCAQEA\nK8yYAY6qWrE9vyYOOJdmsAOi+GBFi4vS000P1CletOuaohycjUeVHItJcA0dOkCbqv60IP6k3nv4\neR8du6GBAqt0mJkXnLvDPX6E62RJLJL1fpY0SviFPG+BKSdu3kPEv3xk6t3oNtNSXPHzNSyRwnxH\nc71ZaeDqRcLDhdZDZHQ5ct1z2pIRMZBlpTbaskL7ffhe7vZgRNCw67KZOkNaeQctAwfOfXNsCVPf\nXOkhC+kyNuuOIFM/T0BQSRxqZkSAcQaG3oBEKFhohUC/8z+sY4V8zEjPjkNtfp4k+aE4CG6u1+u7\nFwCDbVVyfucHHRIJMi5sRAk06mz9ROzvHBRpig==\n-----END CERTIFICATE-----",
  identityProvider: "okta",
  issuer: fake.internet.domainName() + "/" + fake.string.uuid(),
  identityProviderSSOUrl:
    "https://dev-12814104.okta.com/app/dev-12814104_centerstagestable_1/exk6xkwqcqvqy8LsT5d7/sso/saml",
  allowedDomains: domainsMock,
  ID: fakeOrgID,
};

export class MockSecretsManager {
  getSecretValue(params: { SecretId: string }) {
    return {
      promise: function () {
        if (params.SecretId === "tmc-signing-key.dev.spotnana") {
          return {
            SecretString: `{"key": "${testKeyBase64Encoded}","cert509": "${testx509CertBase64Encoded}"}`,
          };
        } else {
          throw new Error("Secrets Manager can't find the specified secret.");
        }
      },
    };
  }

  static createSecret(params: { Description: string; Name: string; SecretString: string }) {
    MockSecretsManager[params.Name] = params.SecretString;
  }
}

export function buildRelayState(token: string | null) {
  const relayState = {
    userPoolId: "us-west",
    providerName: "CenterTestIdP",
    clientId: "fvdfv",
    redirectURI: "https://en.wikipedia.com",
    responseType: "code",
    providerType: "SAML",
    scopes: ["email"],
    state: null,
    codeChallenge: null,
    codeChallengeMethod: null,
    nonce: token,
    serverHostPort: "us-west-2.amazoncognito.com",
    creationTimeSeconds: 1645585469,
    session: null,
    userAttributes: null,
    stateForLinkingSession: false,
  };

  return Utils.base64Encode(`${Utils.base64Encode(JSON.stringify(relayState))}:xxx:3`);
}

export async function sendSAMLRequest(
  callApi: IApiCaller,
  {
    SAMLRequest,
    RelayState,
    token,
    client,
  }: {
    RelayState: string | null;
    SAMLRequest: string | null;
    client?: string | null;
    token?: string | null;
  },
) {
  const request: any = { httpMethod: "GET", url: "/v3.0/saml/sso" };

  request.queryParams = {
    SAMLRequest,
    RelayState,
    token,
    client,
  };

  return await callApi(request);
}

export async function sendSAMLMetadataRequest(callApi: IApiCaller, entityID: string | null) {
  const request: any = { httpMethod: "GET", url: "/v3.0/saml/sso/metadata/{entityid}" };

  request.pathParams = {
    entityid: entityID,
  };

  return await callApi(request);
}

export async function sendSAMLorgIDRequest(
  callApi: IApiCaller,
  orgID: IExpense["orgID"],
): Promise<IHTTPResponse> {
  return await callApi({
    httpMethod: "GET",
    url: "/v3.0/saml/sso/login/{orgid}",
    pathParams: {
      orgid: orgID!,
    },
  });
}

export async function getSAMLSPAuthChallenge(callApi: IApiCaller): Promise<IHTTPResponse> {
  return await callApi({
    httpMethod: "POST",
    url: "/v3.0/saml/sso/authchallenge",
  });
}

export async function SAMLSPAssert(
  callApi: IApiCaller,
  orgID: IExpense["orgID"],
  body: string,
): Promise<IHTTPResponse> {
  return await callApi({
    httpMethod: "POST",
    url: "/v3.0/saml/sso/assert/{orgid}",
    pathParams: {
      orgid: orgID!,
    },
    body,
  });
}

export function mockAuth0Request(options: any) {
  if (options.data.grant_type === "password") {
    const tempPassword = Service.buildTemporaryPassword(LOGIN_ID, VERIFICATION_CODE);

    if (
      options.data.username === LOGIN_ID &&
      (options.data.password === PASSWORD || options.data.password === tempPassword)
    ) {
      return {
        status: 200,
        statusText: "OK",
        data: {
          access_token: "access token goes here",
          expires_in: 15000000,
          refresh_token: "refresh token goes here",
          token_type: "bearer",
        },
      };
    } else {
      throw { status: 403, statusText: "Forbidden" };
    }
  } else {
    return {
      status: 200,
      statusText: "OK",
      data: {
        access_token: "refreshed access token goes here",
        expires_in: 15000000,
        refresh_token: options.data.refresh_token,
        token_type: "bearer",
      },
    };
  }
}

export async function sendAccessTokenRequest(
  callApi: IApiCaller,
  loginID: string | null,
  password: string | null,
) {
  const request: any = { httpMethod: "POST", url: "/v3.0/token" };

  if (loginID) {
    const encodedCredentials = Utils.base64Encode(loginID + ":" + password);

    request.headers = {
      Authorization: `Basic ${encodedCredentials}`,
    };
  }

  return await callApi<{ access_token: string; refresh_token: string }>(request);
}

export async function sendOauth2GetUserInfoRequest(callApi: IApiCaller, token: string) {
  const request: any = {
    httpMethod: "GET",
    url: "/v3.0/oauth2/userinfo",
    headers: {
      Authorization: `bearer ${token}`,
    },
  };

  return await callApi(request);
}

export async function sendRefreshTokenRequest(
  callApi: IApiCaller,
  {
    refreshToken,
    tokenType,
    refreshTokenUserId,
  }: {
    refreshToken: string;
    refreshTokenUserId?: string;
    tokenType?: string;
  },
) {
  const request: any = {
    httpMethod: "POST",
    url: "/v3.0/token",
    body: {
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      refresh_token_user_id: refreshTokenUserId || undefined,
    },
  };

  if (tokenType) {
    request.queryParams = {
      tokenType,
    };
  }

  return await callApi<{ access_token: string }>(request);
}
