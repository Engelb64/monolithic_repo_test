import * as JWT from "jsonwebtoken";
import _ from "lodash";
import moment from "moment";

import { Organizations } from "@core/center-sdk";
import {
  AccessChecker,
  ApiResponse,
  CIDError,
  EmailStatus,
  Env,
  FeatureTogglesV2,
  isValidEmail,
  Permissions,
  RoleCode,
  Time,
  UserBase,
  Utils,
  type Api,
  type IContext,
  type IDefaultApprover,
  type ITravelArrangerOfInfo,
  type IUser,
  type IUserEventData,
  type IUserReference,
} from "@core/common";
import { SanctionStatus } from "@core/common/src/interfaces/User";
import { Validators } from "@core/service";

import DefaultApproverAPI from "../default-approver/api";
import type { DefaultApproverUpsertRequest } from "../default-approver/domain/defaultApprover";
import { Auth, type IPasswordResetPayload } from "./auth";
import AuthProviderCreateUserContextFactory from "./authProviderUtils/createUserContext";
import AuthProviderUserManagementServiceFactory from "./authProviderUtils/userManagement";
import { Cognito } from "./cognito";
import type { IUserPost } from "./put";
import Snapshotter from "./snapshotter";
import {
  areNotificationsDisabled,
  FRONTEGG_USER_LOCKED,
  FRONTEGG_USER_UNLOCKED,
  UserUtilities,
  type UserEventItem,
} from "./utils";
import type {
  FronteggSecrets,
  FronteggUser,
  FronteggWebhookEvent,
  IResetPasswordToken,
} from "./utils/types";

// NOTE:  v5.5.1 will not build if we use import. It will for 4.x, but then we get
//        package-sync errors. Using the following allows us to stay on the 5.5.1
//        version, while also passing package-sync check.
//
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { ObjectId } = require("bson");

type SanctionScreeningMessage = {
  eventType: "incremental_info_requested";
  orgID: string;
  timestamp: string;
  userID: string;
};

const RESET_PASSWORD_EXPIRE_DAYS: number =
  Number.parseInt(process.env.CID_RESET_PASSWORD_EXPIRATION_DAYS ?? "") || 2;

export default class PostUser {
  static async decommission(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    if (!ctx.user.hasRole(RoleCode.CR)) {
      throw ApiResponse.forbidden();
    }

    const loginID = request.queryParams?.loginid;
    if (!loginID) {
      return ApiResponse.parameterRequired("loginid");
    }
    const undo = Utils.asBool(request.queryParams?.undo);
    const forceSync = Utils.asBool(request.queryParams?.force ?? request.queryParams?.forceSync);

    ctx.logger.info(`${undo ? "Undo decommission user" : "Decommission user"} ${loginID}`, {
      forceSync,
    });
    try {
      const users = await UserUtilities.getUsersByLoginID(ctx, loginID);

      const results: unknown[] = [];
      let tryForceSync = false;

      for (const user of users) {
        const decommissionedFlag = await ctx.params?.featureFlags?.getFlagValue(
          {
            organization: { key: user.orgID },
            user: { key: user.ID, email: user.loginID },
          },
          "kill-switch-decommissioned-org",
        );
        const isDecommissioned = Boolean(decommissionedFlag?.enabled);

        if (undo && !user.loginDecommissioned && isDecommissioned) {
          throw ApiResponse.invalidRequest(
            `User ${loginID} is NOT marked as decommissioned but org ${user.orgID} is.`,
          );
        } else if (user.loginDecommissioned && !isDecommissioned) {
          throw ApiResponse.invalidRequest(
            `User ${loginID} is marked as decommissioned but org ${user.orgID} is not.`,
          );
        }

        // Skip users that are already in the desired state
        if (Boolean(user.loginDecommissioned) === isDecommissioned) {
          const message = undo
            ? isDecommissioned
              ? `orgID ${user.orgID}: org and user are decommissioned`
              : `orgID ${user.orgID}: user is still active`
            : isDecommissioned
              ? `orgID ${user.orgID}: user already decommissioned`
              : `orgID ${user.orgID}: org and user are still active`;

          results.push(forceSync ? message + " (force sync)" : message);

          // Trigger a forceSync for this loginID?
          tryForceSync = forceSync;

          // No need to continue and re-decommission this user.
          continue;
        }

        await UserUtilities.decommissionUser({ ctx, user, decommissionedFlag });
        results.push(`orgID ${user.orgID}: user decommissioned successfully`);
      }

      // If requested, sync the organization list to the auth provider.
      // This is mostly to recover from earlier implementations that triggered the
      // sync before dynamodb was updated with the new status.
      if (tryForceSync) {
        const authProviderUserManagement = await AuthProviderUserManagementServiceFactory.create(
          ctx,
          users[0],
        );
        const syncResults = await authProviderUserManagement.syncUserOrganizations(loginID);
        results.push(syncResults);
      }

      return ApiResponse.ok({ results });
    } catch (error) {
      if (ApiResponse.isUnexpectedError(error)) {
        throw ApiResponse.serverError(error);
      }
      throw error;
    }
  }

  static async setDeviceToken(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const req = request.requestBody;
    const { deviceToken } = req;
    const { platform } = req;
    try {
      const endpointARN = await UserUtilities.enablePush(deviceToken, platform, ctx);
      const response = {
        platformARN: endpointARN,
      };
      return ApiResponse.ok(response);
    } catch (error) {
      // @ts-expect-error TS18046
      if (error.statusCode === 400) {
        // @ts-expect-error TS18046
        throw ApiResponse.invalidRequest(error.message);
      }
      throw error;
    }
  }

  static async removeDeviceToken(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const req = request.requestBody;
    const userID = request.pathParams?.userID;
    const platformArn = req.platformARN;
    if (!userID || !platformArn) {
      return ApiResponse.invalidParameter("userID and platformARN required");
    }

    ctx.logger.verbose("remove device token request received", {
      requestBody: request.requestBody,
    });
    try {
      await UserUtilities.disablePush(platformArn, userID, ctx);
      return ApiResponse.noContent();
    } catch (error) {
      // @ts-expect-error TS18046
      if (error.statusCode === 400) {
        // @ts-expect-error TS18046
        throw ApiResponse.invalidRequest(error.message);
      }
      throw error;
    }
  }

  static async setPassword(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    //For now, user's can only set their own passwords.
    const userID = ctx.user.ID;
    if (request.pathParams?.userID !== ctx.user.ID) {
      //TODO: If the user has the CR role, then set the user ID to the value in the path param.
      //Otherwise block the call.
      ctx.logger.error("User is not allowed to call this API.");
      return ApiResponse.forbidden();
    }

    const body = request.requestBody;

    try {
      Validators.SchemaValidator.validateToApiResponse(
        body,
        ctx.params?.OpenAPI.definitions.SetPassword,
      );

      await Auth.setPassword(ctx.user, body.password, ctx);

      await PostUser.sendPasswordChangedEmail(userID, ctx);
      return ApiResponse.noContent();
    } catch (err) {
      // @ts-expect-error TS18046
      if (err.statusCode) throw err;
      throw ApiResponse.serverError(err);
    }
  }

  // no oauth
  static async resetPassword(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const body = request.requestBody;

    try {
      Validators.SchemaValidator.validateToApiResponse(
        body,
        ctx.params?.OpenAPI.definitions.PasswordResetRequest,
      );
      // unencrypt payload from code

      let payload: IPasswordResetPayload;
      try {
        payload = Auth.decodePasswordResetCode(body.code);

        const token: IResetPasswordToken = await UserUtilities.getResetPasswordToken(
          ctx,
          payload.loginID,
        );

        if (!token || payload.code !== token.code || token.expiresAt < Date.now()) {
          throw ApiResponse.forbidden(
            "Reset password failed. Please send a new link and try again.",
          );
        }
      } catch (err) {
        // @ts-expect-error TS18046
        if (err.statusCode) throw err;
        throw ApiResponse.forbidden("invalid code");
      }

      const user = await UserUtilities.getUserByLoginIDWithLastOrgUsed(ctx, payload.loginID);

      await Auth.setPassword(user, body.password, ctx);

      ctx.logger.verbose(`password successfully reset for ${payload.loginID}`);

      if (payload.code) {
        await UserUtilities.clearResetPasswordToken(ctx, payload.loginID);
      }

      await PostUser.sendPasswordChangedEmail(user, ctx);
      return ApiResponse.ok({ result: "Password has been reset" });
    } catch (err) {
      ctx.logger.error("failed to send password reset email", { error: err });
      // @ts-expect-error TS18046
      if (err.statusCode) throw err;
      throw ApiResponse.serverError(err);
    }
  }

  static async sendReplacementCardEmail(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<ApiResponse> {
    const userID = request.pathParams?.userID;
    if (!userID) {
      return ApiResponse.invalidParameter("userID required");
    }

    const user = await UserUtilities.getUserByID(userID, ctx);
    if (user.loginDecommissioned) {
      ctx.logger.warn("Skipping issue virtual card email to decommissioned user", { userID });
      // I don't know what would happen if we return invalidRequest(), so just return noContent
      return ApiResponse.noContent();
    }
    if (await areNotificationsDisabled(ctx, user)) {
      return ApiResponse.noContent();
    }

    const requestService = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/cardreplacement/private",
      ctx,
    );

    const body = {
      user,
    };
    requestService.queryParams = { orgid: user.orgID };
    requestService.body = body;

    return await requestService.send();
  }

  static async sendPasswordResetEmail(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const loginID = request.requestBody?.loginID?.toLowerCase();
    if (!loginID) {
      return ApiResponse.parameterRequired("loginID");
    }

    try {
      const expiresAt = moment().add(RESET_PASSWORD_EXPIRE_DAYS, "days").valueOf();
      const token = await UserUtilities.setResetPasswordToken(ctx, loginID, expiresAt);
      const link = Auth.createPasswordResetLink(ctx, loginID, token, expiresAt);
      // provide a ctx user since this endpoint requires no authorization
      ctx.user = await UserUtilities.getUserByLoginIDWithLastOrgUsed(ctx, loginID);

      if (ctx.user.loginDecommissioned || (await areNotificationsDisabled(ctx, ctx.user))) {
        return ApiResponse.noContent();
      }

      const redirect = Utils.getLambdaServiceRequest(
        "emails",
        3,
        0,
        "POST",
        "/v3.0/passwordresetemail/private",
        ctx,
      );
      redirect.body = { user: ctx.user, link };
      await redirect.send();
    } catch (err) {
      ctx.logger.error(`Failed to send password changed email to user ${loginID}.`, { error: err });
      // don't reveal failure to bots fishing for loginID's
    }

    return ApiResponse.noContent();
  }

  // sent to user when the user changes their password
  static async sendPasswordChangedEmail(user: string | IUser, ctx: IContext): Promise<void> {
    let recipient = user;
    if (typeof recipient === "string") {
      recipient = await UserUtilities.getUserByID(recipient, ctx);
    }
    if (recipient.loginDecommissioned) {
      return;
    }
    if (await areNotificationsDisabled(ctx, recipient)) {
      return;
    }

    ctx.logger.verbose("Sending password changed email to user", { recipient });
    // need a ctx user since this endpoint requires no authorization
    ctx.user = recipient;
    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/passwordchangeemail/private",
      ctx,
    );
    request.body = {
      user: _.pick(recipient, [
        "ID",
        "loginID",
        "firstName",
        "lastName",
        "emailAddress",
        "emailStatus",
        "orgID",
      ]),
    };

    try {
      return await request.send();
    } catch (err) {
      ctx.logger.error(`Failed to send password changed email to user ${recipient.loginID}.`, {
        error: err,
      });
      throw err;
    }
  }

  static async sendWelcomeEmail(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const userID = request.pathParams?.userID;
    if (!userID) {
      return ApiResponse.invalidParameter("userID required");
    }

    const user = await UserUtilities.getUserByID(userID, ctx);
    if (user.loginRestricted) {
      return ApiResponse.invalidRequest(
        "Cannot send welcome email to a user with restricted login access",
      );
    }
    if (user.loginDecommissioned) {
      return ApiResponse.invalidRequest("Cannot send welcome email to a decommissioned user");
    }

    await UserUtilities.sendWelcomeEmailToUser(ctx, user);

    return ApiResponse.noContent();
  }

  static async sendIssueVirtualCardEmail(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<ApiResponse> {
    const userID = request.pathParams?.userID;
    if (!userID) {
      return ApiResponse.invalidParameter("userID required");
    }

    const user = await UserUtilities.getUserByID(userID, ctx);
    if (user.loginDecommissioned) {
      ctx.logger.warn("Skipping issue virtual card email to decommissioned user", { userID });
      // I don't know what would happen if we return invalidRequest(), so just return noContent
      return ApiResponse.noContent();
    }
    if (await areNotificationsDisabled(ctx, user)) {
      return ApiResponse.noContent();
    }

    const requestService = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/issuevcemail/private",
      ctx,
    );

    const body = {
      user,
    };
    requestService.queryParams = { orgid: user.orgID };
    requestService.body = body;
    return await requestService.send();
  }

  static async validateRequest(request: Api.IRequest, ctx: IContext): Promise<void> {
    const body: IUserPost = request.requestBody;
    if (!body) throw ApiResponse.invalidRequest("No request body.");
    body.firstName = body.firstName.trim();
    body.lastName = body.lastName.trim();

    // always generate random password
    // unless user been created by CR (they know what they're doing) or in non-prod environment
    const allowSpecifiedPassword =
      ctx.user.hasRole(RoleCode.CR) || process.env.TSID_ENVIRONMENT != Env.prod;

    // password never kept so not defined on the profile
    if (!request.requestBody.password || !allowSpecifiedPassword) {
      ctx.logger.verbose("No password provided. Generating...");
      request.requestBody.password = UserUtilities.generateStrongPassword();
    }

    if (!body.orgID) {
      ctx.logger.error("No org ID.");
      throw ApiResponse.parameterRequired("orgID");
    }

    if (!body.loginID) {
      ctx.logger.error("No login ID.");
      throw ApiResponse.parameterRequired("loginID");
    }

    if (!body.emailAddress) {
      ctx.logger.error("No email address.");
      throw ApiResponse.parameterRequired("emailAddress");
    }

    if (!isValidEmail(body.emailAddress)) {
      ctx.logger.error("Invalid email address.");
      throw ApiResponse.invalidRequest("Invalid email address.");
    }

    if (!body.lastName) {
      ctx.logger.error("No last name");
      throw ApiResponse.parameterRequired("lastName");
    }

    if (!body.firstName) {
      ctx.logger.error("No first name");
      throw ApiResponse.parameterRequired("firstName");
    }

    UserUtilities.validateName(ctx, body.firstName);
    UserUtilities.validateName(ctx, body.lastName, true);

    // roles are special
    if (!body.roles?.length) {
      ctx.logger.error("No roles specified!");
      throw ApiResponse.parameterRequired("roles");
    }

    // User must be assigned to one or more cost center
    if (!body.costCenterIDs?.length) {
      ctx.logger.error("No cost centers specified!");
      throw ApiResponse.parameterRequired("costCenters");
    }

    if (body.costCenterIDs && body.costCenterIDs.length == 0) {
      ctx.logger.error("No cost centers specified!");
      throw ApiResponse.invalidParameter("costCenters");
    }

    // User must have a default cost center
    if (!body.defaultCostCenterID) {
      ctx.logger.error("No default cost center specified!");
      throw ApiResponse.parameterRequired("defaultCostCenter");
    }

    // inspect the roles and restrict
    UserUtilities.validateRoles(ctx, body.roles);

    // Make all users spenders by default
    if (!body.roles.includes(RoleCode.SP)) {
      ctx.logger.verbose("New user doesn't have an SP role. Adding...");
      request.requestBody.roles.push(RoleCode.SP);
    }

    if (body.billingAddress) {
      const validator = new Validators.AddressValidator();
      await validator.validate(body.billingAddress);
    } else {
      throw ApiResponse.invalidParameter("billingAddress");
    }

    const spotnanaPersonaTypeErrors = Validators.SchemaValidator.validate(
      body.spotnanaPersonaType,
      ctx.params?.OpenAPI.definitions.SpotnanaPersonaType,
    );

    if (spotnanaPersonaTypeErrors.length !== 0) {
      throw ApiResponse.invalidRequest(
        `spotnanaPersonaType ${spotnanaPersonaTypeErrors[0].message}`,
      );
    }

    const [travelPoliciesError] = Validators.SchemaValidator.validate(
      body.travelPolicies,
      ctx.params?.OpenAPI.definitions.TravelPolicies,
    );

    if (travelPoliciesError) {
      throw ApiResponse.invalidRequest(
        `${travelPoliciesError.property} ${travelPoliciesError.message}`,
      );
    }

    if (body.homeAddress) {
      const validator = new Validators.AddressValidator();
      await validator.validate(body.homeAddress);
    }

    if (
      body.loginRestricted &&
      (!body.roles.includes(RoleCode.guestTraveler) ||
        body.spotnanaPersonaType?.toLowerCase() !== "guest")
    ) {
      throw ApiResponse.invalidParameter("loginRestricted");
    }
  }

  static async enabledUser(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const featureFlags = ctx.params?.featureFlags;
    if (!featureFlags) {
      return ApiResponse.serverError("Feature flags not available");
    }

    const flags = await featureFlags.getAllFlags({
      organization: {
        key: ctx.user.orgID,
      },
      user: {
        key: ctx.user.ID,
        email: ctx.user.emailAddress,
      },
    });

    if (!flags["release-manage-user-enablement"]) {
      return ApiResponse.forbidden();
    }

    const { requestBody }: { requestBody?: unknown } = request;

    if (!requestBody || typeof requestBody !== "object") {
      return ApiResponse.invalidRequest("Request body missing");
    }

    if (
      !("loginID" in requestBody) ||
      !requestBody.loginID ||
      typeof requestBody.loginID !== "string"
    ) {
      return ApiResponse.invalidRequest("LoginID missing");
    }

    const opPermitted = await UserUtilities.editAllowedByConstraints(ctx, {
      loginID: requestBody.loginID,
    });
    if (!opPermitted) {
      return ApiResponse.forbidden();
    }

    if (flags["release-frontegg-integration"]) {
      const authProvider = ctx.params?.authProvider;
      if (!authProvider) {
        return ApiResponse.serverError("Auth provider not available");
      }

      const user = await authProvider.getUserByEmail(requestBody.loginID);
      if (!user) {
        return ApiResponse.notFound();
      }

      if (!ctx.user.hasRole(RoleCode.CR) && !user.orgIDs.includes(ctx.user.orgID)) {
        return ApiResponse.forbidden();
      }

      if (user.isEnabled) {
        return ApiResponse.invalidRequest("User is already enabled");
      }

      await authProvider.enableUser(user.ID);
    } else {
      const user = await Cognito.getUser(requestBody.loginID, ctx);
      if (user.Enabled) {
        return ApiResponse.invalidRequest("User is already enabled");
      }

      await Cognito.unblockUser(requestBody.loginID, ctx);
    }

    return ApiResponse.noContent();
  }

  static async disabledUser(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const featureFlags = ctx.params?.featureFlags;
    if (!featureFlags) {
      return ApiResponse.serverError("Feature flags not available");
    }

    const flags = await featureFlags.getAllFlags({
      organization: {
        key: ctx.user.orgID,
      },
      user: {
        key: ctx.user.ID,
        email: ctx.user.emailAddress,
      },
    });

    if (!flags["release-manage-user-enablement"]) {
      return ApiResponse.forbidden();
    }

    const { requestBody }: { requestBody?: unknown } = request;

    if (!requestBody || typeof requestBody !== "object") {
      return ApiResponse.invalidRequest("Request body missing");
    }

    if (
      !("loginID" in requestBody) ||
      !requestBody.loginID ||
      typeof requestBody.loginID !== "string"
    ) {
      return ApiResponse.invalidRequest("LoginID missing");
    }

    const opPermitted = await UserUtilities.editAllowedByConstraints(ctx, {
      loginID: requestBody.loginID,
    });
    if (!opPermitted) {
      return ApiResponse.forbidden();
    }

    if (flags["release-frontegg-integration"]) {
      const authProvider = ctx.params?.authProvider;
      if (!authProvider) {
        return ApiResponse.serverError("Auth provider not available");
      }

      const authProviderUser = await authProvider.getUserByEmail(requestBody.loginID);
      if (!authProviderUser) {
        return ApiResponse.notFound();
      }

      if (!ctx.user.hasRole(RoleCode.CR) && !authProviderUser.orgIDs.includes(ctx.user.orgID)) {
        return ApiResponse.forbidden();
      }

      if (!authProviderUser.isEnabled) {
        return ApiResponse.invalidRequest("User is already disabled");
      }

      const centerUser = await UserUtilities.getUserByLoginID(ctx, {
        loginID: requestBody.loginID,
        orgID: ctx.user.orgID,
        withToggles: false,
        isMultiEntityEnabled: ctx.user.hasToggle("multiEntity"),
      });

      // authProviderUserManagement.disableUser() ensures users are only disabled for the specific org
      // when they're active in other orgs, and globally disabled when no active users remain.
      // Use authProviderUserManagement instead of authProvider directly to handle multi-entity correctly.
      const authProviderUserManagement = await AuthProviderUserManagementServiceFactory.create(
        ctx,
        centerUser,
      );

      await authProviderUserManagement.disableUser({
        email: requestBody.loginID,
        orgID: centerUser.orgID,
        orgUserID: centerUser.ID,
      });
    } else {
      const user = await Cognito.getUser(requestBody.loginID, ctx);
      if (!user.Enabled) {
        return ApiResponse.invalidRequest("User is already disabled");
      }

      await Cognito.blockUser(requestBody.loginID, ctx);
    }

    return ApiResponse.noContent();
  }

  private static async handleFronteggLock(
    fronteggUser: FronteggUser,
    isLocked: boolean,
    ctx: IContext,
  ): Promise<ApiResponse> {
    const userIDs = UserUtilities.getUserIDsFromFronteggData(fronteggUser, ctx);
    if (userIDs.length === 0) {
      return ApiResponse.invalidRequest(
        `The userIds couldn't be extracted ${JSON.stringify(fronteggUser)}`,
      );
    }
    const usersNotFound: string[] = [];
    for (const userID of userIDs) {
      const { user } = await UserUtilities.getUserProjection(ctx, {
        orgID: fronteggUser.tenantId,
        userID,
      });

      if (user) {
        if (Boolean(user.isFronteggLocked) === isLocked) {
          ctx.logger.info(
            `Skipping update for user ${userID}: isFronteggLocked value is already ${isLocked}`,
          );
        } else {
          const event: IUserEventData = {
            orgID: user.orgID,
            loginID: user.loginID,
            ID: user.ID,
            isFronteggLocked: isLocked,
          };
          const addedEvent = await UserUtilities.addUserEvent(ctx, {
            param: event,
            eventType: "update",
            skipEvent: false,
          });
          ctx.logger.verbose("Added event for isFronteggLocked status", { event: addedEvent });
        }
      } else {
        usersNotFound.push(userID);
      }
    }
    return usersNotFound.length === 0
      ? ApiResponse.noContent()
      : ApiResponse.notFound(`User(s) with ID(s) ${usersNotFound.join(", ")} not found.`);
  }

  public static async handleFronteggHook(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<ApiResponse> {
    // @ts-expect-error  TS18048
    const secrets = await ctx.params.SecretsUtils.get<FronteggSecrets>(
      ctx,
      `${ctx.env}-frontegg-api`,
    );

    const token = request.headers["X-Webhook-Secret"];
    if (!token || !secrets?.webhookSecretKey) {
      ctx.logger.warn("No token found in request headers or secret key is not properly setup");
      return ApiResponse.forbidden(
        "No token found in request headers or secret key is not properly setup.",
      );
    }
    try {
      JWT.verify(token, secrets.webhookSecretKey);
    } catch (error) {
      ctx.logger.warn("Signature from headers could not be validated against secret", {
        error: CIDError.exposeErrorProperties(error),
      });
      return ApiResponse.invalidRequest("Invalid signature.");
    }

    const fronteggWebhookEvent = request.requestBody as FronteggWebhookEvent;
    Validators.SchemaValidator.validateToApiResponse(
      fronteggWebhookEvent,
      ctx.params?.OpenAPI.definitions.FronteggWebhookEventRequest,
    );
    switch (fronteggWebhookEvent.eventKey) {
      case FRONTEGG_USER_UNLOCKED:
      case FRONTEGG_USER_LOCKED:
        return PostUser.handleFronteggLock(
          fronteggWebhookEvent.user,
          fronteggWebhookEvent.eventKey === FRONTEGG_USER_LOCKED,
          ctx,
        );
      default:
        ctx.logger.warn(
          `The action ${fronteggWebhookEvent.eventKey ?? "[UNDEFINED]"} is not supported.`,
          {
            fronteggWebhookEvent,
          },
        );
        return ApiResponse.notImplemented();
    }
  }

  /*
  WARNING when editing - Do NOT attempt to log the raw request object
  It may contain raw user submitted passwords!
  */
  static async createUser(request: Api.IRequest, ctx: IContext): Promise<any> {
    const { requestBody, queryParams } = request;
    //TODO: Make sure:
    //      the caller has CR role if requested role is FM
    //      the caller can't create a user with the role of CR
    //      the caller can't create a user not in their org (create a honey pot here?)
    //      we should restrict get orgs to CR only
    //
    try {
      ctx.logger.verbose("Validating request..");
      await PostUser.validateRequest(request, ctx);

      let shouldUpdateArrangerDelegateOf = false;
      let orgID: string;
      let isMultiEntityEnabled = false;
      if (ctx.user.hasRole(RoleCode.CR)) {
        ctx.logger.verbose(`Caller is a CR and creating user or the orgid ${requestBody.orgID}`);
        orgID = requestBody?.orgID;
        isMultiEntityEnabled = await FeatureTogglesV2.orgHasToggle(orgID, "multiEntity", ctx);
      } else if (requestBody.orgID == ctx.user.orgID) {
        orgID = ctx.user?.orgID;
        isMultiEntityEnabled = ctx.user.hasToggle("multiEntity");
      } else {
        throw ApiResponse.invalidRequest("A user cannot create a new user in a different org.");
      }

      const loginRestricted = requestBody.loginRestricted ?? false;
      const onboardTimeStamp = queryParams?.onboard;
      ctx.logger.verbose(`Onboard timestamp: ${onboardTimeStamp}`);
      let sendWelcomeEmail = _.isNil(queryParams?.nowelcomeemail) && !loginRestricted;
      //Make sure a user with the same login doesn't exist first.
      //If the user doesn't exist in Center, then the function call will return an API response
      //with status code 404. If we get anything other than a 404, then bubble the exception.
      try {
        await UserUtilities.getUserByLoginID(ctx, {
          loginID: requestBody.loginID,
          withToggles: false,
          orgID,
          isMultiEntityEnabled,
        });

        return ApiResponse.invalidRequest(
          `User with loginID "${requestBody.loginID}" already exists.`,
        );
      } catch (err) {
        if (_.get(err, "statusCode") !== 404) throw err;
      }

      if (requestBody.roles.includes(RoleCode.guestTraveler)) {
        if (
          !AccessChecker.callerHasAccess(ctx.user, {
            roles: [RoleCode.travelArranger, RoleCode.TM, RoleCode.FM],
            permissions: [Permissions.users.edit],
          })
        ) {
          throw ApiResponse.forbidden("User doesn't have role to create a guest traveler");
        }
        shouldUpdateArrangerDelegateOf = true;
      }

      let delegateOf: string[] | null = null;
      if (Array.isArray(requestBody.delegateOf) && requestBody.delegateOf.length > 0) {
        delegateOf = _.uniq(
          requestBody.delegateOf.map((entry: IUserReference | string): string =>
            typeof entry === "string" ? entry : entry.ID,
          ),
        );
      }

      let travelArrangerOf: string[] | null = null;
      if (Array.isArray(requestBody.travelArrangerOf) && requestBody.travelArrangerOf.length > 0) {
        travelArrangerOf = _.uniq(
          requestBody.travelArrangerOf.map((entry: IUserReference | string): string =>
            typeof entry === "string" ? entry : entry.ID,
          ),
        );
      }

      let travelArrangerOfInfo: ITravelArrangerOfInfo | null = null;
      if (!_.isEmpty(requestBody.travelArrangerOfInfo)) {
        travelArrangerOfInfo = structuredClone(requestBody.travelArrangerOfInfo);
      }

      ctx.logger.verbose("Setting cost centers...");
      const rawCostCenters = await UserUtilities.getCostCentersByIDs(ctx, {
        orgID,
        costCenterIDs: requestBody.costCenterIDs,
      });

      const costCenters = rawCostCenters.map((costCenter) => ({
        ID: costCenter.ID,
        name: costCenter.name,
      }));

      const defaultCostCenter = _.find(
        costCenters,
        (costCenter) => costCenter.ID === requestBody.defaultCostCenterID,
      );
      if (!defaultCostCenter)
        throw ApiResponse.invalidRequest("Default cost center ID is invalid.");

      ctx.logger.verbose("Checking if request has 'insightsViewer' role");
      const insightsViewerOf = {
        costCenters: [],
      };

      if (requestBody.roles?.includes(RoleCode.insightsViewer)) {
        ctx.logger.verbose("Request has 'insightsViewer' role, validating costCenterIDs");

        const costCenterIDs = requestBody?.insightsViewerOf?.costCenterIDs;

        // @ts-expect-error TS2322
        insightsViewerOf.costCenters = await UserUtilities.getInsightsViewerCostCenters(
          orgID,
          costCenterIDs,
          ctx,
        );
      }

      if (delegateOf) {
        if (requestBody.roles?.includes(RoleCode.expenseDelegate)) {
          ctx.logger.verbose("user will be expenseDelegate for users", { delegateOf });
          if (delegateOf.length > 0) {
            const delegateReferences = await UserUtilities.getUsersReferences(ctx, {
              orgID,
              usersOf: delegateOf,
            });

            if (delegateReferences.length != delegateOf.length) {
              // There must have been an ID in delegateOf that wasn't a user ID in the org...
              const userIDs = _.map(delegateReferences, (d) => d.ID);
              const missingUserIDs = _.difference(delegateOf, userIDs);

              throw ApiResponse.invalidRequest(
                `Cannot update delegatesOf, ${JSON.stringify(
                  missingUserIDs,
                )} users do not exist in the org.`,
              );
            }

            requestBody.delegateOf = delegateReferences;
          } else {
            requestBody.delegateOf = [];
          }
        } else {
          throw ApiResponse.invalidRequest(
            "Cannot update delegateOf property of a user that does not have expenseDelegate role.",
          );
        }
      }

      if (travelArrangerOf) {
        if (requestBody.roles?.includes(RoleCode.travelArranger)) {
          if (travelArrangerOf.length) {
            const travelArrangerReferences = await UserUtilities.getUsersReferences(ctx, {
              orgID,
              usersOf: travelArrangerOf,
              property: "travelArrangerOf",
            });

            if (travelArrangerReferences.length != travelArrangerOf.length) {
              // There must have been an ID in delegateOf that wasn't a user ID in the org...
              const userIDs = travelArrangerReferences.map((d) => d.ID);
              const missingUserIDs = _.difference(travelArrangerOf, userIDs);

              throw ApiResponse.invalidRequest(
                `Cannot update travelArrangerOf, ${JSON.stringify(
                  missingUserIDs,
                )} users do not exist in the org.`,
              );
            }
            requestBody.travelArrangerOf = travelArrangerReferences;
          } else {
            requestBody.travelArrangerOf = [];
          }
        } else {
          throw ApiResponse.invalidRequest(
            "Cannot update travelArrangerOf property of a user that does not have travelArranger role.",
          );
        }
      }

      if (travelArrangerOfInfo) {
        if (requestBody.roles?.includes(RoleCode.travelArranger)) {
          await UserUtilities.validateTravelArrangerOfInfo(
            ctx,
            travelArrangerOfInfo,
            ctx.user.orgID,
          );

          if (travelArrangerOfInfo.users?.length) {
            const travelArrangerReferences = await UserUtilities.getUsersReferences(ctx, {
              orgID,
              usersOf: travelArrangerOfInfo.users.map(({ ID }) => ID),
              property: "travelArrangerOfInfo.users",
            });

            travelArrangerOfInfo.users = travelArrangerReferences;
          }
        } else {
          throw ApiResponse.invalidRequest(
            "Cannot update travelArrangerOfInfo property of a user that does not have travelArranger role.",
          );
        }
      }

      if ("phone" in requestBody) {
        const result = UserUtilities.validatePhone(requestBody.phone);
        if (!result.success) {
          throw ApiResponse.invalidRequest(result.error);
        }

        requestBody.phone = result.phone;
      }

      const isSpotnanaDefaultApproverEnabled = await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: ctx.user.orgID },
          user: { key: ctx.user.ID },
        },
        "release-spotnana-default-approver",
      );

      const isEffectiveDefaultApproverEnabled = await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: ctx.user.orgID },
          user: { key: ctx.user.ID, email: ctx.user.emailAddress },
        },
        "release-effective-approver",
      );

      const isUserScreeningTimestampEnabled = await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: ctx.user.orgID },
          user: { key: ctx.user.ID },
        },
        "release-user-screening-timestamp",
      );

      let userScreenedTimestamp: string | undefined;
      if (isUserScreeningTimestampEnabled) {
        userScreenedTimestamp = new Date().toISOString();
      }

      const newUser: IUser = new UserBase({
        archived: false,
        billingAddress: requestBody.billingAddress,
        costCenters,
        createdAt: new Date().toISOString(),
        defaultCostCenter,
        delegateOf: requestBody.delegateOf,
        department: requestBody.department,
        DOB: requestBody.DOB,
        emailAddress: requestBody.emailAddress,
        emailStatus: PostUser.getEmailStatusForNewUser(request),
        employeeID: requestBody.employeeID,
        firstName: requestBody.firstName.trim(),
        homeAddress: requestBody.homeAddress,
        ID: "UNSET",
        // @ts-expect-error TS2740 I think IUser type is incorrect
        insightsViewerOf,
        lastName: requestBody.lastName.trim(),
        loginID: requestBody.loginID.toLowerCase(),
        loginRestricted,
        orgID,
        phone: requestBody.phone,
        roles: requestBody.roles,
        sanctionStatus: SanctionStatus.Null,
        title: requestBody.title,
        travelArrangerOf: requestBody.travelArrangerOf,
        travelArrangerOfInfo: requestBody.travelArrangerOfInfo,
        travelPolicies: requestBody.travelPolicies,
        userScreenedTimestamp,
      });

      // Do not require screening for support users or in non-prod environments
      const isSupportUser = UserUtilities.isSupportUser(newUser);
      if (isSupportUser || ctx.env !== "prod") {
        newUser.sanctionStatus = SanctionStatus.Screened;
        newUser.userScreenedTimestamp = undefined;
      }

      const opPermitted = await UserUtilities.editAllowedByConstraints(ctx, {
        user: newUser,
      });
      if (!opPermitted) {
        throw ApiResponse.forbidden();
      }

      const newUserID = new ObjectId().toString();
      const authProviderCreateUserContext = await AuthProviderCreateUserContextFactory.create(ctx, {
        orgUserID: newUserID,
        isMultiEntityEnabled,
        orgID: newUser.orgID,
        email: newUser.loginID,
        firstName: newUser.firstName,
        lastName: newUser.lastName,
        password: requestBody.password,
      });

      if (!authProviderCreateUserContext.shouldSendWelcomeEmail()) {
        sendWelcomeEmail = false;
      }

      // if we decide to not send welcome email, then we consider email address to be pre-confirmed
      newUser["emailVerified"] = sendWelcomeEmail ? false : true;

      // First, create the user in Auth Provider to reserve the login.
      // Then create the user in Center. If that fails, then delete
      // the user from Auth Provider so the FM can try again.
      await authProviderCreateUserContext.createUser();
      newUser.ID = newUserID;

      // This should never be set when creating new users, but let's be safe just in case.
      const isLoginDecommissioned = await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: orgID },
          user: { key: newUser.ID, email: newUser.loginID },
        },
        "kill-switch-decommissioned-org",
      );
      newUser.loginDecommissioned = Boolean(isLoginDecommissioned?.enabled);

      let tmcDefaultApproverId: string | undefined;

      if (
        isSpotnanaDefaultApproverEnabled &&
        (requestBody?.defaultApprover?.ID || requestBody?.defaultApproverID)
      ) {
        try {
          const tempDefaultApproverID =
            requestBody?.defaultApprover?.ID || requestBody?.defaultApproverID;
          const defaultApproverUser = await UserUtilities.getUserByID(tempDefaultApproverID, ctx);
          if (defaultApproverUser?.integrationInfo?.spotnana?.externalID) {
            tmcDefaultApproverId = defaultApproverUser?.integrationInfo?.spotnana?.externalID;
          } else {
            const org = await Organizations.getOrganization(orgID, ctx);
            if (org?.partnerFields?.spotnana?.orgID) {
              const req = Utils.getLambdaServiceRequest(
                "emails",
                3,
                0,
                "POST",
                "/v3.0/failed-tmc-approver-sync/private",
                ctx,
              );
              req.body = { orgID, orgName: org.name };
              await req.send();
            }
          }
        } catch (error) {
          ctx.logger.error(
            `Failed to get default approver info ${requestBody?.defaultApprover?.ID}`,
            { error },
          );
        }
      }

      // Create initial default approver record in dynamo default approver table
      if (isEffectiveDefaultApproverEnabled) {
        const defaultApproverUpsert: DefaultApproverUpsertRequest = {
          orgID,
          userID: newUser.ID,
          defaultApprover: {
            userID: newUser.ID,
            defaultApproverID: requestBody.defaultApproverID ?? null,
            schedule: requestBody.defaultApproverSchedule,
          },
        };

        try {
          const userDefaultApprover = await DefaultApproverAPI.defaultApproverUpsert(
            defaultApproverUpsert,
            ctx,
          );
          if (userDefaultApprover.defaultApproverID) {
            const defaultApprover: IDefaultApprover = {
              ID: userDefaultApprover.defaultApproverID,
              // add name from default approver user? Need to query for user if so.
            };

            newUser.defaultApprover = defaultApprover;
          }
          if (userDefaultApprover.schedule) {
            newUser.defaultApproverSchedule = userDefaultApprover.schedule;
          }
        } catch (err) {
          // Since we couldn't create the default approver record in Center, we need to remove the login from Auth Provider,
          // and then bubble the error so it can be handled.
          await authProviderCreateUserContext.rollback();

          throw err;
        }
      }

      //Attempt to create creation event in the event store. If this fails, then we won't
      //have any user info in Center, and must delete the corresponding user account in Cognito
      //so the FM can try again in the future.
      let newUserEvent: UserEventItem | null = null;
      try {
        ctx.logger.verbose("Creating user in database...", newUser);
        const eventData = UserUtilities.getUserEventData(newUser, {
          ...requestBody,
          creatorID: ctx.user.ID,
          tmcDefaultApproverId,
        });
        newUserEvent = await UserUtilities.addCreateUserAndAddCostCenterEvents(ctx, {
          userEventData: eventData,
          isImport: false,
          timeStamp: onboardTimeStamp,
        });
      } catch (err) {
        // Since we couldn't create a user in Center, we need to remove the login from Auth Provider,
        // and then bubble the error so it can be handled.
        await authProviderCreateUserContext.rollback();

        throw err;
      }

      try {
        await Snapshotter.handleEvent(newUserEvent, ctx);
      } catch (error) {
        // We need to guarantee snapshot creation for the user since API calls after this one may depend on it.
        // @ts-expect-error error is unknown
        if (error.statusCode === 404) {
          await authProviderCreateUserContext.rollback();

          const message = `Failed to create a snapshot for user ${newUser.ID}.`;
          ctx.logger.error(message, { error });

          throw new Error(message);
        }

        ctx.logger.warn("Unexpected error creating user's first snapshot. This is not fatal.", {
          error,
        });
      }

      // Send SQS message for sanction screening after successful user creation
      try {
        const sanctionMessage: SanctionScreeningMessage = {
          userID: newUser.ID,
          orgID: newUser.orgID,
          eventType: "incremental_info_requested",
          timestamp: new Date().toISOString(),
        };

        const sqsClient = ctx.params?.SanctionScreeningSQSClient;
        if (sqsClient) {
          await sqsClient.send(sanctionMessage);

          ctx.logger.info("Successfully sent sanction screening message to SQS for new user", {
            userID: newUser.ID,
            orgID: newUser.orgID,
            eventType: "incremental_info_requested",
          });
        } else {
          ctx.logger.error("SanctionScreeningSQSClient not available in context parameters");
        }
      } catch (queueError) {
        ctx.logger.error("Failed to notify sanction screening service via SQS for new user", {
          error: queueError,
          userID: newUser.ID,
          orgID: newUser.orgID,
        });
      }

      if (shouldUpdateArrangerDelegateOf) {
        await UserUtilities.writeEventToUpdateDelegateOfForCreator(ctx, ctx.user.ID, newUser);
      }

      ctx.params?.metricEvents?.identify(newUser.ID, {
        "user creation date": Time.now(),
        "user roles": newUser.roles,
        "org id": newUser.orgID,
      });

      return ApiResponse.ok(newUser);
    } catch (err) {
      let errResponse: any;

      const userCreateErrorCode = _.get(err, "code");
      if (userCreateErrorCode && userCreateErrorCode === "UsernameExistsException") {
        //If the user already exists, then we want to ignore the error and create the user profile,
        //since we already know the profile doesn't exist.
        ctx.logger.error(
          `A user with loginID ${requestBody.loginID.toLowerCase()} exists in Cognito, but not in Center.`,
        );
        errResponse = ApiResponse.invalidRequest("Cognito user already exists.");
      }

      // @ts-expect-error TS18046
      if (err.statusCode) {
        ctx.logger.error("Error creating user.", { error: err });
        errResponse = err;
      }

      if (!errResponse) {
        ctx.logger.error("Unexpected error creating user.", { error: err });
        errResponse = ApiResponse.serverError(err);
      }

      throw errResponse;
    }
  }

  static async getUsersByLoginIDs(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const loginIDs: string[] | undefined = request.requestBody?.loginids;
    if (!loginIDs) {
      throw ApiResponse.parameterRequired("loginIDs");
    }
    const orgID = UserUtilities.getOrgID(request, ctx);
    const isMultiEntityEnabled = await FeatureTogglesV2.orgHasToggle(orgID, "multiEntity", ctx);

    const users = await UserUtilities.getUsersByLoginIDs(ctx, {
      loginIDs,
      withToggles: true,
      orgID,
      isMultiEntityEnabled,
    });

    const res = await Promise.allSettled(
      users.map(async (user) => {
        if (!user) {
          ctx.logger.warn("user not returned from db");
          throw ApiResponse.notFound();
        }

        if (!Utils.asBool(request.queryParams?.skipdelegateof)) {
          user.delegateOf = (await UserUtilities.getLatestUsersOf(ctx, {
            orgID: user.orgID,
            userOfArray: user.delegateOf,
          })) as IUserReference[];

          if (!ctx.user.hasToggle("web.ui.travel.guestTraveler")) {
            user.travelArrangerOf = (await UserUtilities.getLatestUsersOf(ctx, {
              orgID: user.orgID,
              userOfArray: user.travelArrangerOf,
            })) as IUserReference[];
          } else if (user.travelArrangerOfInfo?.users) {
            user.travelArrangerOfInfo.users = (await UserUtilities.getLatestUsersOf(ctx, {
              orgID: user.orgID,
              userOfArray: user.travelArrangerOfInfo.users,
            })) as IUserReference[];
          }
        }

        const hasPermission =
          user.ID === ctx.user.ID ||
          (ctx.user.hasRole(RoleCode.EA) &&
            user.defaultApprover &&
            user.defaultApprover?.ID === ctx.user.ID) ||
          ctx.callerHasAdminAccess();
        if (!hasPermission) throw ApiResponse.forbidden();
        ctx.logger.verbose("Returning requested user..");

        return UserUtilities.formatUserForReturn(user);
      }),
    );

    const fulfilled = res.reduce<IUser[]>((acc, r) => {
      if (r.status === "fulfilled" && r.value) {
        acc.push(r.value);
      }
      return acc;
    }, []);

    return ApiResponse.ok(fulfilled);
  }

  private static getEmailStatusForNewUser(request: Api.IRequest): EmailStatus {
    const shouldDisableEmails = request.requestBody?.emailsDisabled === true;
    if (shouldDisableEmails) {
      return EmailStatus.undeliverable;
    }

    const shouldValidateEmail = _.isNil(request.queryParams?.noemailvalidation);

    return shouldValidateEmail ? EmailStatus.uncheck : EmailStatus.ignore;
  }

  static async batchGetUsers(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    try {
      const { keys } = request.requestBody;
      const users = await UserUtilities.getBatchUsersByIDs(ctx, keys);
      ctx.logger.verbose(`Received ${_.size(users)} users in org ${ctx.user.orgID}`);
      return ApiResponse.ok(users);
    } catch (err) {
      ctx.logger.error("Unexpected error batch getting users.", { error: err });
      throw ApiResponse.serverError(err);
    }
  }

  static async getUsersByTmcIds(request: Api.IRequest, ctx: IContext) {
    try {
      const orgID = request.queryParams?.orgid;
      const tmc = request.queryParams?.tmc;
      if (!orgID) return ApiResponse.invalidRequest("Org id cannot be empty.");
      if (!tmc) return ApiResponse.invalidRequest("TMC cannot be empty.");
      if (!request.requestBody) return ApiResponse.requestBodyRequired();
      if (_.isEmpty(request.requestBody))
        return ApiResponse.invalidRequest("Request body cannot be an empty object.");

      const ids = request.requestBody?.ids;
      if (!ids?.length) return ApiResponse.invalidRequest("Ids cannot be empty.");

      const res = await UserUtilities.getUsersByTmcExternalIds(ctx, {
        orgID,
        tmc,
        ids,
      });

      return ApiResponse.ok(res);
    } catch (err) {
      ctx.logger.error("Unexpected error getUsersByTmcIds private.", {
        error: err,
      });
      throw ApiResponse.serverError(err);
    }
  }

  static async batchGetUsers_private(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    try {
      const { userIDs, orgID, properties, includeArchived = false } = request.requestBody;
      const users = await UserUtilities.getBatchUsersByIDs(ctx, userIDs, includeArchived);
      const formattedUsers: IUserEventData[] = [];
      for (const user of users) {
        // We are working with users object that is actually inside data
        formattedUsers.push(UserUtilities.formatUserForReturn(user, properties));
      }
      ctx.logger.verbose(`Returning ${users.length} users for orgID=${orgID}`);

      return ApiResponse.ok(formattedUsers);
    } catch (err) {
      ctx.logger.error("Unexpected error batch getting users private.", {
        error: err,
      });
      throw ApiResponse.serverError(err);
    }
  }
}
