import type { SNSEvent, SQSRecord } from "aws-lambda";
import _ from "lodash";

import {
  ApiResponse,
  FeatureTogglesV2,
  Permissions,
  RoleCode,
  Utils,
  type Api,
  type IContext,
  type IUser,
} from "@core/common";
import type { IDBEventItem } from "@core/dynamodb";
import { LambdaApi } from "@core/service";

import packageJSON from "../../package.json";
import { defaultApproverBulkUpdate } from "../default-approver/api/defaultApproverBulkUpdate";
import type { DefaultApproverBulkUpdateRequest } from "../default-approver/domain/defaultApprover";
import AppReview from "./appReview";
import DeleteUser from "./delete";
import { Dwolla } from "./dwolla";
import { DwollaEventHandlerFactory } from "./dwollaEventHandler";
import GetUser from "./get";
import { PatchUser } from "./patch";
import { Policies } from "./policies";
import PostUser from "./post";
import PutUser from "./put";
import Snapshotter from "./snapshotter";
import { UserUtilities } from "./utils";

export class API extends LambdaApi {
  constructor(dependencies: any) {
    super(packageJSON, dependencies);
    this.checkOrg = false;
    //
    // Endpoint handlers.
    //

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS
    this.on("OPTIONS", "/v3.0/resetpassword", LambdaApi.handleOptionsRequest); // CORS
    this.on("OPTIONS", "/v3.0/passwordresetemail", LambdaApi.handleOptionsRequest); // CORS

    this.on("GET", "/v3.0", GetUser.getUsers.bind(GetUser));
    this.on("GET", "/v3.0/simplelist", GetUser.getSimpleUsersList.bind(GetUser), {
      accessRequirements: {
        roles: [RoleCode.FM],
        permissions: [
          Permissions.users.read,
          Permissions.rules.read,
          Permissions.cards.edit,
          Permissions.cards.action.issue,
          Permissions.costcenters.admin,
          Permissions.expensetypes.admin,
          Permissions.fields.admin,
          Permissions.forms.admin,
          Permissions.notifications.read,
          Permissions.notifications.admin,
          Permissions.reimbursements.admin,
        ],
      },
    });
    this.on("POST", "/v3.0/batch", PostUser.batchGetUsers.bind(PostUser));
    this.on("POST", "/v3.0/loginids", PostUser.getUsersByLoginIDs.bind(PostUser));
    this.on("POST", "/v3.0/batch/private", PostUser.batchGetUsers_private.bind(PostUser));
    this.on("POST", "/v3.0/bulk/defaultapprover", API.defaultApproverBulkUpdate.bind(API));
    this.on("POST", "/v3.0/tmc/private", PostUser.getUsersByTmcIds.bind(PostUser));
    this.on("GET", "/v3.0/private", GetUser.getUsers_private.bind(GetUser));
    this.on("GET", "/v3.0/me", GetUser.getUserMe.bind(GetUser));
    this.on("GET", "/v3.0/reminders", GetUser.getReminders.bind(GetUser));
    this.on("GET", "/v3.0/{userID}", GetUser.getUserByID.bind(GetUser));
    this.on(
      "GET",
      "/v3.0/ssoinfo/{email}/private",
      GetUser.getUserSSOInfoByEmail_private.bind(GetUser),
    ); // only for use by oauth service
    this.on("GET", "/v3.0/{userID}/private", GetUser.getUserByID_private.bind(GetUser)); // only for use by other services
    this.on("GET", "/v3.0/{userID}/authorizer", GetUser.getUserForAuthorizer.bind(GetUser)); // only for use by authorizer service
    this.on("GET", "/v3.0/travelers", GetUser.getTravelers.bind(GetUser));

    this.on("POST", "/v3.0", PostUser.createUser.bind(PostUser));
    this.on("PATCH", "/v3.0/me", PatchUser.handleRequest.bind(PatchUser));
    this.on("PUT", "/v3.0/me/incrementalinfo", PutUser.updateIncrementalInfo.bind(PutUser));
    this.on("POST", "/v3.0/fronteggwebhook", PostUser.handleFronteggHook.bind(PostUser));
    this.on("PUT", "/v3.0/fraudalert", PutUser.enableFraudAlert.bind(PutUser));
    this.on("PUT", "/v3.0/updateaddress", PutUser.updateAddress.bind(PutUser));
    this.on("PATCH", "/v3.0/{userID}", PatchUser.handleRequest.bind(PatchUser));
    this.on("PUT", "/v3.0/{userID}", PutUser.handleRequest.bind(PutUser));
    this.on("PUT", "/v3.0/{userID}/devicetoken", PostUser.setDeviceToken.bind(PostUser));
    this.on("PUT", "/v3.0/{userID}/removedevicetoken", PostUser.removeDeviceToken.bind(PostUser));
    this.on("PUT", "/v3.0/bulk/private", PutUser.bulkUpdate_private.bind(PutUser));
    this.on("PUT", "/v3.0/bulk/removerole/private", PutUser.bulkRemoveRole_private.bind(PutUser));

    this.on("POST", "/v3.0/decommission/private", PostUser.decommission.bind(PostUser));

    this.on("GET", "/v3.0/status/{loginID}", GetUser.userStatus.bind(GetUser));
    this.on("POST", "/v3.0/enable", PostUser.enabledUser.bind(PostUser));
    this.on("POST", "/v3.0/disable", PostUser.disabledUser.bind(PostUser));
    this.on("PUT", "/v3.0/resetpassword", PostUser.resetPassword.bind(PostUser));
    this.on("PUT", "/v3.0/{userID}/password", PostUser.setPassword.bind(PostUser));
    this.on("POST", "/v3.0/{userID}/welcomeemail", PostUser.sendWelcomeEmail.bind(PostUser));
    this.on(
      "POST",
      "/v3.0/{userID}/cardreplacement",
      PostUser.sendReplacementCardEmail.bind(PostUser),
    );
    this.on(
      "POST",
      "/v3.0/{userID}/issuevcemail",
      PostUser.sendIssueVirtualCardEmail.bind(PostUser),
    );
    this.on("POST", "/v3.0/passwordresetemail", PostUser.sendPasswordResetEmail.bind(PostUser));

    this.on("DELETE", "/v3.0/{userID}", DeleteUser.deleteUser.bind(DeleteUser));

    this.on("GET", "/v3.0/uploaduri", GetUser.getUsersFileURI.bind(GetUser));
    this.on("GET", "/v3.0/verifyfile/{filename}", GetUser.verifyUserFile.bind(GetUser));
    this.on("PUT", "/v3.0/import", PutUser.importUsers.bind(PutUser));
    this.on("PUT", "/v3.0/importdelegates", PutUser.importDelegates.bind(PutUser));
    this.on("GET", "/v3.0/export", GetUser.exportUsers.bind(GetUser));

    // Dwolla integration
    this.on("GET", "/v3.0/{userID}/dwolla", Dwolla.getDwollaCustomer.bind(Dwolla));
    this.on("POST", "/v3.0/{userID}/dwolla", Dwolla.addDwollaCustomer.bind(Dwolla));
    this.on(
      "PUT",
      "/v3.0/{userID}/dwolla/{fundingSourceID}",
      Dwolla.addDwollaFundingSource.bind(Dwolla),
    );
    this.on(
      "DELETE",
      "/v3.0/{userID}/dwolla/funding-sources",
      Dwolla.deleteDwollaFundingSources.bind(Dwolla),
    );
    this.on("DELETE", "/v3.0/{userID}/dwolla", Dwolla.removeDwollaCustomer.bind(Dwolla));

    this.on(
      "GET",
      "/v3.0/{userID}/travelarrangerusers",
      GetUser.getExtractedUsersByTravelArranger_private.bind(GetUser),
    );

    //Multi-Entity

    this.on("GET", "/v3.0/orgs", GetUser.getAllUserOrgs.bind(GetUser));
    this.on("GET", "/v3.0/{userID}/orgs/private", GetUser.getAllUserOrgs_private.bind(GetUser));
    this.on(
      "GET",
      "/v3.0/multientity/pretokengeneration/private",
      GetUser.getInfoForPreTokenGeneration_private.bind(GetUser),
    );

    // App review
    this.on("POST", "/v3.0/{userID}/appreview", AppReview.postReview.bind(AppReview));

    // Policy Sync
    this.on("POST", "/v3.0/sync/policies", API.syncPolicies.bind(API));
  }

  protected async onQueuedMessageEvent(record: SQSRecord, ctx: IContext): Promise<any> {
    const sqs: { Message: string; TopicArn: string } = JSON.parse(record.body);
    const topicArn = sqs.TopicArn?.split(":")[5];

    if (topicArn && topicArn.startsWith("dwolla-event-") && topicArn.endsWith(".fifo")) {
      const reimbursementData =
        typeof sqs.Message === "string" ? JSON.parse(sqs.Message) : sqs.Message;

      ctx.logger.verbose("Dwolla SQS Invoked on subscribed User", { reimbursementData });
      if (reimbursementData?.user?.isActive) {
        const { params } = reimbursementData.user;
        if (!params.topic) {
          return ctx.logger.error("Dwolla event topic is required!");
        }
        try {
          const handler = DwollaEventHandlerFactory.create(params.topic);
          await handler.handle(reimbursementData, ctx);
        } catch (error) {
          // @ts-expect-error TS18046
          if (error.message) {
            ctx.logger.error("Dwolla event failed with error", { error });
          }
        }
      }
    }
    return ApiResponse.noContent();
  }

  async invokeEventBusEvent(event: SNSEvent, ctx: IContext): Promise<void> {
    const [record] = event.Records;
    if (!record) {
      throw new Error("No record found in event");
    }

    const sns = record.Sns;

    const isRedirected = await Utils.redirectEvent(ctx, event);

    if (isRedirected) {
      return;
    }

    const messageID = sns.MessageId;
    if (messageID) {
      ctx.logger.set("requestid", messageID);
    } else {
      ctx.logger.set("requestid", Utils.newID());
    }
    ctx.requestID = messageID;
    ctx.params = this.params;
    ctx.user = {
      ID: "USERS_SERVICE",
      loginID: "users-service@centerid.com",
    } as IUser;

    const requestMeta = this.getRequestMeta(event);
    ctx.logger.set({ requestmeta: requestMeta });
    ctx.calledBy = requestMeta.calledBy;

    const message = typeof sns.Message === "string" ? JSON.parse(sns.Message) : sns.Message;

    //
    //NOTE:
    //If the message has an entityType and eventType property, then we know it's an event bus event and
    //we should route it to the onEventBusEvent handler.
    //
    //If it's not an event bus event, then it's a normal SNS message from the card processor.
    //
    if (message.entityType && message.eventType) {
      ctx.logger.verbose("Event bus event received. Determining if we need to act on it.", {
        message,
      });
      await this.onReceiveEventBusEvent(message, ctx);
      // @ts-expect-error TS2322
      return null;
    }

    const topicArn = sns.TopicArn;
    ctx.logger.verbose("Users get an event from topic arn:", { topicArn });

    ctx.logger.verbose("Extracted message", { message });

    if (_.includes(topicArn, "email-delivery-failure")) {
      try {
        await UserUtilities.handleEmailBounce(ctx, message);
        return;
      } catch (e) {
        // @ts-expect-error TS18046
        if (e.statusCode === 404) {
          return;
        }
        ctx.logger.error("Error processing email bounce", { error: e, message });
        throw e; // TODO: check on error to decide if it is retryable. If not - return allDone();
      }
    } else if (_.includes(topicArn, "costcenter-update-spenders")) {
      try {
        await Snapshotter.updateUsersCostCenter(message, ctx);
      } catch (error) {
        ctx.logger.error("updateUsersCostCenter error", { error });
        throw error;
      }
    }
  }

  async onReceiveEventBusEvent(event: IDBEventItem, ctx: IContext): Promise<void> {
    try {
      ctx.logger.verbose(
        `${event.entityType}.${event.eventType} event received for org ID: ${event.key}`,
        {
          data: event.data,
        },
      );
      const orgID = event.key;
      if (!orgID) {
        throw new Error("orgID is required");
      }

      ctx.user.orgID = orgID;
      await this.createUserToggles(orgID, ctx);
      // We must be careful processing events that can fire close to user creation. The standard approach of
      //   read snapshot, modify snapshot, write snapshot can result in some updates getting clobbered.
      // Using the method, handleDiscreteEvent, updates specific snapshot properties instead of resnapshotting
      if (event.entityType === "user" && event.eventType === "cardOrderingStatus") {
        await Snapshotter.handleDiscreteEvent(event, ctx);
        return;
      }
      const eventType = event.eventType?.toLowerCase();
      const entityType = event.entityType?.toLowerCase();

      if (event.immediate !== "user") {
        if (
          (entityType === "card" && ["addcard", "replacelostorstolencard"].includes(eventType)) ||
          (entityType === "costcenter" && eventType === "adduser")
        ) {
          await Snapshotter.handleDiscreteEvent(event, ctx);
        } else if (
          entityType === "user" ||
          (entityType === "costcenter" && ["removeuser", "rename"].includes(eventType)) ||
          (entityType === "rule" && ["create", "update"].includes(eventType)) ||
          (entityType === "user" &&
            ["addfundingsource", "removefundingsource"].includes(eventType)) ||
          (entityType === "field" && ["delete"].includes(eventType))
        ) {
          try {
            await Snapshotter.handleEvent(event, ctx);
            ctx.logger.verbose("user snapshot successful.");
          } catch (err) {
            // Eating the error so that SNS doesn't retry
            ctx.logger.error("An error occurred while Users was responding to the SNS event.", {
              error: err,
            });
          }
        }
      } else if (entityType === "user" && eventType === "create") {
        await Snapshotter.handlePostUserCreateEvent(event, ctx);
      }

      return;
    } catch (error) {
      ctx.logger.error("onReceiveEventBusEvent error", { error });
      throw error;
    }
  }

  async createUserToggles(orgID: string, ctx: IContext): Promise<void> {
    ctx.user.toggles = await FeatureTogglesV2.getForOrg(orgID, ctx);
    ctx.user.hasToggle = (toggleName: string): boolean => {
      return _.includes(ctx.user.toggles, toggleName);
    };
  }

  static async defaultApproverBulkUpdate(request: Api.IRequest, ctx: IContext) {
    const updateRequest: DefaultApproverBulkUpdateRequest = {
      items: request.requestBody,
    };
    const response = await defaultApproverBulkUpdate(updateRequest, ctx);
    for (const userChange of response) {
      if (!userChange?.defaultApprover) {
        continue;
      }

      const { user } = await UserUtilities.getUserProjection(ctx, {
        orgID: ctx.user.orgID,
        userID: userChange.ID,
      });

      if (!user || user.defaultApprover?.ID === userChange.defaultApprover.ID) {
        continue;
      }

      await UserUtilities.addUserEvent(ctx, {
        param: {
          defaultApprover: userChange.defaultApprover,
          ID: user.ID,
          loginID: user.loginID,
          orgID: ctx.user.orgID,
          changes: ["defaultApprover"],
        },
        eventType: "update",
        skipEvent: false,
      });
    }

    return ApiResponse.ok(response);
  }

  static async syncPolicies(request: Api.IRequest, ctx: IContext) {
    const orgID = request.queryParams?.orgid;
    if (!orgID) return ApiResponse.invalidRequest("No orgID.");
    const type = request.queryParams?.type;
    const dryRun = Utils.asBool(request.queryParams?.dryRun) ?? true;
    switch (type) {
      case "expenses.approval.setApprover.default":
        return await Policies.syncDefaultApprover(ctx, { orgID, dryRun, type });
      default:
        return ApiResponse.invalidRequest(`Invalid type: ${type}`);
    }
  }
}
