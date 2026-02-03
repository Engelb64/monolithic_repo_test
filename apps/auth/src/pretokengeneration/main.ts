/**
 * Name:            pretokengeneration.ts
 * Copyright:       Copyright 2015 - 2024 Center ID, All Rights Reserved
 * Description:     This file contains the entry method into the service. It is invoked by the Lambda runtime.
 */

// Datadog initializer must be loaded before everything else in order to instrument the app.
import "dd-trace/init";

import * as AWS from "aws-sdk";

import { CIDError, getCtx, loadConfig, type IContext } from "@core/common";
import { CenterLogger as Logger, wrapLambdaHandler, type ILogger } from "@core/logger";

import packageJSON from "../../package.json";
import {
  Service,
  type CognitoEvent,
  type LambdaContext,
  type OrgInfo,
  type UpdateEventParams,
  type UserInfo,
} from "./Service";

export type LambdaResponse = {
  body: {
    org: OrgInfo;
    user: UserInfo;
    userOrgs: {
      orgID: string;
      orgName: string;
      sandbox: boolean;
      userID: string;
    }[];
  };
};

const lambda = new AWS.Lambda();

/**
 * This method is the entry point into the service. It is invoked by the Lambda runtime.
 *
 * wrapLambdaHandler ensures functionality like our Trace module is active.
 *
 * @param event { any } Event sent from API Gateway to Lambda
 * @param context { Lambda.ILambdaContext } AWS context passed from Lambda runtime environment
 */
export const handler = wrapLambdaHandler(
  async (cognitoEvent: CognitoEvent): Promise<CognitoEvent> => {
    let event = cognitoEvent;

    const logger: ILogger = new Logger("@core/pretokengeneration", packageJSON.version);
    const ctx: IContext = getCtx(undefined, logger, loadConfig());
    ctx.logger.set({ env: ctx.env });

    ctx.logger.verbose(`Environment: ${ctx.env}. AWS region: ${event.region}.`);
    ctx.logger.verbose("Pre-token generation event:", { event });

    AWS.config.region = event.region;
    try {
      const refreshTokenUserId = Service.getRefreshTokenUserId(event);
      const isParallelSessionsFlow =
        event.triggerSource === "TokenGeneration_RefreshTokens" && refreshTokenUserId;

      let user: UserInfo;
      let context: LambdaContext;

      if (isParallelSessionsFlow) {
        user = Service.getUser(event, refreshTokenUserId);
        context = Service.getContext(user);
        ctx.logger.verbose("Lambda context created successfully. Parallel sessions flow.");
      } else {
        user = Service.getUser(event);
        context = Service.getContext(user);
        ctx.logger.verbose("Lambda context created successfully. Single session flow.");
      }

      // Prod CR users are supposed to have an orgID of "CenterID" instead of a UUID. Staging uses an asterisk.
      if (user.orgID === "CenterID" || user.orgID === "*") {
        ctx.logger.verbose("Skipping handler for CR user.");
      } else {
        const { body } = await Service.invokeLambda<LambdaResponse>({
          ctx,
          lambda,
          env: ctx.env,
          functionName: "users-v3-0",
          lambdaAPIRequest: {
            httpMethod: "GET",
            resourcePath: "/v3.0/multientity/pretokengeneration/private",
            context,
          },
        });

        const { user: userInfo, org: currentOrg, userOrgs: userOrgsInfo } = body;

        ctx.logger.verbose("Organization:", { organization: currentOrg });
        ctx.logger.verbose("User:", { user: userInfo });

        if (!currentOrg || !userInfo) {
          ctx.logger.error("Organization or user info not found in the response.", { body });
        }

        const doesUserBelongToRequestedOrg =
          isParallelSessionsFlow && userOrgsInfo?.some((org) => org.userID === refreshTokenUserId);

        const dataToUpdate: UpdateEventParams = {
          event,
          orgInfo: currentOrg,
          userInfo,
        };

        if (doesUserBelongToRequestedOrg) {
          dataToUpdate.parallelSessionsData = {
            userID: userInfo.ID,
            orgID: currentOrg.ID,
          };
        }
        if (isParallelSessionsFlow && !doesUserBelongToRequestedOrg) {
          ctx.logger.verbose(
            `User ${userInfo.ID} does not belong to organization ${currentOrg.ID}.`,
          );
        }

        event = Service.updateEvent(dataToUpdate);

        ctx.logger.verbose("Custom claims added to event response.", { event });
      }
    } catch (error) {
      ctx.logger.error("Unexpected Error!", {
        error: CIDError.exposeErrorProperties(error),
        event: event || "<NULL>",
      });
    }

    ctx.logger.verbose("Done.");
    return event;
  },
);
