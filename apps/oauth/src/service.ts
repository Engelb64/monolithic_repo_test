import { promisify } from "util";
import * as JWT from "jsonwebtoken";
import jwkToPem from "jwk-to-pem";
import decode from "jwt-decode";
import * as _ from "lodash";
import saml2 from "saml2-js";
import samlp from "samlp";

import {
  ApiResponse,
  CIDError,
  FeatureTogglesV2,
  userAccessBlackoutText,
  userSanctionLockedText,
  Utils,
  type Api,
  type IApiResponse,
  type IContext,
  type IUser,
} from "@core/common";
import type { FeatureFlags } from "@core/feature-flags/src/server";
import { Trace } from "@core/logger";
import type { IAuth0Config } from "@core/service";

import { Cognito } from "./cognito";
import { Mongo } from "./mongo";
import { fronteggUserTokenPayloadSchema } from "./schemas";
import { LoginOptions, type ILoginSettings, type ILoginSettingsAllowedDomain } from "./types";
import { Users as UsersService } from "./Users";

export type ISAMLRequest = {
  query: {
    RelayState: string;
    SAMLRequest: string;
    token: string;
  };
};

export type IUserLoginCheck = Pick<IUser, "emailAddress" | "ID" | "orgID">;

type DecodedIdToken = {
  "custom:orgid": string;
  "custom:userid": string;
  email: string;
};

export class Service {
  private static async getCognitoToken(
    ctx: IContext,
    username: string,
    password: string,
  ): Promise<any> {
    const res = await Cognito.getTokenFor(username, password, ctx);
    const authToken = res.AuthenticationResult;
    return {
      // @ts-expect-error TS18048
      access_token: authToken.IdToken,
      // @ts-expect-error TS18048
      expires_in: authToken.ExpiresIn,
      // @ts-expect-error TS18048
      refresh_token: authToken.RefreshToken,
      // @ts-expect-error TS18048
      token_type: authToken.TokenType,
    };
  }

  //region OAuth 2.0 Endpoints
  static async requestToken(event: any, ctx: IContext): Promise<IApiResponse> {
    ctx.logger.verbose("Obtaining OAuth token...");

    const credentials = this.getCredentials(event, ctx);

    const redirectOrgID: string | null = event?.queryParams?.orgid || null;

    // @ts-expect-error TS18048
    const email = credentials.loginID.trim().toLowerCase();
    const emailDomain = email.split("@").pop();
    let loginSettings: ILoginSettings;

    try {
      // @ts-expect-error TS2345
      loginSettings = await Mongo.getLoginSettingsByEmailDomain(ctx, emailDomain);
    } catch (err) {
      ctx.logger.error(
        "Error - oauth/service.ts/requestToken - failed to get login settings by email domain",
        {
          error: CIDError.exposeErrorProperties(err),
        },
      );
      throw ApiResponse.serverError(err);
    }

    if (Service.isSSOEnabledAndFullySetup(loginSettings)) {
      let shouldSignInWithSSO = true;

      // @ts-expect-error TS2345
      if (["getcenter.com", "centeropex.com"].includes(emailDomain)) {
        let centerUserOrgs: Awaited<ReturnType<typeof UsersService.getUsersByLoginID>> | undefined;
        try {
          centerUserOrgs = await UsersService.getUsersByLoginID(ctx, email);
        } catch (e) {
          // @ts-expect-error TS18046
          if (e.statusCode !== 404) throw e;
        }

        // If it's our prod org ID or dev/stage test org allow logging in with sso
        // Otherwise, it's our support account who wants to sign in into a customer's org
        // or a developer or center employee who just wants to sign in with their email
        if (!_.map(centerUserOrgs, "orgID").includes(Service.getCenterSSOOrgID(ctx))) {
          shouldSignInWithSSO = false;
        }
      }

      if (shouldSignInWithSSO && !_.get(event, "queryParams.doesclientsupportssso")) {
        // Mobile or web client which doesn't support SSO. Throw an error
        throw ApiResponse.invalidRequest(
          "SSO is not supported by this client. Please update your app or refresh the page.",
        );
      }

      if (shouldSignInWithSSO) {
        const [publicKey, privateKey] = await Service.getSPCertificates(ctx);
        const spOptions = {
          entity_id: `${Service.getFrontendBaseUrl(ctx)}/sso/metadata/${loginSettings.ID}`,
          private_key: privateKey,
          certificate: publicKey,
          assert_endpoint: `${Service.getFrontendBaseUrl(ctx)}/sso/signin/${loginSettings.ID}`,
          allow_unencrypted_assertion: true,
        };
        const sp = new saml2.ServiceProvider(spOptions);

        const idpOptions = {
          sso_login_url: _.get(loginSettings, "identityProviderSSOUrl"),
          sso_logout_url: _.get(loginSettings, "identityProviderSSOUrl"),
          certificates: _.get(loginSettings, "publicCertificate"),
        };
        const idp = new saml2.IdentityProvider(idpOptions);

        try {
          const loginUrl = await promisify(sp.create_login_request_url).call(sp, idp, {});
          return ApiResponse.ok({
            shouldRedirectToSSO: true,
            loginUrl,
          });
        } catch (err) {
          ctx.logger.error(
            "Error - oauth/service.ts/requestToken - failed to create login request url",
            {
              error: CIDError.exposeErrorProperties(err),
            },
          );
          throw ApiResponse.serverError(err);
        }
      }
    }

    const { password, loginID } = credentials;

    //NOTE: This code is a workaround until the auth system we eventually stick with
    //supports one-time passwords and verification codes!
    //
    //If the password is 6 digits, we can assume it is a verification code, since our password policy
    //requires strong passwords with characters, numbers and symbols. If we detect a verification code,
    //then we can derive the last temporary password from it
    // @ts-expect-error TS18048
    if (password.length === 6 && !Number.isNaN(password)) {
      ctx.logger.verbose("Password appears to be a verification code.");

      //Replace the verification code passed in the password with the dynamic password.
      // @ts-expect-error TS2345
      credentials.password = this.buildTemporaryPassword(loginID, password);
    } else {
      ctx.logger.verbose("Password is not a verification code.");
    }

    try {
      const { userData, isChanged } = await Service.getRequestedOrgInfo(ctx, {
        loginID: email,
        redirectOrgID,
      });

      await Service.enforceUserAccessBlackoutIfApplicable({
        ctx,
        user: {
          emailAddress: email,
          ID: userData.ID,
          orgID: userData.orgID,
        },
      });

      const isMFAEnabled = await Service.isMFAEnabled({
        ctx,
        orgID: userData.orgID,
        userID: userData.ID,
        email,
      });

      if (isMFAEnabled) throw ApiResponse.forbidden();

      if (isChanged) {
        await Cognito.updateUserAttributes(ctx, email, userData);
      }
      // @ts-expect-error TS2345
      const response = await Service.getCognitoToken(ctx, email, password);
      return ApiResponse.ok(response);
    } catch (err) {
      // @ts-expect-error TS18046
      if (err.code === "UserNotFoundException") {
        ctx.logger.info(`User ${email} doesn't exist in Cognito.`);
        throw ApiResponse.forbidden();
        // @ts-expect-error TS18046
      } else if (err?.isApiResponse && err.statusCode === 451) {
        throw ApiResponse.unavailableForLegalReasons(userSanctionLockedText);
      } else {
        ctx.logger.warn(`Failed to authenticate ${loginID}.`);
        ctx.logger.verbose(`=> detailed response ${loginID}.`, {
          error: CIDError.exposeErrorProperties(err),
        });
        throw ApiResponse.forbidden();
      }
    }
  }

  static async refreshToken(event: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const { requestBody } = event;
    const refreshToken = requestBody.refresh_token;
    if (!refreshToken || typeof refreshToken !== "string") {
      throw ApiResponse.invalidRequest("refresh_token is required");
    }
    const tokenType = _.get(event, "queryParams.tokenType");
    const refreshTokenUserID = _.get(requestBody, "refresh_token_user_id");

    // auth0 tokens are smaller, so we can detect cognito refresh token by its size
    const isCognitoToken = refreshToken.length > 100;

    if (isCognitoToken) {
      let authToken: any = null;
      if (refreshTokenUserID) {
        const user: IUser = await UsersService.getUserById(ctx, refreshTokenUserID);
        await Service.enforceUserAccessBlackoutIfApplicable({
          ctx,
          user: {
            orgID: user.orgID,
            ID: user.ID,
            emailAddress: user.emailAddress,
          },
        });

        if (user) {
          authToken = await this.getRefreshToken({
            user,
            refreshTokenUserID,
            refreshToken,
            tokenType,
            ctx,
          });
        } else {
          ctx.logger.warn(`Failed to get user ${refreshTokenUserID} from DB.`);
          throw ApiResponse.invalidRequest("Invalid refresh_token_user_id");
        }
      } else {
        const resp = await Cognito.refreshToken(refreshToken, ctx);
        authToken = resp.AuthenticationResult;
        const decodedToken = decode(authToken.IdToken) as DecodedIdToken;
        await Service.enforceUserAccessBlackoutIfApplicable({
          ctx,
          user: {
            ID: decodedToken["custom:userid"],
            emailAddress: decodedToken["email"],
            orgID: decodedToken["custom:orgid"],
          },
        });
      }

      const respondWithToken = this.getTokenResponse(authToken, tokenType);
      return ApiResponse.ok({
        access_token: respondWithToken,
        expires_in: authToken.ExpiresIn,
        refresh_token: authToken.RefreshToken || refreshToken,
        token_type: authToken.TokenType,
      });
    } else {
      throw ApiResponse.forbidden("Invalid token");
    }
  }

  static async shouldEnforceSSO(email: string, ctx: IContext): Promise<boolean> {
    const emailDomain = email.trim().toLowerCase().split("@").pop();
    let loginSettings: ILoginSettings;

    try {
      // @ts-expect-error TS2345
      loginSettings = await Mongo.getLoginSettingsByEmailDomain(ctx, emailDomain);
    } catch (err) {
      ctx.logger.error("Failed to get login settings by email domain", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }

    return Service.isSSOEnabledAndFullySetup(loginSettings);
  }

  static async getRefreshToken({
    user,
    refreshTokenUserID,
    refreshToken,
    tokenType,
    ctx,
  }: {
    ctx: IContext;
    refreshToken: string;
    refreshTokenUserID: string;
    tokenType: string | undefined;
    user: IUser;
  }): Promise<any> {
    await Cognito.updateRefreshTokenUserID(ctx, user.loginID, refreshTokenUserID);

    try {
      const resp1 = await Cognito.refreshToken(refreshToken, ctx);
      let authToken = resp1.AuthenticationResult;
      let userIDFromToken = Service.getUserFromToken(authToken, tokenType);

      if (userIDFromToken === refreshTokenUserID) {
        return authToken;
      }

      await Utils.wait(3000);
      await Cognito.updateRefreshTokenUserID(ctx, user.loginID, refreshTokenUserID);

      const resp2 = await Cognito.refreshToken(refreshToken, ctx);
      authToken = resp2.AuthenticationResult;
      userIDFromToken = Service.getUserFromToken(authToken, tokenType);
      if (userIDFromToken === refreshTokenUserID) {
        return authToken;
      }

      ctx.logger.error("UserID in refreshed token doesn't match the user", {
        refreshTokenUserID,
        userIDFromToken,
      });
      throw ApiResponse.invalidRequest("Invalid refresh token");
    } catch (e) {
      ctx.logger.error("Can't refresh token for user", { refreshTokenUserID });
      throw e;
    } finally {
      await Cognito.updateRefreshTokenUserID(ctx, user.loginID, "");
    }
  }

  static getUserFromToken(authToken, tokenType: string | undefined) {
    const tokenResponse = this.getTokenResponse(authToken, tokenType);

    const decodedToken = JWT.decode(tokenResponse, { complete: true }) as any;
    return _.get(decodedToken.payload, "custom:userid");
  }

  static getTokenResponse(authToken, tokenType: string | undefined) {
    return tokenType && tokenType == "access" ? authToken.AccessToken : authToken.IdToken;
  }

  static extractLoginIDandPassword(
    ctx: IContext,
    basicAuth: string,
  ): { loginID?: string; password?: string } {
    //Make sure the credentials are in the loginID:password format.
    const decodedCredentials: string = Utils.base64Decode(basicAuth);

    // JIRA: https://centerid.atlassian.net/browse/CV3-6167
    const index = decodedCredentials.indexOf(":");
    if (index < 1) {
      ctx.logger.warn("The credentials are not in the format loginID:password.");
      throw ApiResponse.forbidden();
    }

    const loginID = decodedCredentials.slice(0, Math.max(0, index));
    const password = decodedCredentials.slice(Math.max(0, index + 1));

    //Make sure we have a login ID.
    if (!loginID || !_.isString(loginID) || _.isEmpty(loginID)) {
      ctx.logger.warn("Missing loginID.");
      throw ApiResponse.forbidden();
    }

    //Make sure we have a password.
    if (!password || !_.isString(password) || _.isEmpty(password)) {
      ctx.logger.warn("password is null.");
      throw ApiResponse.forbidden();
    }

    return { loginID, password };
  }

  static getCredentials(
    event: any,
    ctx: IContext,
  ): { scheme: string; loginID?: string; password?: string } {
    const headerValue = event.authorization;
    if (!headerValue) {
      ctx.logger.warn("No Authorization header.");
      throw ApiResponse.invalidRequest("No Authorization header.");
    }

    const parts = headerValue.split(" ");

    //Make sure the header value has two parts, a scheme and the encoded credentials.
    if (parts.length !== 2) {
      ctx.logger.warn("Invalid authorization header."); //NOTE: DO NOT LOG THE CREDENTIALS!
      throw ApiResponse.forbidden();
    }

    //Make sure the scheme is HTTP Basic.
    const [scheme] = parts;
    if (scheme.toUpperCase() !== "BASIC") {
      ctx.logger.verbose("Invalid authorization scheme specified. Expecting 'Basic'.");
      // @ts-expect-error TS2322
      return null;
    }

    //Make sure the credentials are in the loginID:password format.
    const loginAndPassword = this.extractLoginIDandPassword(ctx, parts[1]);

    return {
      loginID: loginAndPassword.loginID,
      password: loginAndPassword.password,
      scheme,
    };
  }

  static buildTemporaryPassword(loginID: string, code: string) {
    return loginID + ":cID:" + code; //Inject the :cID: so we have a complete password.
  }

  //region SAML
  /*
    static parseAWSCognitoRelayState(relayState: string): ICIDAWSCognitoRelayState {
        // Double decode on purpose, matching AWS Cognito format
        relayState = Utils.base64Decode(relayState);
        relayState = Utils.base64Decode(relayState.split(":")[0]);

        return JSON.parse(relayState);
    }
*/
  static async verifyAccessTokenAndFindUserID(
    token: string,
    ctx: IContext,
  ): Promise<string | undefined> {
    // @ts-expect-error TS18048
    const s3 = new ctx.params.S3({ region: ctx.config.region });
    let userID: string | undefined;
    const configBucket = process.env.CID_CONFIG_BUCKET;
    if (!configBucket) {
      throw new CIDError("CID_CONFIG_BUCKET is empty");
    }

    const decodedJWT = JWT.decode(token, { complete: true });
    if (!decodedJWT || typeof decodedJWT.payload !== "object") {
      // @ts-expect-error TS2322
      return null;
    }

    if (decodedJWT.payload.aud === process.env.FRONTEGG_API_CLIENT_ID) {
      if (!process.env.FRONTEGG_JWT_PUBLIC_KEY) {
        ctx.logger.error("FRONTEGG_JWT_PUBLIC_KEY is not set");

        throw new Error("FRONTEGG_JWT_PUBLIC_KEY is not set");
      }

      const rawPayload = JWT.verify(token, process.env.FRONTEGG_JWT_PUBLIC_KEY);
      const parseResult = fronteggUserTokenPayloadSchema.safeParse(rawPayload);
      if (!parseResult.success) {
        ctx.logger.error("Error parsing Frontegg token payload", {
          error: parseResult.error,
        });

        throw new Error("Token payload is invalid");
      }

      const payload = parseResult.data;

      userID = payload.metadata[payload.tenantId];
    } else if (decodedJWT.payload.iss?.startsWith("https://cognito-idp")) {
      // * certificate
      ctx.logger.verbose(`Getting Cognito certificate from ${configBucket}/cognito.json...`);
      const params = { Bucket: configBucket, Key: "cognito.json" };
      const data = await s3
        .getObject(params)
        .promise()
        .catch((err) => {
          ctx.logger.error("Error retrieving Cognito cert from S3.");
          throw err;
        });
      // @ts-expect-error TS18048
      const cognitoCert = Utils.jsonParse(data.Body.toString());
      const key = cognitoCert.keys.find((item: any) => item.kid === decodedJWT.header.kid);
      const pemCert = jwkToPem(key);
      const decodedToken = JWT.verify(token, pemCert);

      userID = _.get(decodedToken, "custom:userid");
    } else {
      // Get Auth0 config
      let params = { Bucket: configBucket, Key: "auth0-config.json" };
      const auth0ConfigData = await s3
        .getObject(params)
        .promise()
        .catch((err) => {
          ctx.logger.error("Error retrieving Auth0 config from S3.", {
            error: err,
          });
          throw err;
        });
      // @ts-expect-error TS18048
      const auth0config = Utils.jsonParse(auth0ConfigData.Body.toString()) as IAuth0Config;

      // Get Auth0 cert
      params = { Bucket: configBucket, Key: "auth0.pem" };
      const certificateData = await s3
        .getObject(params)
        .promise()
        .catch((err) => {
          ctx.logger.error("Error retrieving Auth0 cert from S3.");
          throw err;
        });

      // @ts-expect-error TS18048
      const certificate = certificateData.Body.toString();

      let decoded;
      try {
        decoded = JWT.verify(token, certificate);
      } catch {
        // @ts-expect-error TS2322
        return null;
      }
      //Do additional checks.
      if (decoded.iss.indexOf(auth0config.baseURI) !== 0) {
        //NOTE: This could be a hacking attempt. Instead of logging a warning,
        //log an error so we can raise an alert!
        throw new Error(
          `Issuer "${decoded.iss}" in token is not valid. It should be "${auth0config.baseURI}".`,
        );
      }

      const { sub } = decoded;
      userID = sub.slice(6, 6 + sub.length - 6);
    }

    if (!decodedJWT.payload.exp || decodedJWT.payload.exp > Date.now()) {
      throw new Error("Token is expired.");
    }

    return userID;
  }

  static async processSAMLRequest(
    samlRequest: ISAMLRequest,
    getUserProfileForAuthorizer,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const options = {
      deflate: true,
    };

    const parseRequest = promisify(samlp.parseRequest);
    let parsedRequest = null;
    try {
      parsedRequest = await parseRequest(samlRequest, options);
    } catch (error) {
      ctx.logger.error("Error parsing SAML request: ", {
        error: CIDError.exposeErrorProperties(error),
      });
      throw ApiResponse.invalidRequest("Something is wrong with SAMLRequest");
    }

    try {
      const userID = await Service.verifyAccessTokenAndFindUserID(samlRequest.query.token, ctx);

      if (!userID) {
        // redirecting from spotnana - should be fixed in TRAV-993
        /* Might be too AWS Cognito specific. Update this for other TMC(s)
                Spotnana uses AWS Cognito: https://docs.aws.amazon.com/cognito/latest/developerguide/authorization-endpoint.html
                The link contains params we will send in redirectURL
                */
        /*			let mainRedirectURI = `https://${parsedRelayState.serverHostPort}/oauth2/authorize?response_type=code&redirect_uri=${parsedRelayState.redirectURI}&client_id=${parsedRelayState.clientId}`;
                if ((parsedRelayState.redirectURI).includes('spotnana')) {
                    mainRedirectURI = `${mainRedirectURI}&identity_provider=center-idp`;
                    if (parsedRelayState.state) {
                        mainRedirectURI = `${mainRedirectURI}&state=${parsedRelayState.state}`;
                    }
                    if (parsedRelayState.codeChallenge) {
                        mainRedirectURI = `${mainRedirectURI}&code_challenge_method=S256&code_challenge=${parsedRelayState.codeChallenge}`;
                    }
                    if (parsedRelayState.scopes) {
                        mainRedirectURI = `${mainRedirectURI}&scopes=${Array.isArray(parsedRelayState.scopes) ? parsedRelayState.scopes.join(" ") : parsedRelayState.scopes}`;
                    }
                }
                const redirectURL = `https://${prefix}.app-center.com/login?main_redirect_uri=${mainRedirectURI}`;
                ctx.logger.verbose("Redirecting user to", redirectURL);

                return reject(ApiResponse.found(redirectURL));*/
      }

      ctx.logger.info(`SSO JWT is valid. User ID is ${userID}.`);

      const userProfile: IUser = await getUserProfileForAuthorizer(userID, ctx);
      ctx.user = userProfile;
      Trace.setUser(userProfile);
      ctx.logger.set("loginid", userProfile.loginID);
      ctx.logger.info(`Profile for ${userProfile.loginID} retrieved successfully.`);
    } catch (error) {
      ctx.logger.warn("SSO attempt failed", { error });
      throw ApiResponse.forbidden();
    }

    return await Service.createResponse(parsedRequest, samlRequest.query.RelayState, ctx);
  }

  static async createResponse(request, relayState: string, ctx: IContext) {
    class ProfileMapper {
      getClaims() {
        const schemas = {
          nameIdentifier: "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier",
          email: "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress",
          name: "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name",
          givenname: "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/givenname",
          surname: "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/surname",
          upn: "http://schemas.xmlsoap.org/ws/2005/05/identity/claims/upn",
          groups: "http://schemas.xmlsoap.org/claims/Group",
        };

        const claims = {};

        const userProfile = {
          id: ctx.user.ID,
          emails: [ctx.user.emailAddress.toLowerCase()],
          displayName: `${ctx.user.lastName},${ctx.user.firstName}`,
          name: {
            givenName: ctx.user.firstName,
            familyName: ctx.user.lastName,
          },
        };

        claims[schemas.nameIdentifier] = userProfile.id;
        claims[schemas.email] = userProfile.emails[0] && userProfile.emails[0];
        claims[schemas.name] = userProfile.displayName;
        claims[schemas.givenname] = userProfile.name.givenName;
        claims[schemas.surname] = userProfile.name.familyName;

        const dontRemapAttributes = new Set(["emails", "displayName", "name", "id", "_json"]);

        Object.keys(userProfile)
          .filter(function (k) {
            return !dontRemapAttributes.has(k);
          })
          .forEach(
            function (k) {
              claims["http://schemas.passportjs.com/" + k] = userProfile[k];
            }.bind(this),
          );

        return claims;
      }

      getNameIdentifier() {
        return {
          nameIdentifier: ctx.user.emailAddress,
          nameIdentifierFormat: "urn:oasis:names:tc:SAML:2.0:nameid-format:persistent",
        };
      }
    }

    const profileMapper = () => new ProfileMapper();

    ctx.logger.info("Issuer: ", request.issuer);
    ctx.logger.info("RelayState: ", relayState);
    // TODO: replace "spotnana" with some logic once issuer is known
    const keyAndCert = await Service.getKeyAndCert("spotnana", ctx);

    // Creating SAMLResponse
    const responseOptions = {
      audience: [request.issuer],
      issuer: "urn:centerid.com",
      cert: keyAndCert.cert,
      key: keyAndCert.key,
      destination: request.assertionConsumerServiceURL,
      id: request.id,
      inResponseTo: request.id,
      recipient: request.assertionConsumerServiceURL,
      signatureAlgorithm: "rsa-sha256",
      digestAlgorithm: "rsa-sha256",
      profileMapper,
      includeAttributeNameFormat: profileMapper().getNameIdentifier().nameIdentifierFormat,
    };

    const getSamlResponse = promisify(samlp.getSamlResponse);
    try {
      const res = await getSamlResponse(responseOptions, null);

      ctx.logger.info("Created SAML response: ", { res });

      const samlResponse = Utils.base64Encode(res);

      const response = ApiResponse.ok(
        Service.buildRedirectPage(
          samlResponse,
          decodeURIComponent(relayState),
          request.assertionConsumerServiceURL,
        ),
      );
      _.set(response, "headers.Content-Type", "text/html");
      _.set(response, "headers.Access-Control-Allow-Origin", "*");
      return response;
    } catch (e) {
      ctx.logger.error("SAML response error: ", {
        error: CIDError.exposeErrorProperties(e),
      });
      throw ApiResponse.serverError(e);
    }
  }

  static async getKeyAndCert(
    entityID: string,
    ctx: IContext,
  ): Promise<{ cert: string; key: string }> {
    // @ts-expect-error TS18048
    const secretManager = new ctx.params.SecretsManager({
      region: ctx.config.region,
    });
    const secretParams = { SecretId: `tmc-signing-key.${ctx.env}.${entityID}` };

    let secretResponse: {
      cert509: string;
      key: string;
    };
    try {
      const secretData = await secretManager.getSecretValue(secretParams).promise();
      if (secretData.SecretString == null || secretData.SecretString == undefined) {
        throw new Error("getSecretValue response is null");
      }
      secretResponse = JSON.parse(secretData.SecretString);
    } catch (awsError) {
      ctx.logger.error("Failed to acquire secret: ", {
        error: CIDError.exposeErrorProperties(awsError),
      });
      throw ApiResponse.serverError(awsError);
    }
    ctx.logger.verbose("Secret API key retrieved");
    return {
      key: Utils.base64Decode(secretResponse.key),
      cert: Utils.base64Decode(secretResponse.cert509),
    };
  }

  static buildRedirectPage(samlResponse: string, relayState: string, redirectURL: string) {
    return `<html>
        <head>
          <title>Working...</title>
        </head>

        <body>
            <form method="post" name="hiddenform" id="hiddenform"
              action=${redirectURL}>
              <input type="hidden"
                    name="SAMLResponse"
                    value=${samlResponse}
                    id="SAMLResponse">
              <input type="hidden"
                    name="RelayState"
                    value=${relayState}
                    id="RelayState">
              <noscript>
                  <p> Script is disabled. Click Submit to continue. </p><input type="submit" value="Submit">
              </noscript> </form>
            <script language="javascript" type="text/javascript">
              window.setTimeout(function () {
                  document.forms[0].submit();
              }, 0);
            </script>
        </body>

        </html>
        `;
  }

  static async processGetSAMLMetadataRequest(
    entityID: string,
    host: string,
    ctx: IContext,
  ): Promise<IApiResponse> {
    // eslint-disable-next-line @typescript-eslint/no-misused-promises, no-async-promise-executor
    return new Promise(async (resolve) => {
      try {
        let cert = null;
        try {
          // @ts-expect-error TS2322
          // eslint-disable-next-line prefer-destructuring, unicorn/no-await-expression-member
          cert = (await Service.getKeyAndCert(entityID, ctx)).cert;
        } catch {
          throw ApiResponse.invalidRequest("Unknown entityid");
        }
        const options = {
          issuer: "urn:centerid.com",
          cert,
          redirectEndpointPath: "/oauth/v3.0/saml/sso",
          postEndpointPath: "/oauth/v3.0/saml/sso",
        };

        class Receiver {
          send(metadata: any) {
            const response = ApiResponse.ok(metadata);
            _.set(response, "headers.Content-Type", "text/html");
            return resolve(response);
          }

          // eslint-disable-next-line @typescript-eslint/no-unused-vars, @typescript-eslint/no-empty-function
          set(metadata: any) {}
        }

        const newReceiver = () => {
          return new Receiver();
        };
        samlp.metadata(options)(
          {
            headers: {
              "x-iisnode-https": "on",
              "x-forwarded-host": host,
            },
          },
          newReceiver(),
        );
      } catch (e) {
        // @ts-expect-error TS2345
        return resolve(e);
      }
    });
  }

  static async getSPCertificates(ctx: IContext): Promise<string[]> {
    const ssoConfig = await ctx.queryConfig("sso");
    return [ssoConfig.publicKey, ssoConfig.privateKey];
  }

  static getSPBaseUrl(ctx: IContext): string {
    const spEnv = ctx.env.toLowerCase();
    switch (spEnv) {
      case "prod":
        return "https://api.centercard.com";
      case "dev":
        return "https://dev2-api.centercard.com";
      case "stage":
        return "https://stage2-api.centercard.com";
      default:
        throw new Error(`Unknown SP environment: ${spEnv}`);
    }
  }

  static async getCognitoTokenByUserLoginID(
    userLoginID: string,
    userOrgID: string,
    ctx: IContext,
  ): Promise<any> {
    try {
      const cognitoUser = await Cognito.getUser(userLoginID, ctx);
      // if there was no error thrown, the user exists
      // Check that the user belongs to the organization they are trying to log into
      // @ts-expect-error TS18048
      const userOrgIDFromCognito = cognitoUser.UserAttributes.find(
        (attr) => attr.Name === "custom:orgid",
      )?.Value;
      // @ts-expect-error TS18048
      const userIDFromCognito = cognitoUser.UserAttributes.find(
        (attr) => attr.Name === "custom:userid",
      )?.Value;

      await Service.enforceUserAccessBlackoutIfApplicable({
        ctx,
        user: {
          ID: userIDFromCognito!,
          emailAddress: userLoginID,
          // if error wasn't throw above, these values should be defined
          orgID: userOrgIDFromCognito!,
        },
      });

      const isMultiEntityToggleEnabled = await FeatureTogglesV2.orgHasToggle(
        userOrgID,
        "multiEntity",
        ctx,
      );
      if (userOrgIDFromCognito !== userOrgID && !isMultiEntityToggleEnabled) {
        throw ApiResponse.forbidden(`User ${userLoginID} belongs to a different organization`);
      }
      const userOrgs = await UsersService.getUsersByLoginID(ctx, userLoginID);

      const doesUserBelongToRequestedOrg = userOrgs.some(
        (user) => user.orgID === userOrgIDFromCognito && user.ID === userIDFromCognito,
      );

      if (doesUserBelongToRequestedOrg) {
        // Generate the token
        const resp = await Cognito.getTokenByUserLoginID(userLoginID, ctx);
        const tokenInfo = resp.AuthenticationResult;
        return {
          // @ts-expect-error TS18048
          access_token: tokenInfo.IdToken,
          // @ts-expect-error TS18048
          expires_in: tokenInfo.ExpiresIn,
          // @ts-expect-error TS18048
          refresh_token: tokenInfo.RefreshToken,
          // @ts-expect-error TS18048
          token_type: tokenInfo.TokenType,
        };
      }

      const orgsAvailableForSwitch = userOrgs.filter((o) => o.orgID !== userOrgIDFromCognito);
      if (!orgsAvailableForSwitch.length || !orgsAvailableForSwitch[0]) {
        throw ApiResponse.forbidden("You do not have access to any organizations");
      }
      const [userData] = orgsAvailableForSwitch;

      await Cognito.updateUserAttributes(ctx, userLoginID, userData);

      return await Service.getCognitoTokenByUserLoginIDForSwitchOrg(ctx, userLoginID);
    } catch (err) {
      // @ts-expect-error TS18046
      if (err.code === "UserNotFoundException") {
        ctx.logger.verbose(
          `SSO: User ${userLoginID} doesn't exist in Cognito, trying to migrate...`,
        );
        let userSSOInfo;
        try {
          userSSOInfo = await UsersService.getUserSSOInfoByEmail_private(userLoginID, ctx);
        } catch (userSSOInfoErr) {
          // @ts-expect-error TS18046
          if (userSSOInfoErr.statusCode === 404) {
            ctx.logger.warn(
              `Failed to authenticate ${userLoginID} because they don't exist in users service.`,
            );
            throw ApiResponse.forbidden(
              "This account is not active yet - please contact your Center Administrator to activate this account.",
            );
          }

          ctx.logger.error(`SSO: Failed to get user SSO info for ${userLoginID}`, {
            error: CIDError.exposeErrorProperties(userSSOInfoErr),
          });
          throw ApiResponse.serverError(userSSOInfoErr);
        }

        // Making the password to fit all the requirements from password policy
        const password = `${Utils.newID()}Aa1#`;
        await Cognito.createUser(
          {
            ...userSSOInfo,
            loginID: userLoginID,
          },
          password,
          ctx,
        );

        return await Service.getCognitoToken(ctx, userLoginID, password);
      } else {
        ctx.logger.warn(`Failed to authenticate ${userLoginID}.`, {
          error: CIDError.exposeErrorProperties(err),
        });
        if (ApiResponse.isApiResponse(err)) {
          return err;
        }
        throw ApiResponse.forbidden();
      }
    }
  }

  /**
   * This function is used to make sure SSO works for orgs
   * which are switching from magic link to SSO.
   * Otherwise, cognito lambda will go into magic link flow.
   * Also, it does tha same for org switching.
   */
  static async enforceMagicLinkOff(userLoginID: string, ctx: IContext): Promise<any> {
    const cognitoUser = await Cognito.getUser(userLoginID, ctx);
    // @ts-expect-error TS18048
    const magicLinkAttr = cognitoUser.UserAttributes.find(
      (attr) => attr.Name === "custom:ismagiclink",
    )?.Value;
    const isMagicLinkOn = magicLinkAttr === "true";

    if (isMagicLinkOn) {
      await Cognito.updateMagicLinkAttribute(ctx, userLoginID, "false");
    }
  }

  static isSSOEnabledAndFullySetup(loginSettings: any): boolean {
    if (!loginSettings || _.isEmpty(loginSettings) || !_.isPlainObject(loginSettings)) return false;

    if (loginSettings.loginOption !== LoginOptions.sso) return false;

    if (
      !loginSettings.issuer ||
      !loginSettings.identityProviderSSOUrl ||
      !loginSettings.publicCertificate
    )
      return false;

    if (!loginSettings.allowedDomains.some((d: ILoginSettingsAllowedDomain) => d.isVerified))
      return false;

    return true;
  }

  static getFrontendBaseUrl(ctx: IContext): string {
    return ctx.env.toLowerCase() === "prod"
      ? "https://my.app-center.com"
      : "https://core-stage.center.sh";
  }

  static getCenterSSOOrgID(ctx): string {
    const env = ctx.env.toLowerCase();
    if (env === "prod") {
      // center prod org
      return "12bd1b78-c3fc-4b9c-a416-b1547f7a2cd4";
    } else if (env === "stage") {
      // sso testing org in stage
      return "99b1e529-ae8f-4f15-a548-f50df9b45ff8";
    } else if (env === "dev") {
      // sso testing org in dev
      return "b791a208-9a7a-4b00-8143-7cdc073b78f0";
    } else {
      throw new Error(`Unknown environment: ${env}`);
    }
  }

  static async getCognitoTokenByUserLoginIDForSwitchOrg(
    ctx: IContext,
    userLoginID: string,
  ): Promise<any> {
    try {
      const resp = await Cognito.getTokenByUserLoginID(userLoginID, ctx);
      const tokenInfo = resp.AuthenticationResult;
      return {
        // @ts-expect-error TS18048
        access_token: tokenInfo.IdToken,
        // @ts-expect-error TS18048
        expires_in: tokenInfo.ExpiresIn,
        // @ts-expect-error TS18048
        refresh_token: tokenInfo.RefreshToken,
        // @ts-expect-error TS18048
        token_type: tokenInfo.TokenType,
      };
    } catch (err) {
      ctx.logger.error(`Failed to switch org for user ${userLoginID}.`, {
        error: CIDError.exposeErrorProperties(err),
      });
      if (ApiResponse.isApiResponse(err)) {
        throw err;
      }
      throw ApiResponse.forbidden();
    }
  }

  static async getFeatureFlagsByLoginID(
    ctx: IContext,
    loginID: string,
    redirectOrgID: string | null,
  ): Promise<FeatureFlags> {
    try {
      const { userData } = await Service.getRequestedOrgInfo(ctx, {
        loginID,
        redirectOrgID,
      });

      const featureFlags = await Service.getAllFeatureFlags({
        ctx,
        orgID: userData.orgID,
        userID: userData.ID,
        email: loginID,
      });
      return featureFlags;
    } catch (err) {
      ctx.logger.error(`Failed to get feature flags for user ${loginID}.`, {
        error: CIDError.exposeErrorProperties(err),
      });
      if (ApiResponse.isApiResponse(err)) {
        throw err;
      }
      throw ApiResponse.forbidden();
    }
  }

  /**
   * This function is used to retrieve the orgID and userID from the organization
   * to which the user must be logged in, in order to update this data in Cognito.
   * It is utilized in organizations where the multi-entity feature is enabled.
   */
  static async getRequestedOrgInfo(
    ctx: IContext,
    { loginID, redirectOrgID }: { loginID: string; redirectOrgID: string | null },
  ) {
    const cognitoUser = await Cognito.getUser(loginID, ctx);
    const users = await UsersService.getUsersByLoginID(ctx, loginID);

    if (!cognitoUser) {
      ctx.logger.error("User not found.");
      throw ApiResponse.notFound("User not found.");
    }
    const lastOrgId = cognitoUser.UserAttributes?.find(
      (attr) => attr.Name === "custom:orgid",
    )?.Value;
    const lastUserId = cognitoUser.UserAttributes?.find(
      (attr) => attr.Name === "custom:userid",
    )?.Value;

    if (!lastOrgId || !lastUserId) {
      ctx.logger.error("Missing userID or orgID in cognito.");
      throw ApiResponse.notFound("Missing userID or orgID in cognito.");
    }

    const currentUserOrg = users.find(
      (user) => !user.loginRestricted && user.orgID === lastOrgId && user.ID === lastUserId,
    );
    const orgsAvailableForSwitch = users.filter(
      (user) => !user.loginRestricted && user.orgID !== lastOrgId,
    );
    const userRedirectToRequestedOrg = !!redirectOrgID && redirectOrgID !== lastOrgId;
    const requestedOrg = orgsAvailableForSwitch.find((user) => user.orgID === redirectOrgID);

    let userDataForSwitch = currentUserOrg;

    /**
     * For multi-entity orgs in emails, we use deep links to redirect to the appropriate organization.
     * Which, upon login in the requestToken method, overwrite the orgID and userID in the Cognito record.
     * So, if the user used this link for login, we should use this orgID here to get feature flags for the correct organization.
     */
    if (userRedirectToRequestedOrg && requestedOrg) {
      userDataForSwitch = requestedOrg;
    }

    // Same behavior as in requestToken method
    if (!userDataForSwitch && orgsAvailableForSwitch[0]) {
      const [data] = orgsAvailableForSwitch;
      userDataForSwitch = data;
    }

    if (!userDataForSwitch) {
      throw ApiResponse.forbidden("You do not have access to any organization");
    }

    const isChanged = userDataForSwitch.ID !== lastUserId || userDataForSwitch.orgID !== lastOrgId;

    return {
      userData: userDataForSwitch,
      isChanged,
    };
  }

  static async enforceUserAccessBlackoutIfApplicable({
    ctx,
    user,
  }: {
    ctx: IContext;
    user: IUserLoginCheck;
  }) {
    const { orgID, ID: userID, emailAddress: email } = user;
    if (!ctx.params?.featureFlags) {
      ctx.logger.error("Missing featureFlags dependency.");
      throw ApiResponse.serverError();
    }

    const orgFlags = await Service.getAllFeatureFlags({
      ctx,
      orgID,
      userID,
      email,
    });
    const shouldEnforceBlackout = orgFlags["kill-switch-user-access-blackout"];
    const shouldEnforceSanctionLockOut =
      orgFlags["kill-switch-user-sanction-lock"] ||
      (orgFlags["kill-switch-user-sanction-pending-verification"] &&
        !orgFlags["release-user-sanction-info-request"]);

    if (shouldEnforceBlackout) {
      throw ApiResponse.forbidden(userAccessBlackoutText);
    }

    if (shouldEnforceSanctionLockOut) {
      throw ApiResponse.unavailableForLegalReasons(userSanctionLockedText);
    }
  }

  static async getAllFeatureFlags(args: {
    ctx: IContext;
    orgID: string;
    userID: string;
    email?: string;
  }): Promise<FeatureFlags> {
    const { ctx, orgID, userID, email } = args;
    if (!ctx.params?.featureFlags) {
      ctx.logger.error("Missing featureFlags dependency.");
      throw ApiResponse.serverError();
    }
    const featureFlags = await ctx.params.featureFlags.getAllFlags({
      organization: { key: orgID },
      user: { key: userID, email },
    });
    return featureFlags;
  }

  static async isMFAEnabled(args: {
    ctx: IContext;
    email: string;
    orgID: string;
    userID: string;
  }): Promise<boolean> {
    const { ctx, orgID, userID, email } = args;
    const featureFlags = await Service.getAllFeatureFlags({
      ctx,
      orgID,
      userID,
      email,
    });
    return featureFlags["release-mfa"];
  }
}
