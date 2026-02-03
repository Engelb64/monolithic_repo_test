import { promisify } from "util";
import { decode } from "jsonwebtoken";
import _ from "lodash";
import { parse } from "qs";
import * as saml2 from "saml2-js";
import * as uuid from "uuid";

import type { SSOConfigurationDto } from "@core/auth-provider/src/api-schema/frontegg";
import {
  ApiResponse,
  CIDError,
  decodeEmailPathParam,
  isValidEmail,
  type Api,
  type IApiResponse,
  type IContext,
} from "@core/common";
import { LambdaApi, UserAuthorizer, Validators } from "@core/service";

import packageJSON from "../package.json";
import AuthProviderHelper from "./AuthProviderHelper";
import { Cognito } from "./cognito";
import { Mongo } from "./mongo";
import { CenterCXDomains, Service, type ISAMLRequest } from "./service";
import type { ILoginSettings, TCognitoToken } from "./types";
import { Users } from "./Users";

const MAX_ALLOWED_ATTEMPTS = 10;

export class API extends LambdaApi {
  // @ts-expect-error TS2322
  instanceID: string = null;
  started = false;

  constructor(dependencies?: any) {
    super(packageJSON, dependencies);

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS

    // Authenticate
    this.on("POST", "/v3.0/token", this.getAuthToken.bind(this));

    // OAuth2
    this.on("GET", "/v3.0/oauth2/userinfo", this.getUserInfo.bind(this));

    // Center is IDP
    this.on("GET", "/v3.0/saml/sso", this.processSAMLSSORequest.bind(this));
    this.on("GET", "/v3.0/saml/sso/metadata/{entityid}", this.getSAMLMetadata.bind(this));

    // Center is SP
    // Need to do something related to these routes?
    // Read this first https://centerid.atlassian.net/wiki/spaces/tsidcloud/pages/162496681/SSO.+Center+is+service+provider
    this.on("GET", "/v3.0/saml/sso/spmetadata/{orgid}", this.getSAMLSPMetadata.bind(this));
    this.on("GET", "/v3.0/saml/sso/spmetadata/{orgid}/cert", this.getSAMLSPMetadataCert.bind(this));
    this.on("GET", "/v3.0/saml/sso/login/{orgid}", this.SAMLSPLogin.bind(this));
    this.on("POST", "/v3.0/saml/sso/assert/{orgid}", this.SAMLSPAssert.bind(this));
    this.on("GET", "/v3.0/saml/sso/settings", this.getSAMLSPSetting.bind(this));
    this.on("PUT", "/v3.0/saml/sso/settings", this.updateSAMLSPSetting.bind(this));
    this.on("GET", "/v3.0/saml/sso/userinfo/{email}", this.getSAMLSPUserInfo.bind(this));
    this.on("POST", "/v3.0/saml/sso/authchallenge", this.getSAMLSPAuthChallenge.bind(this));

    // Multi entity
    this.on("POST", "/v3.0/switch-org", this.switchOrg.bind(this));

    // Feature flags info
    this.on("GET", "/v3.0/feature-flags/{loginid}", this.getFeatureFlags.bind(this));

    // MFA
    this.on("POST", "/v3.0/magic-link-login", this.magicLinkLogin.bind(this));
    this.on("POST", "/v3.0/magic-link-verify", this.magicLinkVerify.bind(this));
    this.on("POST", "/v3.0/reset-attempts", this.resetAttempts.bind(this));
    this.on("GET", "/v3.0/{email}/lockout-status", this.getLockoutStatus.bind(this));

    this.on(
      "GET",
      "/v3.0/auth-provider/metadata-overrides",
      this.getAuthProviderMetadataOverrides.bind(this),
    );
  }

  getAuthProviderMetadataOverrides(): IApiResponse {
    return ApiResponse.ok({
      localizations: {
        en: {
          loginBox: {
            login: {
              // Removes the "Back to Sign-in" button that redirects to auth provider's login form.
              // We don't want that as we provide our own custom login form.
              backToLogin: "",
              magicLinkTitle: "Your instant login link is on its way.",
              magicLinkText:
                "We’ve sent you an email with a link to log in. It’s valid for the next 5 minutes. Click below if your instant link email expired or did not arrive.",
              invalidMagicLinkText:
                "Your instant login link expired. Please request a new one to try again or contact Center Support if you need help.",
              prestepTitle: "Your instant login link",
              prestepDescription: "Click below to instantly access your Center account.",
            },
          },
        },
      },
    });
  }

  async getLockoutStatus(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse<{ locked: boolean }>> {
    if (!(await this.isUserUnlockAvailable(ctx))) {
      throw ApiResponse.forbidden();
    }

    let email = decodeEmailPathParam(request?.pathParams?.email);
    if (!email) {
      throw ApiResponse.invalidRequest("You must pass the email in the request");
    }
    email = decodeURIComponent(email);

    const isUserEnabled = await Cognito.isUserEnabled(ctx, email);
    if (!isUserEnabled) {
      throw ApiResponse.invalidRequest("The user account is disabled.");
    }

    const shouldEnforceSSO = await Service.shouldEnforceSSO(email, ctx);
    if (shouldEnforceSSO) {
      throw ApiResponse.invalidRequest("User should login via SSO.");
    }

    const magicLinkAttemptsCount = await Cognito.getMagicLinkAttemptsCount(ctx, email);
    const hasReachedMax = magicLinkAttemptsCount >= MAX_ALLOWED_ATTEMPTS;
    return ApiResponse.ok({ locked: hasReachedMax });
  }

  async resetAttempts(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    if (!(await this.isUserUnlockAvailable(ctx))) {
      throw ApiResponse.forbidden();
    }

    const { emails } = request.requestBody;

    if (!emails?.length) {
      throw ApiResponse.invalidRequest("You must pass the emails in the request body");
    }

    if (emails.length > 10) {
      throw ApiResponse.invalidRequest("Exceeded limit of 10 emails per request");
    }

    const modifiedEmails = emails.map((item) => item.trim().toLowerCase());

    const response: {
      failedEmails: { email: string; error: unknown }[];
      successEmails: string[];
    } = {
      failedEmails: [],
      successEmails: [],
    };

    for (const email of modifiedEmails) {
      try {
        await Cognito.setMagicLinkAttemptsCount(ctx, email, 0);
        response.successEmails.push(email);
      } catch (err) {
        ctx.logger.error("Failed to updated attempts count", err);
        response.failedEmails.push({
          email,
          error: err,
        });
      }
    }

    return ApiResponse.ok(response);
  }

  async magicLinkVerify(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    try {
      if (!request.requestBody?.email) {
        throw ApiResponse.invalidRequest("You must pass the email in the request body");
      }
      if (!request.requestBody?.session) {
        throw ApiResponse.invalidRequest("You must pass the session in the request body");
      }
      if (!request.requestBody?.code) {
        throw ApiResponse.invalidRequest("You must pass the code in the request body");
      }

      const { session, code } = request.requestBody;
      let { email } = request.requestBody;
      email = email.trim().toLowerCase();

      const magicLinkAttemptsCount = await Cognito.getMagicLinkAttemptsCount(ctx, email);
      if (magicLinkAttemptsCount >= MAX_ALLOWED_ATTEMPTS) {
        throw ApiResponse.invalidRequest(
          "You have reached the maximum number of login attempts. Please contact support.",
        );
      }

      await Cognito.incrementMagicLinkAttemptsCount(ctx, email);

      const response = await Cognito.verifyChallenge(ctx, {
        loginID: email,
        session,
        secretLoginCode: code,
      });

      const authToken = response.AuthenticationResult;
      if (!authToken) {
        return ApiResponse.ok({
          errorCode: "InvalidCode",
          session: response.Session,
        });
      }

      await Cognito.setMagicLinkAttemptsCount(ctx, email, 0);
      await Cognito.updateMagicLinkAttribute(ctx, email, "false");

      return ApiResponse.ok({
        access_token: authToken.IdToken,
        expires_in: authToken.ExpiresIn,
        refresh_token: authToken.RefreshToken,
        token_type: authToken.TokenType,
      } as TCognitoToken);
    } catch (err) {
      if (ApiResponse.isApiResponse(err)) {
        throw err;
      }

      ctx.logger.error("Verify Magic link error", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }
  }

  async magicLinkLogin(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    try {
      if (!request.requestBody?.email) {
        throw ApiResponse.invalidRequest("You must pass the email in the request body");
      }

      let { email } = request.requestBody;
      email = email.trim().toLowerCase();

      const redirectOrgID = request?.queryParams?.orgid || null;

      // Check if email is otp+{orgID}@getcenter.com
      // those emails are for support and have their OTP routed to slack
      // and should not be routed through SSO
      const isOTPCenterUser = !!String(email).match(
        /^otp\+[a-f0-9]{8}-([a-f0-9]{4}-){3}[a-f0-9]{12}@getcenter\.com$/,
      );

      if (!isOTPCenterUser) {
        const shouldEnforceSSO = await Service.shouldEnforceSSO(email, ctx);
        if (shouldEnforceSSO) {
          throw ApiResponse.invalidRequest("User should login via SSO.");
        }
      }

      const magicLinkAttemptsCount = await Cognito.getMagicLinkAttemptsCount(ctx, email);
      if (magicLinkAttemptsCount >= MAX_ALLOWED_ATTEMPTS) {
        throw ApiResponse.invalidRequest(
          "You have reached the maximum number of login attempts. Please contact support.",
        );
      }

      await Cognito.updateMagicLinkAttribute(ctx, email, "true");
      await Cognito.incrementMagicLinkAttemptsCount(ctx, email);

      const { userData, isChanged } = await Service.getRequestedOrgInfo(ctx, {
        loginID: email,
        redirectOrgID,
      });

      await Service.enforceKillSwitchFlags({
        ctx,
        email,
        orgID: userData.orgID,
        userID: userData.ID,
      });

      if (isChanged) {
        await Cognito.updateUserAttributes(ctx, email, userData);
      }

      const response = await Cognito.initiateMagicLinkAuthChallenge(ctx, email);

      return ApiResponse.ok(response);
    } catch (err) {
      if (ApiResponse.isApiResponse(err)) {
        throw err;
      }
      ctx.logger.error("Login magic link error", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }
  }

  async getUserInfo(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const { user } = ctx;

    const [, token] = request.headers?.Authorization?.split(" ") ?? [];
    if (!token) {
      throw ApiResponse.invalidRequest("Missing required header 'Authorization'");
    }

    const decodedToken = decode(token, { complete: true });
    if (typeof decodedToken?.payload !== "object") {
      throw ApiResponse.invalidRequest("Invalid token");
    }

    const isCognitoAccessToken = decodedToken.payload.token_use === "access";
    const isFronteggUserApiToken =
      decodedToken.payload.aud === process.env.FRONTEGG_API_CLIENT_ID &&
      decodedToken.payload.type === "userApiToken";

    if (!isFronteggUserApiToken && !isCognitoAccessToken) {
      throw ApiResponse.invalidRequest("Invalid token");
    }
    const response: {
      email: string;
      family_name: string;
      given_name: string;
      pid?: string;
    } = {
      given_name: user.firstName,
      family_name: user.lastName,
      email: user.emailAddress,
    };
    const tmcPID = user?.integrationInfo?.spotnana?.externalID;
    if (tmcPID) {
      response.pid = tmcPID;
    }

    return Promise.resolve(ApiResponse.ok(response));
  }

  async getSAMLSPAuthChallenge(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const body = request.requestBody;
    const { isFronteggEnabledOrg } = await AuthProviderHelper.getOrgFronteggStatus(
      ctx,
      ctx.user.orgID,
    );

    if (isFronteggEnabledOrg) {
      return ApiResponse.forbidden("Frontegg is enabled for this organization");
    }
    const errors = Validators.SchemaValidator.validate(
      body,
      // @ts-expect-error TS18048
      ctx.params.OpenAPI.definitions.CognitoChallengeAnswer,
    );
    if (errors.length !== 0)
      throw ApiResponse.invalidRequest(`${errors[0].property} ${errors[0].message}`);

    try {
      await Mongo.createAuthChallenge(ctx, body);
      return ApiResponse.noContent();
    } catch (error) {
      throw ApiResponse.serverError(error);
    }
  }

  async getSAMLSPUserInfo(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const email = decodeEmailPathParam(request?.pathParams?.email);
    if (!email) throw ApiResponse.invalidRequest("Missing required path parameter `email`");
    if (!isValidEmail(email)) throw ApiResponse.invalidRequest("Invalid email address");

    const emailDomain = email.split("@").pop();
    if (!emailDomain) {
      throw ApiResponse.invalidRequest("Malformed path parameter `email`");
    }
    const { readFromFrontegg } = await AuthProviderHelper.getOrgFronteggStatus(ctx, ctx.user.orgID);
    if (readFromFrontegg) {
      try {
        const fronteggLoginSettings = await ctx.params?.authProvider?.getOrganizationSAMLConfigs(
          ctx.user.orgID,
        );
        if (!fronteggLoginSettings) {
          ctx.logger.error("getOrganizationSAMLConfigs returned null", {
            orgID: ctx.user.orgID,
          });
          throw ApiResponse.serverError("Unable to get auth settings");
        }
        const SAMLConfig =
          fronteggLoginSettings.find((config) =>
            config.domains.some((domainConfig) => domainConfig.domain === emailDomain),
          ) ?? fronteggLoginSettings[0];

        if (!SAMLConfig) return ApiResponse.ok({ isSSOEnabled: false });
        return ApiResponse.ok({ orgID: SAMLConfig.id, isSSOEnabled: true });
      } catch (error) {
        ctx.logger.error("Failed to get SAML settings from frontegg", {
          error,
        });
        throw ApiResponse.serverError("Unable to get SAML settings");
      }
    }
    let loginSettings: ILoginSettings | undefined;
    try {
      loginSettings = await Mongo.getLoginSettingsByEmailDomain(ctx, emailDomain);
    } catch (err) {
      ctx.logger.error(
        "Error - oauth/api.ts/getSAMLSPUserInfo - failed to get login settings by email domain",
        {
          error: CIDError.exposeErrorProperties(err),
        },
      );
      throw ApiResponse.serverError(err);
    }

    if (!loginSettings || !Service.isSSOEnabledAndFullySetup(loginSettings)) {
      return ApiResponse.ok({ isSSOEnabled: false });
    }

    if (CenterCXDomains.has(emailDomain.toLowerCase())) {
      let centerUserOrgs;
      try {
        centerUserOrgs = await Users.getUsersByLoginID(ctx, email);
      } catch (e) {
        if ((e as ApiResponse).statusCode === 404) {
          // Not showing to the person who made the request that the user doesn't exist
          return ApiResponse.ok({ isSSOEnabled: false });
        }
        throw e;
      }

      // If it's our prod org ID or dev/stage test org allow logging in with sso
      // Otherwise, it's our support account who wants to sign in into a customer's org
      // or a developer or center employee who just wants to sign in with their email
      return _.map(centerUserOrgs, "orgID").includes(Service.getCenterSSOOrgID(ctx))
        ? ApiResponse.ok({
            orgID: Service.getCenterSSOOrgID(ctx),
            isSSOEnabled: true,
          })
        : ApiResponse.ok({ isSSOEnabled: false });
    } else {
      return ApiResponse.ok({ orgID: loginSettings.ID, isSSOEnabled: true });
    }
  }

  async getSAMLSPSetting(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const { orgID, emailAddress } = ctx.user;
    const { readFromFrontegg } = await AuthProviderHelper.getOrgFronteggStatus(ctx, orgID);
    if (readFromFrontegg) return await this.handleFronteggSettings(ctx, orgID, emailAddress);

    return await this.handleMongoSettings(ctx, orgID);
  }

  async handleFronteggSettings(
    ctx: IContext,
    orgID: string,
    emailAddress: string,
  ): Promise<IApiResponse> {
    try {
      const [, domainAddress] = emailAddress.split("@");
      const fronteggLoginSettings =
        await ctx.params?.authProvider?.getOrganizationSAMLConfigs(orgID);
      const SAMLConfig =
        fronteggLoginSettings?.find((config) =>
          config.domains.some((domainConfig) => domainConfig.domain === domainAddress),
        ) ?? fronteggLoginSettings?.[0];

      const finalSAMLConfig = await this.getFinalSAMLConfig(ctx, SAMLConfig);

      return ApiResponse.ok(finalSAMLConfig ?? {});
    } catch (error) {
      ctx.logger.error("Failed to get SAML settings from frontegg", { error });
      if (ApiResponse.isApiResponse(error)) {
        throw error;
      }
      throw ApiResponse.serverError("Unable to get SAML settings from frontegg");
    }
  }

  async getFinalSAMLConfig(
    ctx: IContext,
    SAMLConfig: SSOConfigurationDto | undefined,
  ): Promise<SSOConfigurationDto | undefined> {
    // This returns undefined config when org does not use SSO
    // Do we want to return values from defaultVendorConfig instead?
    if (!SAMLConfig) {
      return SAMLConfig;
    }

    if (SAMLConfig.acsUrl && SAMLConfig.spEntityId) {
      return SAMLConfig;
    }

    const defaultVendorConfig = await ctx.params?.authProvider?.getDefaultAcsAndEntityId();
    if (!defaultVendorConfig) {
      return SAMLConfig;
    }

    return {
      acsUrl: defaultVendorConfig.acsUrl,
      spEntityId: defaultVendorConfig.spEntityId,
      ...SAMLConfig,
    };
  }

  async handleMongoSettings(ctx: IContext, orgID: string): Promise<IApiResponse> {
    try {
      const loginSettings = await Mongo.getLoginSettingsByOrgId(ctx, orgID);
      return ApiResponse.ok(loginSettings ?? {});
    } catch (err) {
      ctx.logger.error("Error - oauth/api.ts/getSAMLSPSetting - failed to login settings", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }
  }

  async updateSAMLSPSetting(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const errors = this.validateRequest({ request, ctx });
    if (errors.length !== 0) {
      throw ApiResponse.invalidRequest(`${errors[0].property} ${errors[0].message}`);
    }

    const { orgID } = ctx.user;
    const { writeToFrontegg, fronteggMigrationStatus, configPriority } =
      await this.getFronteggStatus(ctx, orgID);

    const domainsToUpdate = this.processDomains(request.requestBody.allowedDomains);

    this.validateDomains(domainsToUpdate);

    const changeRequestSAMLConfig = request.requestBody;

    if (writeToFrontegg) {
      await this.handleFronteggUpdate({
        ctx,
        orgID,
        changeRequestSAMLConfig,
        domainsToUpdate,
      });
    }

    if (fronteggMigrationStatus === "complete") {
      return ApiResponse.noContent();
    }

    await this.checkDomainsUsage({ ctx, orgID, domainsToUpdate });

    const loginSettings = await this.getLoginSettings({
      ctx,
      orgID,
      configPriority,
      changeRequestSAMLConfig,
    });

    await this.handleCognitoUpdate({
      ctx,
      orgID,
      loginSettings,
      domainsToUpdate,
    });

    return ApiResponse.noContent();
  }

  validateRequest({ request, ctx }) {
    return Validators.SchemaValidator.validate(
      request.requestBody,
      ctx.params.OpenAPI.definitions.SsoSettingsUpdate,
    );
  }

  async getFronteggStatus(ctx: IContext, orgID: string) {
    return await AuthProviderHelper.getOrgFronteggStatus(ctx, orgID);
  }

  processDomains(allowedDomains: string): string[] {
    let domains = allowedDomains?.split(",") || [];
    domains = domains.map((domain) => domain.trim().toLowerCase());
    return domains.filter(Boolean);
  }

  validateDomains(domains: string[]): void {
    for (const domain of domains) {
      if (!/^([\w-]+\.)+[\w-]{2,20}$/.test(domain)) {
        throw ApiResponse.invalidRequest(`${domain} is invalid`);
      }

      if (["gmail.com", "yahoo.com", "hotmail.com", "outlook.com"].includes(domain)) {
        throw ApiResponse.invalidRequest(`${domain} is not allowed`);
      }
    }
  }

  async handleFronteggUpdate({
    ctx,
    orgID,
    changeRequestSAMLConfig,
    domainsToUpdate,
  }): Promise<void> {
    const fronteggSAML = ctx?.params?.mapSSOConfigurationForFrontegg(changeRequestSAMLConfig);

    const updatedDomains = _.difference(
      domainsToUpdate,
      fronteggSAML?.domains?.map((domainConf) => domainConf.domain),
    );
    const removedDomains = _.difference(
      fronteggSAML?.domains?.map((domainConf) => domainConf.domain),
      domainsToUpdate,
    );
    if (!fronteggSAML.id) {
      return await ctx.params?.authProvider?.createOrganizationSAMLConfig(orgID, fronteggSAML);
    }
    await this.updateFronteggDomains({
      ctx,
      orgID,
      fronteggSAML,
      updatedDomains,
    });
    await this.removeFronteggDomains({
      ctx,
      orgID,
      fronteggSAML,
      removedDomains,
    });
    await ctx.params?.authProvider?.updateOrganizationSAMLConfig(orgID, fronteggSAML);
  }

  async updateFronteggDomains({ ctx, orgID, fronteggSAML, updatedDomains }): Promise<void> {
    for (const domain of updatedDomains) {
      if (domain && fronteggSAML.id) {
        const status: number | undefined =
          await ctx.params?.authProvider?.setOrganizationSAMLConfigDomain(
            orgID,
            fronteggSAML.id,
            domain,
          );
        if (status === 209) {
          throw ApiResponse.invalidRequest(
            `Domain ${domain} is already used in another organization.`,
          );
        } else if (status !== 201) {
          throw ApiResponse.serverError();
        }
      }
    }
  }

  async removeFronteggDomains({ ctx, orgID, fronteggSAML, removedDomains }): Promise<void> {
    for (const domain of removedDomains) {
      if (domain && fronteggSAML.id) {
        const domainConfig = fronteggSAML.domains.find(
          (requestedDomain) => requestedDomain.domain === domain,
        );
        if (domainConfig?.id) {
          await ctx.params?.authProvider?.deleteOrganizationSAMLConfigDomain(
            orgID,
            fronteggSAML.id,
            domainConfig.id,
          );
        }
      }
    }
  }

  async checkDomainsUsage({ ctx, orgID, domainsToUpdate }): Promise<void> {
    const areDomainsUsedInAnyOrgExceptCurrentOne =
      await Mongo.areDomainsUsedInAnyOrgExceptCurrentOne(ctx, orgID, domainsToUpdate);
    if (areDomainsUsedInAnyOrgExceptCurrentOne.areDomainsUsedInAnyOrgExceptCurrentOne) {
      throw ApiResponse.invalidRequest(
        `${areDomainsUsedInAnyOrgExceptCurrentOne.usedDomains.join(
          ", ",
        )} are already used in another organization`,
      );
    }
  }

  async getLoginSettings({
    ctx,
    orgID,
    configPriority,
    changeRequestSAMLConfig,
  }): Promise<ILoginSettings> {
    if (configPriority === "frontegg") {
      try {
        const mongoSAML = ctx?.params?.mapSSOConfigurationForMongo(changeRequestSAMLConfig, orgID);
        const currentLoginSettings = await Mongo.getLoginSettingsByOrgId(ctx, orgID);
        return {
          ...currentLoginSettings,
          ...mongoSAML,
          issuer: currentLoginSettings.issuer,
        };
      } catch (err) {
        ctx.logger.error("Error - oauth/api.ts/getSAMLSPSetting - failed to login settings", {
          error: CIDError.exposeErrorProperties(err),
        });
        throw ApiResponse.serverError(err);
      }
    } else {
      return changeRequestSAMLConfig;
    }
  }

  async handleCognitoUpdate({ ctx, orgID, loginSettings, domainsToUpdate }): Promise<void> {
    try {
      await Mongo.upsertLoginSettingsByOrgId(ctx, orgID, {
        ...loginSettings,
        allowedDomains: domainsToUpdate.map((domain) => ({
          domain,
          isVerified: true,
        })),
      });
    } catch (err) {
      ctx.logger.error("Error - oauth/api.ts/updateSAMLSPSetting - failed to upsert settings", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }
  }

  async getSAMLSPMetadataCert(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const orgID = _.get(request, "pathParams.orgid", "") as string;
    if (!orgID) throw ApiResponse.invalidRequest("Missing required path parameter `orgid`");
    if (!uuid.validate(orgID)) throw ApiResponse.invalidRequest("Invalid path parameter `orgid`");

    const { isFronteggEnabledOrg, readFromFrontegg } =
      await AuthProviderHelper.getOrgFronteggStatus(ctx, orgID);
    if (isFronteggEnabledOrg && readFromFrontegg) {
      try {
        const spPublicCertificate =
          await ctx.params?.authProvider?.getOrganizationSPCertificate(orgID);
        return ApiResponse.ok({ publicCertificate: spPublicCertificate });
      } catch (error) {
        ctx.logger.error("Failed to get idpUrl from frontegg", { error });
        throw ApiResponse.serverError("Unable to get idpUrl from frontegg");
      }
    }

    const [publicKey] = await Service.getSPCertificates(ctx);

    return ApiResponse.ok({ publicCertificate: publicKey });
  }

  async getSAMLSPMetadata(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const orgID = _.get(request, "pathParams.orgid", "") as string;
    if (!orgID) throw ApiResponse.invalidRequest("Missing required path parameter `orgid`");
    if (!uuid.validate(orgID)) throw ApiResponse.invalidRequest("Invalid path parameter `orgid`");

    // Intentionally not checking if the org is enabled for SSO
    // because we want to allow the metadata to be downloaded even if the org is not enabled for SSO
    // This is because the metadata is needed for the SSO setup process and some providers require
    // the metadata to be downloaded before the org is enabled for SSO
    const { isFronteggEnabledOrg, readFromFrontegg } =
      await AuthProviderHelper.getOrgFronteggStatus(ctx, orgID);
    if (isFronteggEnabledOrg && readFromFrontegg) {
      ctx.logger.error("Frontegg not configured to provide SAML metadata file");
      throw ApiResponse.notImplemented();
    }
    try {
      const [publicKey, privateKey] = await Service.getSPCertificates(ctx);
      const spOptions = {
        entity_id: `${Service.getFrontendBaseUrl(ctx)}/sso/metadata/${orgID}`,
        private_key: privateKey,
        certificate: publicKey,
        assert_endpoint: `${Service.getFrontendBaseUrl(ctx)}/sso/signin/${orgID}`,
        allow_unencrypted_assertion: true,
      };
      const sp = new saml2.ServiceProvider(spOptions);

      return ApiResponse.ok(sp.create_metadata());
    } catch (error) {
      ctx.logger.error("Failed to getSAMLSPMetadata", {
        error: CIDError.exposeErrorProperties(error),
      });
      throw ApiResponse.serverError();
    }
  }

  async SAMLSPLogin(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const orgID = _.get(request, "pathParams.orgid");
    if (!orgID) throw ApiResponse.invalidRequest("Missing required path parameter `orgid`");
    if (!uuid.validate(orgID)) throw ApiResponse.invalidRequest("Invalid path parameter `orgid`");
    const { isFronteggEnabledOrg, configPriority } = await AuthProviderHelper.getOrgFronteggStatus(
      ctx,
      orgID,
    );

    if (isFronteggEnabledOrg && configPriority === "frontegg") {
      try {
        const configurations = await ctx.params?.authProvider?.getOrganizationSAMLConfigs(orgID);

        if (!configurations) {
          ctx.logger.error("Failed to get idpUrl from frontegg");
          throw ApiResponse.serverError("Unable to get idpUrl from frontegg");
        }
        const idpUrl = configurations[0]?.ssoEndpoint;
        if (!idpUrl) {
          ctx.logger.error("ssoEndpoint not configured in SSO configuration");
          throw ApiResponse.serverError("No IDP Url configured!");
        }
        return ApiResponse.found(idpUrl);
      } catch (error) {
        ctx.logger.error("Failed to get idpUrl from frontegg", { error });
        throw ApiResponse.serverError("Unable to get idpUrl from frontegg");
      }
    }

    let loginSettings: ILoginSettings;

    try {
      loginSettings = await Mongo.getLoginSettingsByOrgId(ctx, orgID);
    } catch (err) {
      ctx.logger.error("Error - oauth/api.ts/SAMLSPLogin - failed to login settings", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }

    const isSSOEnabled = Service.isSSOEnabledAndFullySetup(loginSettings);
    if (!isSSOEnabled) throw ApiResponse.invalidRequest("SSO is not enabled for this organization");

    const [publicKey, privateKey] = await Service.getSPCertificates(ctx);
    const spOptions = {
      entity_id: `${Service.getFrontendBaseUrl(ctx)}/sso/metadata/${orgID}`,
      private_key: privateKey,
      certificate: publicKey,
      assert_endpoint: `${Service.getFrontendBaseUrl(ctx)}/sso/signin/${orgID}`,
      allow_unencrypted_assertion: true,
    };
    const sp = new saml2.ServiceProvider(spOptions);

    const idpOptions = {
      sso_login_url: _.get(loginSettings, "identityProviderSSOUrl"),
      sso_logout_url: _.get(loginSettings, "identityProviderSSOUrl"),
      certificates: _.get(loginSettings, "publicCertificate"),
    };
    const idp = new saml2.IdentityProvider(idpOptions);

    let loginUrl;
    try {
      loginUrl = await promisify(sp.create_login_request_url).call(sp, idp, {});
    } catch (err) {
      ctx.logger.error("Error - oauth/api.ts/SAMLSPLogin - failed to create login request url", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }

    return ApiResponse.found(loginUrl);
  }

  async SAMLSPAssert(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const orgID = _.get(request, "pathParams.orgid", null);
    if (!orgID) throw ApiResponse.invalidRequest("Missing required path parameter `orgid`");
    if (!uuid.validate(orgID)) throw ApiResponse.invalidRequest("Invalid path parameter `orgid`");
    if (!request.requestBody) throw ApiResponse.invalidRequest("Missing required request body");
    const { isFronteggEnabledOrg, configPriority } = await AuthProviderHelper.getOrgFronteggStatus(
      ctx,
      orgID,
    );

    if (isFronteggEnabledOrg && configPriority === "frontegg") {
      // eslint-disable-next-line @typescript-eslint/naming-convention
      const { RelayState, SAMLResponse } = Object.fromEntries(
        new URLSearchParams(request.requestBody),
      );

      return ApiResponse.ok({
        frontegg: isFronteggEnabledOrg,
        RelayState,
        SAMLResponse,
      });
    }

    let loginSettings: ILoginSettings;

    try {
      loginSettings = await Mongo.getLoginSettingsByOrgId(ctx, orgID);
    } catch (err) {
      ctx.logger.error("Error - oauth/api.ts/SAMLSPAssert - failed to login settings", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }

    const isSSOEnabled = Service.isSSOEnabledAndFullySetup(loginSettings);
    if (!isSSOEnabled) throw ApiResponse.invalidRequest("SSO is not enabled for this organization");

    const [publicKey, privateKey] = await Service.getSPCertificates(ctx);
    const spOptions = {
      entity_id: `${Service.getFrontendBaseUrl(ctx)}/sso/metadata/${orgID}`,
      private_key: privateKey,
      certificate: publicKey,
      assert_endpoint: `${Service.getFrontendBaseUrl(ctx)}/sso/signin/${orgID}`,
      allow_unencrypted_assertion: true,
    };
    const sp = new saml2.ServiceProvider(spOptions);

    const idpOptions = {
      sso_login_url: _.get(loginSettings, "identityProviderSSOUrl"),
      sso_logout_url: _.get(loginSettings, "identityProviderSSOUrl"),
      certificates: _.get(loginSettings, "publicCertificate"),
    };
    const idp = new saml2.IdentityProvider(idpOptions);

    const options = { request_body: parse(request.requestBody) };
    try {
      let samlResponse;
      try {
        samlResponse = await promisify(sp.post_assert).call(sp, idp, options);
      } catch (err) {
        ctx.logger.error("Error on post_assert step", {
          error: CIDError.exposeErrorProperties(err),
        });
        if (
          (err as { message: string }).message.includes("SAML Assertion signature check failed")
        ) {
          throw ApiResponse.forbidden(
            "Your request couldn't be completed. It seems there might be a configuration issue. Please review your settings and try again.",
          );
        }
        throw err;
      }

      const wasAssertionAlreadyUsed = await Mongo.wasAssertionAlreadyUsed(
        ctx,
        samlResponse.response_header.id,
      );
      if (wasAssertionAlreadyUsed) {
        throw ApiResponse.forbidden(
          "Looks like this SSO assertion was already used. Please try again",
        );
      }

      await Mongo.createUsedSSOAssertion(ctx, samlResponse.response_header.id);

      const nameId = samlResponse.user.name_id.toLowerCase();

      const userEmailDomain = nameId.split("@").pop();
      const isDomainAllowed = _.some(
        loginSettings.allowedDomains,
        (domainConf) => domainConf.domain === userEmailDomain,
      );
      if (!isDomainAllowed) {
        throw ApiResponse.forbidden(
          `The email domain @${userEmailDomain} was not found on the the list of allowed domains for this organization.`,
        );
      }

      await Service.enforceMagicLinkOff(nameId, ctx);

      const cognitoToken = await Service.getCognitoTokenByUserLoginID(nameId, orgID, ctx);

      return ApiResponse.ok({ token: cognitoToken });
    } catch (err) {
      ctx.logger.error(
        "Error - oauth/api.ts/SAMLSPAssert - failed to verify assertion or issue a token",
        {
          error: CIDError.exposeErrorProperties(err),
        },
      );
      if (ApiResponse.isApiResponse(err)) {
        return err as IApiResponse;
      }
      throw ApiResponse.serverError("Something went wrong. Please try again.");
    }
  }

  async processSAMLSSORequest(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    let samlRequest = _.get(request, "queryParams.SAMLRequest");
    const relayState = _.get(request, "queryParams.RelayState");
    const token = _.get(request, "queryParams.token", null);

    if (!samlRequest || !relayState)
      throw ApiResponse.invalidRequest("Missing required parameters");
    if (!token) {
      samlRequest = encodeURIComponent(samlRequest);
      ctx.logger.verbose("no token... redirecting ", { request });
      const domainName =
        ctx.env === "prod" ? "https://my.app-center.com" : "https://travel.center.sh";
      const url = `${domainName}/ssoredirect/relayState/${relayState}/SAMLRequest/${samlRequest}`;
      return ApiResponse.found(url);
    }

    samlRequest = decodeURIComponent(samlRequest);
    const requestBody: ISAMLRequest = {
      query: {
        token,
        RelayState: relayState,
        SAMLRequest: samlRequest,
      },
    };
    ctx.logger.info("processing SAML request", {
      relayState,
      SAMLRequest: samlRequest,
      hasToken: !!token,
    });
    return await Service.processSAMLRequest(
      requestBody,
      UserAuthorizer.getUserForAuthorizer.bind(this),
      ctx,
    );
  }

  async getSAMLMetadata(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const entityID = request?.pathParams?.entityid;
    if (!entityID) throw ApiResponse.invalidRequest("Missing required path parameter 'entityid'");
    // Host should be provided by API Gateway by default
    const host = request?.headers?.Host ?? "";
    return await Service.processGetSAMLMetadataRequest(entityID, host, ctx);
  }

  async getAuthToken(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    try {
      const body = request.requestBody;

      return await (body?.grant_type && body.grant_type === "refresh_token"
        ? Service.refreshToken(request, ctx)
        : Service.requestToken(request, ctx));
    } catch (err) {
      ctx.logger.error("getAuthToken error", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.fromError(err);
    }
  }

  async switchOrg(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const [error] = Validators.SchemaValidator.validate(
      request.requestBody,
      ctx.params!.OpenAPI.definitions.SwitchOrgParams,
    );
    if (!_.isNil(error)) throw ApiResponse.invalidRequest(`${error.property} ${error.message}`);
    const { orgID } = request.requestBody;

    if (!uuid.validate(orgID)) throw ApiResponse.invalidRequest("Invalid orgID");

    try {
      const loginID = ctx.user.loginID.toLowerCase();

      const userOrgs = await Users.getUsersByLoginID(ctx, loginID);

      const requestedUserFromOrg = userOrgs.find((user) => user.orgID === orgID);
      if (!requestedUserFromOrg) {
        throw ApiResponse.forbidden("You do not have access to this organization");
      }

      await Service.enforceKillSwitchFlags({
        ctx,
        orgID: requestedUserFromOrg.orgID,
        userID: requestedUserFromOrg.ID,
        email: loginID,
      });

      await Cognito.updateUserAttributes(ctx, loginID, requestedUserFromOrg);

      await Service.enforceMagicLinkOff(loginID, ctx);

      const cognitoToken = await Service.getCognitoTokenByUserLoginIDForSwitchOrg(ctx, loginID);
      return ApiResponse.ok(cognitoToken);
    } catch (err) {
      if (ApiResponse.isApiResponse(err)) {
        throw err;
      }
      ctx.logger.error("switchOrg error", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }
  }

  async getFeatureFlags(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const loginID = decodeEmailPathParam(request?.pathParams?.loginid);
    if (!loginID) throw ApiResponse.invalidRequest("Missing required path parameter `loginid`");
    if (!isValidEmail(loginID)) throw ApiResponse.invalidRequest("Invalid loginid.");
    const redirectOrgID = request?.queryParams?.orgid || null;

    try {
      const featureFlags = await Service.getFeatureFlagsByLoginID(ctx, loginID, redirectOrgID);
      return ApiResponse.ok(featureFlags);
    } catch (err) {
      if (ApiResponse.isApiResponse(err)) {
        throw err;
      }
      ctx.logger.error("getFeatureFlags error", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw ApiResponse.serverError(err);
    }
  }

  private async isUserUnlockAvailable(ctx: IContext): Promise<boolean> {
    const featureFlags = ctx.params?.featureFlags;
    if (!featureFlags) {
      throw new Error("Feature flags not available");
    }

    const flags = await featureFlags.getAllFlags({
      user: { key: ctx.user.ID, email: ctx.user.emailAddress },
      organization: { key: ctx.user.orgID },
    });

    return flags["release-user-unlock"] && !flags["release-frontegg-integration"];
  }
}
