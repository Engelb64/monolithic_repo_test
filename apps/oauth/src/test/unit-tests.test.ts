import type { AuthenticationResultType } from "aws-sdk/clients/cognitoidentityserviceprovider";
import * as cheerio from "cheerio";
import * as JWT from "jsonwebtoken";
import { afterAll, describe, expect, vi } from "vitest";

import {
  ApiResponse,
  userAccessBlackoutText,
  userSanctionLockedText,
  Utils,
  type IUser,
} from "@core/common";
import type { FeatureFlags } from "@core/feature-flags/src/server";
import { Expect, type IHTTPResponse } from "@core/test-utils";

import { Cognito } from "../cognito";
import { Service } from "../service";
import { Users as ServiceUsers } from "../Users";
import { MockServiceRequest, Users } from "./external-services";
import { beforeEach, it, setup, SSO_ENDPOINT, teardown } from "./setup-unit-tests";
import {
  buildRelayState,
  fakeOrgID,
  getSAMLSPAuthChallenge,
  LOGIN_ID,
  PASSWORD,
  privateKey,
  samlRequestGood,
  SAMLSPAssert,
  sendAccessTokenRequest,
  sendOauth2GetUserInfoRequest,
  sendRefreshTokenRequest,
  sendSAMLMetadataRequest,
  sendSAMLorgIDRequest,
  sendSAMLRequest,
  VERIFICATION_CODE,
} from "./utils";

const decommissionedOrgEnabled = { enabled: true, message: "this org is decommissioned" };

describe("OAuth Unit Tests", () => {
  beforeEach(setup);
  afterAll(teardown);

  describe("API: OAUTH", () => {
    describe("POST /oauth/token for multi entity and parallel sessions", () => {
      it("should run successfully on single session call", async ({ callApi }) => {
        const response: any = await sendAccessTokenRequest(callApi, LOGIN_ID, PASSWORD);

        expect(response).to.exist;
        expect(response.statusCode).toEqual(200);
        expect(response.body.access_token).to.exist;
        expect(response.body.refresh_token).to.exist;

        const responseRefreshToken = await sendRefreshTokenRequest(callApi, {
          refreshToken: response.body.refresh_token,
          tokenType: "access",
        });

        expect(responseRefreshToken).to.exist;
        expect(responseRefreshToken.statusCode).toEqual(200);
        expect(responseRefreshToken.body?.access_token).to.exist;
        const tokenBody = JSON.parse(
          Utils.base64Decode(responseRefreshToken.body?.access_token.split(".")[1] || ""),
        );
        expect(tokenBody.token_use).toEqual("access");
      });

      it("should run successfully on happy path", async ({ ctx }) => {
        vi.spyOn(Cognito, "updateRefreshTokenUserID").mockResolvedValue();
        vi.spyOn(Cognito, "refreshToken").mockResolvedValue({
          AuthenticationResult: "authToken" as unknown as AuthenticationResultType,
        });
        vi.spyOn(Service, "getUserFromToken").mockReturnValue("expectedUserID");

        const result = await Service.getRefreshToken({
          user: { loginID: "loginID" } as IUser,
          refreshTokenUserID: "expectedUserID",
          refreshToken: "refreshToken",
          tokenType: "tokenType",
          ctx,
        });
        expect(result).toEqual("authToken");
      });

      it(
        "should successfully handle id mismatch and return token",
        { timeout: 5000 },
        async ({ ctx }) => {
          vi.spyOn(Cognito, "updateRefreshTokenUserID").mockResolvedValue();
          vi.spyOn(Cognito, "refreshToken")
            .mockResolvedValueOnce({
              AuthenticationResult: "authTokenWithMismatch" as unknown as AuthenticationResultType,
            })
            .mockResolvedValueOnce({
              AuthenticationResult: "authToken" as unknown as AuthenticationResultType,
            });

          vi.spyOn(Service, "getUserFromToken")
            .mockReturnValueOnce("mismatchUserID")
            .mockReturnValueOnce("expectedUserID");

          const result = await Service.getRefreshToken({
            user: { loginID: "loginID" } as IUser,
            refreshTokenUserID: "expectedUserID",
            refreshToken: "refreshToken",
            tokenType: "tokenType",
            ctx,
          });
          expect(result).toEqual("authToken");
        },
      );

      it(
        "should retry to handle id missmatch but if it is not successful, throw the error",
        { timeout: 5000 },
        async ({ ctx }) => {
          const refreshStub = vi.spyOn(Cognito, "updateRefreshTokenUserID").mockResolvedValue();
          vi.spyOn(Cognito, "refreshToken").mockResolvedValue({
            AuthenticationResult: "authTokenWithMismatch" as unknown as AuthenticationResultType,
          });
          vi.spyOn(Service, "getUserFromToken").mockReturnValue("mismatchUserID");
          vi.spyOn(ApiResponse, "invalidRequest").mockReturnValue(
            new Error("Invalid refresh token") as unknown as ApiResponse,
          );

          try {
            await Service.getRefreshToken({
              user: { loginID: "loginID" } as IUser,
              refreshTokenUserID: "expectedUserID",
              refreshToken: "refreshToken",
              tokenType: "tokenType",
              ctx,
            });
            throw new Error("Expected error not thrown");
          } catch (error) {
            // @ts-expect-error TS18046
            expect(error.message).toEqual("Invalid refresh token");

            expect(refreshStub).toHaveBeenLastCalledWith(expect.anything(), expect.anything(), "");
          }
        },
      );
    });

    describe("POST /oauth/token", () => {
      it("should return 400 'Invalid request...' when no authorization header is passed", async ({
        callApi,
      }) => {
        const response = await sendAccessTokenRequest(callApi, null, null);

        expect(response).to.exist;
        expect(response.statusCode).toEqual(400);
      });

      it("should return 403 'Forbidden...' when the credentials are incorrect", async ({
        callApi,
      }) => {
        const response = await sendAccessTokenRequest(callApi, LOGIN_ID, "invalid password");

        expect(response).to.exist;
        expect(response.statusCode).toEqual(403);
      });

      it("should return 200 and access token when user has loginRestricted = false", async ({
        callApi,
      }) => {
        MockServiceRequest.setMockResponse("/v3.0/private", () => {
          return {
            ID: Users.allUsers[0]?.ID,
            orgID: Users.allUsers[0]?.orgID,
            firstName: "user",
            lastName: "user",
            loginRestricted: false,
          };
        });

        const response = await sendAccessTokenRequest(callApi, LOGIN_ID, PASSWORD);

        MockServiceRequest.resetMockResponse("/v3.0/private");

        expect(response).to.exist;
        expect(response.statusCode).toEqual(200);
        expect(response.body?.access_token).to.exist;
        expect(response.body?.refresh_token).to.exist;

        const responseRefreshToken = await sendRefreshTokenRequest(callApi, {
          refreshToken: response.body!.refresh_token,
        });

        expect(responseRefreshToken).to.exist;
        expect(responseRefreshToken.statusCode).toEqual(200);
        expect(responseRefreshToken.body?.access_token).to.exist;

        const tokenBody = JSON.parse(
          Utils.base64Decode(responseRefreshToken.body?.access_token.split(".")[1] || ""),
        );
        expect(tokenBody.token_use).toEqual("id");
      });

      it("should return 200 and access token when user has loginRestricted not defined", async ({
        callApi,
      }) => {
        MockServiceRequest.setMockResponse("/v3.0/private", () => {
          return {
            ID: Users.allUsers[0]?.ID,
            orgID: Users.allUsers[0]?.orgID,
            firstName: "user",
            lastName: "user",
            // without loginRestricted
          };
        });

        const response = await sendAccessTokenRequest(callApi, LOGIN_ID, PASSWORD);

        MockServiceRequest.resetMockResponse("/v3.0/private");

        expect(response).to.exist;
        expect(response.statusCode).toEqual(200);
        expect(response.body?.access_token).to.exist;
        expect(response.body?.refresh_token).to.exist;

        const responseRefreshToken = await sendRefreshTokenRequest(callApi, {
          refreshToken: response.body!.refresh_token,
        });

        expect(responseRefreshToken).to.exist;
        expect(responseRefreshToken.statusCode).toEqual(200);
        expect(responseRefreshToken.body?.access_token).to.exist;

        const tokenBody = JSON.parse(
          Utils.base64Decode(responseRefreshToken.body?.access_token.split(".")[1] || ""),
        );
        expect(tokenBody.token_use).toEqual("id");
      });

      it("should return 200 and access token when refreshing the token", async ({ callApi }) => {
        const response: any = await sendAccessTokenRequest(callApi, LOGIN_ID, PASSWORD);

        expect(response).to.exist;
        expect(response.statusCode).toEqual(200);
        expect(response.body.access_token).to.exist;
        expect(response.body.refresh_token).to.exist;

        const responseRefreshToken = await sendRefreshTokenRequest(callApi, {
          refreshToken: response.body.refresh_token,
        });

        expect(responseRefreshToken).to.exist;
        expect(responseRefreshToken.statusCode).toEqual(200);
        expect(responseRefreshToken.body?.access_token).to.exist;

        const tokenBody = JSON.parse(
          Utils.base64Decode(responseRefreshToken.body?.access_token.split(".")[1] || ""),
        );
        expect(tokenBody.token_use).toEqual("id");
      });

      it('should return 200 and token of type "access" when sending a refresh token and tokenType query param', async ({
        callApi,
      }) => {
        const response: any = await sendAccessTokenRequest(callApi, LOGIN_ID, PASSWORD);

        expect(response).to.exist;
        expect(response.statusCode).toEqual(200);
        expect(response.body.access_token).to.exist;
        expect(response.body.refresh_token).to.exist;

        const responseRefreshToken = await sendRefreshTokenRequest(callApi, {
          refreshToken: response.body.refresh_token,
          tokenType: "access",
        });

        expect(responseRefreshToken).to.exist;
        expect(responseRefreshToken.statusCode).toEqual(200);
        expect(responseRefreshToken.body?.access_token).to.exist;
        const tokenBody = JSON.parse(
          Utils.base64Decode(responseRefreshToken.body?.access_token.split(".")[1] || ""),
        );
        expect(tokenBody.token_use).toEqual("access");
      });

      it("should determine that a 6-digit password is a verification code", async ({ callApi }) => {
        const response = await sendAccessTokenRequest(callApi, LOGIN_ID, VERIFICATION_CODE);

        expect(response).to.exist;
        expect(response.statusCode).toEqual(200);
        expect(response.body?.access_token).to.exist;
        expect(response.body?.refresh_token).to.exist;
      });

      it("should return 403 with specific message when user has loginRestricted = true", async ({
        callApi,
      }) => {
        vi.spyOn(ServiceUsers, "getUsersByLoginID").mockResolvedValue([
          {
            ID: "0fewfj",
            orgID: fakeOrgID,
            firstName: "user",
            lastName: "user",
            loginRestricted: true,
          },
        ] as IUser[]);

        const response = await sendAccessTokenRequest(callApi, LOGIN_ID, PASSWORD);

        expect(response).to.exist;
        expect(response.statusCode).toEqual(403);
      });
    });

    describe("GET /oauth2/userinfo", () => {
      it("should return 400 'Invalid request...' when `id` Authorization token header is passed", async ({
        callApi,
      }) => {
        const idToken =
          "eyJraWQiOiJoOUJFbndmTWJheVhjTHlVcis4eE1pTGRZd09iRmZUWGVITXJLM2ticlA0PSIsImFsZyI6IlJTMjU2In0.eyJzdWIiOiJhOTE4NGVhMC1lYTNmLTQ5ODAtYjAyYS00OGEzOWM4OGVlOTAiLCJjdXN0b206cm9sZXMiOiJGTSxTUCxFQSxleHBlbnNlRGVsZWdhdGUiLCJpc3MiOiJodHRwczpcL1wvY29nbml0by1pZHAudXMtd2VzdC0yLmFtYXpvbmF3cy5jb21cL3VzLXdlc3QtMl8wN0NMdGZrYW0iLCJjdXN0b206b3JnbmFtZSI6Ikphc29uIFN0YWdlIE9yZyIsImNvZ25pdG86dXNlcm5hbWUiOiJhOTE4NGVhMC1lYTNmLTQ5ODAtYjAyYS00OGEzOWM4OGVlOTAiLCJjdXN0b206dXNlcmlkIjoiNjAxNzZmMWVjNTJmOWUwMDZhZjQ0OGFlIiwib3JpZ2luX2p0aSI6IjhkZmM0MjUwLTEyZjUtNDhmYy04MjU3LThiMWI0MGViODM5MSIsImF1ZCI6IjJ0OGc0YW1taDBwMXJibGdnYWYzbTkwa3QwIiwiZXZlbnRfaWQiOiIwMTUxMTA0NC1kNWFjLTQxMmQtOThiZS1hYjY1OGUxZDRlNmMiLCJ0b2tlbl91c2UiOiJpZCIsImF1dGhfdGltZSI6MTY4OTcwMjI5MSwibmFtZSI6Ik1hbmFnZXIsIEZpbmFuY2UiLCJjdXN0b206c2FuZGJveCI6ImZhbHNlIiwiY3VzdG9tOm9yZ2lkIjoiMjgwNTA1MjEtZTY4Yy00YzM2LWIxZDMtMzllNTI1M2QyMGIxIiwiZXhwIjoxNjg5ODM2NTQyLCJpYXQiOjE2ODk4MzI5NDIsImp0aSI6ImM4Y2JlNDJjLWFlYmMtNDFlZC1hODhlLTQzNGUwNjA5YzA5MCIsImVtYWlsIjoiamFzb25ydWxlc0BnZXRjZW50ZXIuY29tIn0.RHYtprT4MvId8oXdgqEjt2jshn1isydGx-bxr8kJNf15l7mX99Q4nWElg5Zm1S9I_8NchaKGoeGhrus4eWyRj23cLeRfLBm-thngy_f387v3hGu7XdOe9yUbW5pRf011LQneoRa2omFYWAIq9l9VTDlCbcHEpbDsmu3JVO-xzbQfKP21cxVy6G6G0Y_8NCKJElF67EyaHHh6yATlVfwjf2_mbglrXQeZH-hm1ImSviKIFsh3pEPQm8ru4dRu0D9rRVcmEZqoixX0W8wrNN7_yDlj4lr2yYi2rYAcQ6uG0j54o7sVDvKFb6BqVWHIeX0FmmRfe36oGPGkA_B-wrcekg";
        const response = await sendOauth2GetUserInfoRequest(callApi, idToken);

        expect(response).to.exist;
        expect(response.statusCode).toEqual(400);
      });

      it("should return 200 and access token when `access` Authorization token header is passed", async ({
        callApi,
      }) => {
        const idToken =
          "eyJraWQiOiJyN3VMa3BkaWEzN3N6S1NWZkpjcFpLdnN3Z1wvWFh2UEt3WHBEbkN5K3FDST0iLCJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJhOTE4NGVhMC1lYTNmLTQ5ODAtYjAyYS00OGEzOWM4OGVlOTAiLCJpc3MiOiJodHRwczpcL1wvY29nbml0by1pZHAudXMtd2VzdC0yLmFtYXpvbmF3cy5jb21cL3VzLXdlc3QtMl8wN0NMdGZrYW0iLCJjbGllbnRfaWQiOiIydDhnNGFtbWgwcDFyYmxnZ2FmM205MGt0MCIsIm9yaWdpbl9qdGkiOiI4ZGZjNDI1MC0xMmY1LTQ4ZmMtODI1Ny04YjFiNDBlYjgzOTEiLCJldmVudF9pZCI6IjAxNTExMDQ0LWQ1YWMtNDEyZC05OGJlLWFiNjU4ZTFkNGU2YyIsInRva2VuX3VzZSI6ImFjY2VzcyIsInNjb3BlIjoiYXdzLmNvZ25pdG8uc2lnbmluLnVzZXIuYWRtaW4iLCJhdXRoX3RpbWUiOjE2ODk3MDIyOTEsImV4cCI6MTY4OTgzNjI1OCwiaWF0IjoxNjg5ODMyNjU5LCJqdGkiOiJhMjVjYTFlYS0yMTBiLTQ4MDYtOTYwYi0yOWZlYWU3ZTM5NjMiLCJ1c2VybmFtZSI6ImE5MTg0ZWEwLWVhM2YtNDk4MC1iMDJhLTQ4YTM5Yzg4ZWU5MCJ9.ayV1l1ga7TMHK8lk2_YeQIz4vdNgMJ3UBULCRwd8UgBWrYmBle2e3X9h8HO42lHTJwi6ISrIqO0qNcQIvLP-Y6DjbgjtXwGxDMlzPGYvlqSyZ9H7elA2bsYxkazMyALsgShm_ZMuJ4zt20Cvv5L8qWY4iEHgU23f6A8PTI2LwEflopXOwNrqB796zvozBSeGdPPdhYbTYKIEeMkkujFOm3tOt_RXgK1sVKXK7Hct4N6UppAZgDv-OibOXjTM6DKAURvtms39mE0uUsdKYyJzf0BSQVtOSGVFhj8D-9NetjXh2FPifrAic3wW2-LV3EnvJcqTfbYset6-A1_vobOIFg";
        const response = await sendOauth2GetUserInfoRequest(callApi, idToken);

        expect(response).to.exist;
        expect(response.statusCode).toEqual(200);
      });
    });
  });

  describe("API: SAML", () => {
    describe("GET /saml/sso", () => {
      it("should return 400 'Invalid request...' when no SAMLRequest is passed", async ({
        callApi,
      }) => {
        const response = await sendSAMLRequest(callApi, {
          SAMLRequest: null,
          RelayState: null,
        });

        expect(response).to.exist;
        expect(response.statusCode).toEqual(400);
      });

      it("should return 400 'Invalid request...' when no RelayState is passed", async ({
        callApi,
      }) => {
        const response = await sendSAMLRequest(callApi, {
          SAMLRequest: "",
          RelayState: null,
        });

        expect(response).to.exist;
        expect(response.statusCode).toEqual(400);
      });

      it("should return 400 'Invalid request...' when SAMLRequest is malformed", async ({
        callApi,
      }) => {
        const token = JWT.sign(
          {
            exp: Math.floor(Date.now() / 1000) + 60 * 60,
            sub: "auth0|0fewfj",
            iss: "https://packmule.auth0.com",
          },
          privateKey,
          { algorithm: "RS256", allowInsecureKeySizes: true },
        );

        const response = await sendSAMLRequest(callApi, {
          SAMLRequest: "randomstringhere",
          RelayState: "somerelaystate",
          token,
        });

        expect(response).to.exist;
        expect(response.statusCode).toEqual(400);
      });

      it("should return 403 when auth token is from unknown user", async ({ callApi }) => {
        const token = JWT.sign(
          {
            exp: Math.floor(Date.now() / 1000) + 60 * 60,
            sub: "auth0|unknownUserID",
            iss: "https://packmule.auth0.com",
          },
          privateKey,
          { algorithm: "RS256", allowInsecureKeySizes: true },
        );

        const response: any = await sendSAMLRequest(callApi, {
          SAMLRequest: samlRequestGood,
          RelayState: buildRelayState(token),
          token,
        });

        expect(response).to.exist;
        expect(response.statusCode).toEqual(403);
      });

      it("should return 302 when token isn't passed and return default domain", async ({
        callApi,
      }) => {
        const response: any = await sendSAMLRequest(callApi, {
          SAMLRequest: samlRequestGood,
          RelayState: buildRelayState(null),
        });

        expect(response).to.exist;
        expect(response.statusCode).toEqual(302);
      });

      it("should return 403 when token isn't valid", async ({ callApi }) => {
        const response: any = await sendSAMLRequest(callApi, {
          SAMLRequest: samlRequestGood,
          RelayState: buildRelayState("dosifjsdoj"),
          token: "dosifjsdoj",
        });

        expect(response).to.exist;
        expect(response.statusCode).toEqual(403);
      });

      it("should return 200 and redirect page when token is passed", async ({ callApi }) => {
        const token = JWT.sign(
          {
            exp: Math.floor(Date.now() / 1000) + 60 * 60,
            sub: "auth0|0fewfj",
            iss: "https://packmule.auth0.com",
          },
          privateKey,
          { algorithm: "RS256", allowInsecureKeySizes: true },
        );

        const response: any = await sendSAMLRequest(callApi, {
          SAMLRequest: samlRequestGood,
          RelayState: buildRelayState(token),
          token,
        });

        expect(response).to.exist;
        expect(response.statusCode).toEqual(200);

        const $ = cheerio.load(response.body);
        const form = $("#hiddenform");
        const parsedHTML = {
          SAMLResponse: form.find("#SAMLResponse").attr("value"),
          relayState: form.find("#RelayState").attr("value"),
          redirectURL: form.attr("action"),
        };

        expect(parsedHTML.SAMLResponse).to.exist;
        expect(parsedHTML.relayState).to.exist;
        expect(parsedHTML.redirectURL).to.exist;
      });
    });

    describe("GET /saml/sso/metadata", () => {
      it("should return 400 'Invalid request...' when no SAMLRequest is passed", async ({
        callApi,
      }) => {
        const response = await sendSAMLMetadataRequest(callApi, null);

        expect(response).to.exist;
        expect(response.statusCode).toEqual(400);
      });

      it("should return 400 'Invalid request...' when unknown entityID is used", async ({
        callApi,
      }) => {
        const response = await sendSAMLMetadataRequest(callApi, "randomstringhere");

        expect(response).to.exist;
        expect(response.statusCode).toEqual(400);
      });

      it("should return 200 and access token when refreshing the token", async ({
        callApi,
        ctx,
      }) => {
        ctx.user = {
          ...ctx.user,
          emailAddress: "user@test.com",
          firstName: "User",
          lastName: "Test",
        };
        const response: any = await sendSAMLMetadataRequest(callApi, "spotnana");

        expect(response).to.exist;
        expect(response.statusCode).toEqual(200);
      });
    });

    describe("GET /saml/sso/login/{orgid}", () => {
      it("shall receive login redirect link on happy scenario", async ({ callApi, ctx }) => {
        ctx.user = {
          ...ctx.user,
          emailAddress: "user@test.com",
          firstName: "User",
          lastName: "Test",
          orgID: "6102e2b6-e4e6-4651-809a-38d528d0df87",
        };
        const response: IHTTPResponse = await sendSAMLorgIDRequest(callApi, ctx.user.orgID);

        expect(response).to.exist;
        expect(response.statusCode).toEqual(302);
        expect(response.headers?.Location).to.include(
          "https://dev-12814104.okta.com/app/dev-12814104_centerstagestable_1",
        );
      });

      it("shall fail if no orgID provided", async ({ callApi, ctx }) => {
        ctx.user = {
          ...ctx.user,
          emailAddress: "user@test.com",
          firstName: "User",
          lastName: "Test",
          orgID: "",
        };

        const response: IHTTPResponse = await sendSAMLorgIDRequest(callApi, ctx.user.orgID);

        expect(response).to.exist;
        expect(response.statusCode).toEqual(400);
        expect(response.body.errorMessage).toEqual(
          "Invalid request. Missing required parameter 'orgid'.",
        );
      });
      it("shall fail if login settings are not available for this orgID", async ({
        callApi,
        ctx,
      }) => {
        ctx.user = {
          ...ctx.user,
          emailAddress: "user@test.com",
          firstName: "User",
          lastName: "Test",
          orgID: "5102e2b6-e4e6-4651-809a-38d528d0df87",
        };

        const response: IHTTPResponse = await sendSAMLorgIDRequest(callApi, ctx.user.orgID);

        expect(response).to.exist;
        expect(response.statusCode).toEqual(400);
        expect(response.body.errorMessage).to.exist;
        expect(response.body.errorMessage).to.include(
          "Invalid request. SSO is not enabled for this organization",
        );
      });
      it("shall fail sso is not enabled for organization", async ({ callApi, ctx }) => {
        ctx.user = {
          ...ctx.user,
          emailAddress: "user@test.com",
          firstName: "User",
          lastName: "Test",
          orgID: "621a2b97-21a5-4bf9-bddf-d78a23e82618",
        };

        const response: IHTTPResponse = await sendSAMLorgIDRequest(callApi, ctx.user.orgID);

        expect(response).to.exist;
        expect(response.statusCode).toEqual(400);
        expect(response.body.errorMessage).toEqual(
          "Invalid request. SSO is not enabled for this organization",
        );
      });

      it("should return frontegg login redirect url for flag enabled orgs", async ({
        callApi,
        ctx,
      }) => {
        Expect.exists(ctx?.params?.featureFlags);
        vi.spyOn(ctx.params.featureFlags, "getFlagValue").mockImplementation(
          (_flagContext, flagName) => {
            if (flagName === "migration-cognito-to-frontegg") {
              return Promise.resolve("live");
            }
            if (flagName === "release-frontegg-integration") {
              return Promise.resolve(true);
            }
            return Promise.resolve(true);
          },
        );

        ctx.user = {
          ...ctx.user,
          emailAddress: "user@test.com",
          firstName: "User",
          lastName: "Test",
          orgID: "6102e2b6-e4e6-4651-809a-38d528d0df87",
        };

        const response: IHTTPResponse = await sendSAMLorgIDRequest(callApi, ctx.user.orgID);

        expect(response).to.exist;
        expect(response.statusCode).toEqual(302);
        expect(response.headers?.Location).to.include(SSO_ENDPOINT);
      });
    });

    describe("POST /saml/sso/authchallenge", () => {
      it("should return 403 'Forbidden...' when the frontegg flag is enabled", async ({
        callApi,
        ctx,
      }) => {
        // @ts-expect-error TS2345
        vi.spyOn(ctx?.params?.featureFlags, "getFlagValue").mockResolvedValue(true);

        ctx.user = {
          ...ctx.user,
          emailAddress: "user@test.com",
          firstName: "User",
          lastName: "Test",
          orgID: "621a2b97-21a5-4bf9-bddf-d78a23e82618",
        };
        const response: IHTTPResponse = await getSAMLSPAuthChallenge(callApi);
        expect(response).to.exist;
        expect(response.body?.errorMessage).toEqual(
          "Forbidden. Frontegg is enabled for this organization",
        );
        expect(response.statusCode).toEqual(403);
      });
    });

    describe("POST /saml/sso/assert/{orgid}", () => {
      it("should return forwarded assertion and frontegg true when the flag is enabled", async ({
        callApi,
        ctx,
      }) => {
        Expect.exists(ctx?.params?.featureFlags);
        vi.spyOn(ctx.params.featureFlags, "getFlagValue").mockImplementation(
          (_flagContext, flagName) => {
            if (flagName === "migration-cognito-to-frontegg") {
              return Promise.resolve("live");
            }
            if (flagName === "release-frontegg-integration") {
              return Promise.resolve(true);
            }
            return Promise.resolve(true);
          },
        );
        ctx.user = {
          ...ctx.user,
          emailAddress: "user@test.com",
          firstName: "User",
          lastName: "Test",
          orgID: "621a2b97-21a5-4bf9-bddf-d78a23e82618",
        };
        const response: IHTTPResponse = await SAMLSPAssert(
          callApi,
          ctx.user.orgID,
          "SAMLResponse=testSAMLResponse&RelayState=testRelayState",
        );
        expect(JSON.stringify(response.body.errorMessage)).to.not.exist;
        expect(response).to.exist;
        expect(response.statusCode).toEqual(200);
        expect(response.body?.frontegg).toEqual(true);
        expect(response.body?.RelayState).toEqual("testRelayState");
        expect(response.body?.SAMLResponse).toEqual("testSAMLResponse");
      });
    });
  });

  describe("POST /switch-org (Multi Entity)", () => {
    it("should throw invalid request if validation fails", async ({ callApi }) => {
      const request = {
        httpMethod: "POST",
        url: "/v3.0/switch-org",
        body: { orgID: "" },
      };
      const response = await callApi<{ errorMessage: string }>(request);
      expect(response.statusCode).toEqual(400);
      expect(response.body?.errorMessage).toEqual("Invalid request. Invalid orgID");
    });

    it("should throw invalid request for invalid orgID", async ({ callApi }) => {
      const request = {
        httpMethod: "POST",
        url: "/v3.0/switch-org",
        body: { orgID: "invalid" },
      };
      const response = await callApi<{ errorMessage: string }>(request);
      expect(response.statusCode).toEqual(400);
      expect(response.body?.errorMessage).toEqual("Invalid request. Invalid orgID");
    });

    it("should return token when user switches organization successfully", async ({ callApi }) => {
      const request = {
        httpMethod: "POST",
        url: "/v3.0/switch-org",
        body: { orgID: fakeOrgID },
      };
      const response = await callApi<{ access_token: string }>(request);
      expect(response.statusCode).toEqual(200);
      expect(response.body?.access_token).toEqual("new_access_token");
    });

    it("should enforce kill-switch flags when switching orgs", async ({ callApi }) => {
      vi.spyOn(Service, "getAllFeatureFlags").mockResolvedValue({
        "kill-switch-decommissioned-org": decommissionedOrgEnabled,
      } as FeatureFlags);

      const request = {
        httpMethod: "POST",
        url: "/v3.0/switch-org",
        body: { orgID: fakeOrgID },
      };
      const response = await callApi<{ access_token: string }>(request);
      expect(response.statusCode).toEqual(403);
      expect(response.body).toEqual({
        errorMessage: ApiResponse.forbidden(decommissionedOrgEnabled.message, {
          useExactMessage: true,
        }).body,
      });
    });
  });

  describe("enforceKillSwitchFlags", () => {
    it("should return void and not throw if kill switch flags are disabled", async () => {
      const result = await Service.enforceKillSwitchFlags({
        featureFlags: {
          "kill-switch-user-access-blackout": false,
          "kill-switch-user-sanction-lock": false,
          "kill-switch-decommissioned-org": { enabled: false, message: "" },
        } as FeatureFlags,
      });

      expect(result).to.be.undefined;
    });

    it("should throw forbidden with `kill-switch-decommissioned-org` message if other kill switches are disabled", async () => {
      await expect(
        async () =>
          await Service.enforceKillSwitchFlags({
            featureFlags: {
              "kill-switch-user-access-blackout": false,
              "kill-switch-user-sanction-lock": false,
              "kill-switch-user-sanction-pending-verification": false,
              "release-user-sanction-info-request": false,
              "kill-switch-decommissioned-org": decommissionedOrgEnabled,
            } as FeatureFlags,
          }),
      ).rejects.toThrowError(
        expect.objectContaining({
          statusCode: 403,
          body: decommissionedOrgEnabled.message,
        }),
      );
    });

    it("should throw forbidden with `kill-switch-user-access-blackout` text if enabled", async () => {
      await expect(
        async () =>
          await Service.enforceKillSwitchFlags({
            featureFlags: {
              "kill-switch-user-access-blackout": true,
              "kill-switch-user-sanction-lock": true,
              "kill-switch-decommissioned-org": decommissionedOrgEnabled,
            } as FeatureFlags,
          }),
        "Should use access-blackout text before sanction-lock text",
      ).rejects.toThrowError(
        expect.objectContaining({
          statusCode: 403,
          body: userAccessBlackoutText,
        }),
      );
    });

    it("should throw and if the `kill-switch-user-sanction-lock` flag is enabled", async () => {
      await expect(
        async () =>
          await Service.enforceKillSwitchFlags({
            featureFlags: {
              "kill-switch-user-access-blackout": false,
              "kill-switch-user-sanction-lock": true,
            } as FeatureFlags,
          }),
      ).rejects.toThrowError(
        expect.objectContaining({
          statusCode: 451,
          body: {
            errorMessage: userSanctionLockedText,
          },
        }),
      );
    });

    it("should throw 451 and if the `kill-switch-user-sanction-pending-verification` flag is enabled", async () => {
      await expect(
        async () =>
          await Service.enforceKillSwitchFlags({
            featureFlags: {
              "kill-switch-user-access-blackout": false,
              "kill-switch-user-sanction-lock": false,
              "kill-switch-user-sanction-pending-verification": true,
              "release-user-sanction-info-request": false,
            } as FeatureFlags,
          }),
      ).rejects.toThrowError(
        expect.objectContaining({
          statusCode: 451,
          body: {
            errorMessage: userSanctionLockedText,
          },
        }),
      );
    });

    it("should not throw if the `kill-switch-user-sanction-pending-verification` and `release-user-sanction-info-request` flags are enabled", async () => {
      const result = await Service.enforceKillSwitchFlags({
        featureFlags: {
          "kill-switch-user-access-blackout": false,
          "kill-switch-user-sanction-lock": false,
          "kill-switch-user-sanction-pending-verification": true,
          "release-user-sanction-info-request": true,
        } as FeatureFlags,
      });
      expect(result).to.be.undefined;
    });
  });
});
