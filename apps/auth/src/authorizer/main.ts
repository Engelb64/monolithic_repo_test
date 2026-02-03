// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import type { APIGatewayAuthorizerResult } from "aws-lambda";

import { Permissions } from "@core/center-sdk";
import {
  ApiResponse,
  CIDError,
  getCtx,
  loadConfig,
  RoleCode,
  Utils,
  type IContext,
  type Lambda,
} from "@core/common";
import { SanctionStatus } from "@core/common/src/interfaces/User";
import { LaunchDarklyClient } from "@core/feature-flags/src/server";
import { CenterLogger as Logger, Trace, wrapLambdaHandler, type ILogger } from "@core/logger";
import { ApiGateway, Authorizer, UserAuthorizer } from "@core/service";

import packageJSON from "../../package.json";
import { UnauthorizedError } from "./errors";
import { SessionTrustManager } from "./session-trust-manager";
import { handleToken } from "./token-handling/main";
import { authorizerApply, injectParsedUserAgent } from "./utils";

const featureFlags = new LaunchDarklyClient({
  sdkKey: process.env.FEATURE_FLAGS_SDK_KEY,
  shouldStream: true,
});

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler(
  async (
    event: ApiGateway.IAuthorizerEvent,
    context: Lambda.ILambdaContext,
  ): Promise<APIGatewayAuthorizerResult> => {
    const logger: ILogger = new Logger("@core/authorizer", packageJSON.version);

    const ctx: IContext = getCtx(undefined, logger, loadConfig(), {
      featureFlags,
    });

    const { alias } = Utils.parseARN(context.invokedFunctionArn);
    ctx.alias = alias;
    ctx.logger.set({
      alias: ctx.alias,
      env: ctx.env,
    });

    try {
      if (event.type === "REQUEST") {
        event.authorizationToken = ApiGateway.getHeaderValue(event.headers, "Authorization");
      }
      if (!event.authorizationToken) {
        throw "No authorization header passed to authorizer.";
      }

      const parts = event.authorizationToken.split(" ");
      if (parts.length !== 2) {
        throw 'Authorization header is not in the format "bearer {JWT}".';
      }
      const [tokenType, token] = parts;
      if (tokenType?.toUpperCase() !== "BEARER") {
        throw "Invalid scheme. Must be 'bearer'.";
      }

      if (!token) {
        throw "JWT missing from authorization header.";
      }

      const {
        dynamoUserID: userID,
        isEnabledInAuthProvider,
        userAlias,
        authProviderKind,
      } = await handleToken(ctx, token, event);

      if (!userID) {
        ctx.logger.info("User does not exist", { userAlias });
        throw new UnauthorizedError();
      }

      if (!isEnabledInAuthProvider) {
        ctx.logger.info("User is disabled", { userID, userAlias });
        throw new UnauthorizedError();
      }

      /* This implements the requirement: "trust an already initiated session more than IP geolocation data"
      Trust existing sessions more than IP geolocation data */
      if (authProviderKind === "frontegg") {
        try {
          // Get client IP using existing ApiGateway utility
          const currentIP =
            ApiGateway.getHeaderValue(event.headers, "X-Forwarded-For") ||
            ApiGateway.getHeaderValue(event.headers, "X-Real-IP") ||
            "unknown";
          const sessionInfo = SessionTrustManager.createSessionInfo(
            await handleToken(ctx, token, event),
          );
          if (SessionTrustManager.shouldTrustExistingSession(currentIP, sessionInfo, ctx)) {
            ctx.logger.info("Trusting existing session over IP geolocation data", {
              userId: sessionInfo.userId,
              sessionAgeHours: sessionInfo.sessionAge / 60,
              currentIP,
            });
          }
        } catch (error) {
          // Log error but don't fail authorization - this is just for monitoring
          ctx.logger.warn("Failed to process session trust logic", { error });
        }
      }

      const userAgent = [
        event?.headers?.["User-Agent"],
        event?.headers?.["x-amz-user-agent"],
        event?.headers?.["x-center-user-agent"],
      ]
        .filter(Boolean)
        .join(". ");

      injectParsedUserAgent(ctx, userAgent);

      try {
        const userObject = await UserAuthorizer.getUserForAuthorizer(userID, ctx);
        if (!userObject) {
          throw ApiResponse.invalidRequest("User does not exist.");
        }

        if (userObject.archived) {
          throw ApiResponse.forbidden("User is archived.");
        }

        // Make sure restricted/decommissioned users are logged out
        if (userObject.loginRestricted || userObject.loginDecommissioned) {
          throw new UnauthorizedError();
        }

        // Authorizer lambda should return as fast as possible,
        // and should not make calls outside of VPC unless 100% necessary.
        // For this reason we rely on userObject's sanctionStatus
        // to be in sync with "kill-switch-user-sanction-lock" flag
        if (
          userObject.sanctionStatus &&
          userObject.sanctionStatus !== SanctionStatus.Screened &&
          userObject.sanctionStatus !== SanctionStatus.IncrementalInfoRequested &&
          userObject.sanctionStatus !== SanctionStatus.IncrementalInfoCollected
        ) {
          throw ApiResponse.unavailableForLegalReasons();
        }

        if (authProviderKind === "frontegg") {
          const fronteggEnabled = await ctx.params?.featureFlags?.getFlagValue(
            {
              organization: { key: userObject.orgID },
              user: { key: userObject.ID, email: userObject.emailAddress },
            },
            "release-frontegg-integration",
          );

          if (!fronteggEnabled) {
            throw ApiResponse.forbidden();
          }
        }

        ctx.user = userObject;
      } catch (error) {
        if (ApiResponse.isApiResponse(error)) {
          throw error;
        }
        ctx.logger.error("Failed to get user.", { error });
        throw ApiResponse.serverError(error);
      }

      ctx.logger.set("loginid", ctx.user.loginID);
      ctx.logger.verbose(`Profile for ${ctx.user.loginID} retrieved successfully.`);

      // * authResponse
      ctx.logger.verbose("Building IAM policy document...");

      const authorizer = new Authorizer(event.methodArn, ctx.user);

      //If the user is CR, then we allow full access, and stop evaluating other roles.
      if (ctx.user.hasRole(RoleCode.CR)) {
        ctx.logger.verbose("User has the Center Root role. Granting permission to all APIs.");
        authorizer.allowAll();
      } else if (
        ctx.user.sanctionStatus === SanctionStatus.IncrementalInfoRequested &&
        ctx.user.userScreenedTimestamp
      ) {
        // This if statement should only apply for new users (userScreenedTimestamp field defined) that have been marked as IncrementalInfoRequested, because backbook users should have access to the system as they did before unless they are Rejected/RegionBlocked/etc
        const apiId = {
          prod: {
            users: "t2kvvmgapf",
            organizations: "x08qd42rai",
          },
          stage: {
            users: "s4xikvtgd4",
            organizations: "zqun1glc6b",
          },
        }[ctx.env];

        if (!apiId) {
          throw ApiResponse.invalidRequest("Unrecognized environment");
        }

        const incrementalInfoRequested = await ctx.params?.featureFlags?.getFlagValue(
          {
            organization: { key: ctx.user.orgID },
            user: { key: ctx.user.ID, email: ctx.user.emailAddress },
          },
          "release-user-sanction-info-request",
        );

        if (!incrementalInfoRequested) {
          throw ApiResponse.serverError("Inconsistent user sanction status");
        }

        // Only allow endpoints below. Everything else should be denied
        authorizer.allow("GET", "v3.0/*", apiId.organizations);
        authorizer.allow("GET", "v3.0/me", apiId.users);
        authorizer.allow("PUT", "v3.0/me/incrementalinfo", apiId.users);

        return authorizer.getResponse();
      } else {
        const { permissionData, permissions, constraints } =
          await Permissions.getUsersAccessData(ctx);

        // Divide permissions into allow and deny and prevent denying the same path that is allowed
        // Deny permissions take precedence over allow permissions
        // Example: FM has /dwolla permission, TA has deny /dwolla permission
        // Without dividing this, if user has both roles, they would not have access to /dwolla
        const allowPermissions = permissionData.filter((permission) => !permission.deny);
        const denyPermissions = permissionData.filter((permission) => permission.deny);
        const allowedRoutes = new Set<string>();

        ctx.user.permissions = permissions;
        ctx.user.constraints = constraints;
        authorizer.setUser(ctx.user);

        for (const permission of allowPermissions) {
          authorizerApply(authorizer, permission, allowedRoutes);
        }

        for (const permission of denyPermissions) {
          authorizerApply(authorizer, permission, allowedRoutes);
        }
      }

      const authResponse = authorizer.getResponse();
      ctx.logger.verbose("Authorization complete.", { authResponse });

      if (!authResponse.policyDocument.Statement) {
        throw "No statements applied!";
      }

      return authResponse;
    } catch (err) {
      // Remap any upstream error that wasn't thrown as the correct
      // form of UnauthorizedError.
      const error = (err as ApiResponse).statusCode == 401 ? new UnauthorizedError() : err;

      if (error instanceof UnauthorizedError) {
        Trace.ignoreErrors();
        // Intentionally throw an error here to receive a response with a status of 401 (for the token expired case).
        throw error;
      }

      // Don't turn to verbose, we want to know when this happens
      ctx.logger.error("Authorization Error", { error: CIDError.exposeErrorProperties(error) });

      return {
        principalId: "authorizer",
        policyDocument: {
          Version: "2012-10-17",
          Statement: [
            {
              Action: "execute-api:Invoke",
              Effect: "Deny",
              Resource: "*",
            },
          ],
        },
      };
    }
  },
);
