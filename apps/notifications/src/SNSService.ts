import type { SNSEvent } from "aws-lambda";
import _ from "lodash";

import { ApiResponse, RoleCode, type IDependencies, type IUser, type Lambda } from "@core/common";
import { MicroService } from "@core/service";

import { Service } from "./service";

export class SNSService extends MicroService {
  params: IDependencies;

  constructor(packageJSON, params: IDependencies) {
    super(packageJSON);
    this.params = params;
  }

  async invoke(event: SNSEvent, lambdaContext: Lambda.ILambdaContext) {
    const ctx = this.createCIDContext(lambdaContext);

    const messageID = event.Records[0]?.Sns.MessageId;
    if (messageID) {
      ctx.logger.set("requestid", messageID);
    }
    ctx.requestID = messageID;
    ctx.params = this.params;
    ctx.user = {
      ID: "NOTIFICATION_SERVICE",
      loginID: "notifications-service@centerid.com",
      roles: [RoleCode.CR],
    } as IUser;
    const requestMeta = this.getRequestMeta(event);
    ctx.logger.set({ requestmeta: requestMeta });
    ctx.calledBy = requestMeta.calledBy;

    const SNS = event.Records[0]?.Sns;
    if (SNS) {
      const snsMessage = JSON.parse(SNS.Message);
      const topicArn = SNS.TopicArn;

      // Set the org ID on the context so we can get the user profile.
      ctx.user.orgID = snsMessage.key;

      ctx.logger.verbose(
        `Event Bus event ${snsMessage.entityType}.${snsMessage.eventType} received from SNS topic ${topicArn}.`,
        { snsMessage },
      );

      if (_.includes(topicArn, "eventbus-card-updatecardstatus")) {
        await Service.handleCardStatusChangeEvent(snsMessage.data, ctx);
      } else if (_.includes(topicArn, "eventbus-card-ispendingclose")) {
        await Service.handleCardIsPendingCloseEvent(snsMessage.data, ctx);
      } else if (_.includes(topicArn, "eventbus-card-issuecard")) {
        await Service.handleIssueNewCardEvent(snsMessage.data, ctx);
      } else if (_.includes(topicArn, "card-transaction-declined")) {
        await Service.handleTransactionDeclineEvent(snsMessage, ctx);
      } else if (_.includes(topicArn, "eventbus-expense-create")) {
        await Service.handleNewExpenseEvent(snsMessage.data, ctx);
      } else if (
        _.includes(topicArn, "eventbus-expense-batch") &&
        snsMessage.data?.batch?.sendBack
      ) {
        await Service.handleSendBackExpenseEvent(snsMessage.data?.batch?.sendBack, ctx);
      } else if (_.includes(topicArn, "eventbus-expense-sendnotificationtoapprover")) {
        await Service.handleSendNotificationToApprover(snsMessage.data, ctx);
      } else if (_.includes(topicArn, "eventbus-user-delete")) {
        ctx.logger.info("Handle user delete", { data: snsMessage.data });
        await Service.handleDeleteUser(snsMessage.data, ctx);
      } else if (_.includes(topicArn, "eventbus-card-createcardapprovalrequest")) {
        await Service.handleCardApprovalRequestNotification(snsMessage.data, ctx);
      } else {
        ctx.logger.verbose("dont care about this notification; ignoring...", { topicArn });
      }
      return ApiResponse.noContent();
    }
  }
}
