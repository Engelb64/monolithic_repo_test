import type { SQSRecord } from "aws-lambda";
import _ from "lodash";

import { Users } from "@core/center-sdk";
import {
  ApiResponse,
  CARD_REISSUANCE_REMINDERS_LIST,
  Utils,
  type IApiResponse,
  type IContext,
} from "@core/common";
import { LambdaApi } from "@core/service";

import packageJSON from "../../package.json";
import { apiBaseURI } from "../consts";
import { EmailToUser, Reminders } from "../service";
import { getBaseUrl, isAllowedToReceiveEmail } from "../service/helpers";
import { ReplyTo } from "../service/ReplyTo";
import type { IReimbursementParams } from "../types/api/ReimbursementEmail";
import * as Post from "./post";

export class API extends LambdaApi {
  constructor(dependencies?: any) {
    super(packageJSON, dependencies);
    this.checkOrg = false;

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS

    this.on("POST", `${apiBaseURI}/dispatch`, Post.postDispatchEmail, { checkOrg: true });
    this.on("POST", `${apiBaseURI}/reminders/{service}/{reminderType}`, Post.postReminderEmail, {
      checkOrg: true,
    });

    // customer support emails
    this.on("POST", `${apiBaseURI}/customersupport/sendmail`, Post.postCustomerSupportMail);
    this.on("GET", `${apiBaseURI}/customersupport/uploaduri`, Post.getUploadAttachmentUri);
    this.on(
      "POST",
      `${apiBaseURI}/customersupport/cardnotreceived`,
      Post.postCardNotReceivedSupportMail,
    );

    // only for use by other services, used by `users` service
    this.on("POST", `${apiBaseURI}/sendtemplate/private`, Post.postTemplatePrivate);
    this.on(
      "POST",
      `${apiBaseURI}/customersupport/sendtemplate/private`,
      Post.postTemplateToSupportPrivate,
    );
    this.on(
      "POST",
      `${apiBaseURI}/failed-tmc-approver-sync/private`,
      Post.failedTmcApproverSyncEmail,
    );
    this.on("POST", `${apiBaseURI}/locked-card-email/private`, Post.postLockedCardEmail);
    this.on("POST", `${apiBaseURI}/magic-link-email`, Post.postMagicLinkEmail);
    this.on("POST", `${apiBaseURI}/passwordresetemail/private`, Post.postPasswordResetEmail);
    this.on("POST", `${apiBaseURI}/welcomeemail/private`, Post.postWelcomeEmailPrivate);
    this.on("POST", `${apiBaseURI}/cardreplacement/private`, Post.postReplacementEmailPrivate);
    this.on("POST", `${apiBaseURI}/issuevcemail/private`, Post.postIssueNewVirtualCardEmailPrivate);
    this.on("POST", `${apiBaseURI}/welcomeemaillist/private`, Post.postWelcomeEmailsListPrivate);
    this.on(
      "POST",
      `${apiBaseURI}/passwordchangeemail/private`,
      Post.postPasswordChangeEmailPrivate,
    );
    this.on(
      "POST",
      `${apiBaseURI}/validateemailaddress/private`,
      Post.postValidateEmailAddressPrivate,
    );

    // only for use by other services, used by `importer` service
    this.on("POST", `${apiBaseURI}/cardorderingemail/private`, Post.postCardOrderingEmailPrivate);
    // only for use by other services, used by `jobs` service
    this.on("POST", `${apiBaseURI}/lowbalanceemail/private`, Post.postLowCardBalanceEmailPrivate);
    this.on(
      "POST",
      `${apiBaseURI}/lowaccountbalance/private`,
      Post.postLowAccountBalanceEmailPrivate,
    );

    // only for use by `email-importer` service
    this.on("POST", `${apiBaseURI}/receiptemail/private`, Post.postReceiptEmailPrivate);

    this.on("POST", `${apiBaseURI}/sendmail`, Post.postSendMail);

    this.on("POST", `${apiBaseURI}/reimbursement/private`, Post.postReimbursementEmailPrivate);
    // TODO: add end-points for each card reissuance email
  }

  async invokeEventBusEvent(event: any, ctx: IContext): Promise<any> {
    const isRedirected = await Utils.redirectEvent(ctx, event);

    if (isRedirected) {
      return null;
    }

    //Parse the message from the payload.
    const sns = event.Records[0].Sns;
    const messageID = sns.MessageId;
    if (messageID) {
      ctx.logger.set("requestid", messageID);
    }
    ctx.requestID = messageID;

    // want to handle reply-to-emails
    const topicArn = sns.TopicArn?.split(":")[5];
    if (topicArn?.startsWith("replyto-email-received")) {
      return await ReplyTo.handleReplyToMessage(ctx, sns.Message);
    }

    try {
      const message = _.isString(sns.Message) ? JSON.parse(sns.Message) : sns.Message;
      if (topicArn?.startsWith("emails-send-reminders")) {
        const params = {
          service: message.service,
          reminderType: message.reminderType,
          searchBarFilter: message.searchBarFilter,
          customMessage: message.customMessage,
          replyTo: message.replyTo,
        };

        return Reminders.sendReminderEmails(message.orgID, params, ctx);
      }

      if (topicArn?.startsWith("email-delivery-success")) {
        const address = message.mail?.destination?.length
          ? message.mail?.destination.join()
          : "unknown";
        // CX team has a query that consumes this log
        // Log term fix is to productise this
        ctx.logger.info(`Email delivery success. Recipient: ${address}`, { message });
        return ApiResponse.noContent();
      }

      if (topicArn?.startsWith("eventbus-virtual-cards-exported")) {
        return await EmailToUser.sendVirtualCardsExport(message, ctx);
      }

      if (message.entityType && message.eventType) {
        const { entityType, eventType, data, orgID } = message;
        await this.onEventBusEvent(entityType, eventType, data, orgID, ctx);
      }

      //will be removed later after testing
      ctx.logger.verbose("Dwolla SNS Invoked on subscribed EMAIL");
      //
      //NOTE:
      //If the message has an entityType and eventType property, then we know it's an event bus event and
      //we should route it to the onEventBusEvent handler.
      //
      //If it's not an event bus event, then it's a normal SNS message from the card processor.
      //
      if (message.entityType && message.eventType) {
        // we currently ignore these
        ctx.logger.verbose("Event bus event received. Determining if we need to act on it.", {
          message,
        });
      }
    } catch {
      //ignore
    }

    return null;
  }

  protected async onQueuedMessageEvent(record: SQSRecord, ctx: IContext): Promise<IApiResponse> {
    const sqs: { Message: string; TopicArn: string; eventSourceARN: string } = JSON.parse(
      record.body,
    );
    ctx.logger.info("Processing SQS event", { sqs, record });
    const isEmailProcessorEvent = record.eventSourceARN.includes("emails-processor");

    if (sqs.TopicArn) {
      const topicArn = sqs.TopicArn?.split(":")[5];
      const isDwollaTopic = (t) => t.startsWith("dwolla-event-") && t.endsWith(".fifo");
      if (isDwollaTopic(topicArn)) {
        const reimbursementData = _.isString(sqs.Message) ? JSON.parse(sqs.Message) : sqs.Message;
        ctx.logger.verbose("Dwolla SQS Invoked on subscribed EMAIL", { reimbursementData });
        if (reimbursementData?.email?.isActive) {
          const params = reimbursementData.email.params as IReimbursementParams & { topic: string };
          /*
            The ticket https://centerid.atlassian.net/browse/FS-742 requested sending emails to both the spender and FM for certain events.
            However, this change was not expected by customers.

            Commenting out this code until further details are clarified.
          */
          // if (params.fmRecipients?.length && params.notificationType === NotificationType.SP) {
          //   const clonedParams = structuredClone(params);
          //   clonedParams.recipients = clonedParams.fmRecipients!;
          //   clonedParams.notificationType = NotificationType.FM;
          //   clonedParams.customerName = clonedParams.fmCustomerName || "";
          //   await Post.postReimbursementEmail(clonedParams, ctx);
          // }
          return await Post.postReimbursementEmail(params, ctx);
        }
      }
    }
    if (isEmailProcessorEvent) {
      const msgContent = _.isString(sqs.Message) ? JSON.parse(sqs.Message) : sqs.Message;

      ctx.logger.verbose("Processing email SQS event", { msgContent });
      const { emails, fields, template, cc, attachments } = msgContent;
      const templateName = template.split("/")[1]?.split(".")[0];
      ctx.logger.verbose("email template:", { templateName });
      if (CARD_REISSUANCE_REMINDERS_LIST.includes(templateName)) {
        const isCardReissuanceEnabled = await ctx.params?.featureFlags?.getFlagValue(
          {
            organization: { key: fields.orgID },
            user: { key: fields.userID },
          },
          "release-card-reissuance-backend",
        );
        if (!isCardReissuanceEnabled) {
          ctx.logger.verbose(`Card reissuance is not enabled for this user: ${fields.orgID}`);
          return ApiResponse.noContent();
        }
      }
      await EmailToUser.sendMail(emails, fields, template, cc, ctx, attachments);
    }
    return ApiResponse.noContent();
  }

  // eslint-disable-next-line max-params
  protected async onEventBusEvent(
    entityType: string,
    eventType: string,
    data: any,
    _orgID: string,
    ctx: IContext,
  ): Promise<ApiResponse | void> {
    const subscriptionName = `${entityType}-${eventType}`.toLowerCase();
    ctx.logger.verbose(`Handle ${subscriptionName} event with data: `, { data });
    try {
      switch (subscriptionName) {
        case "card-createcardapprovalrequest": {
          const { cardInfo, requestor, orgID } = data ?? {};
          const { userID, limit } = cardInfo ?? {};
          const requesterID = requestor;
          if (userID && requesterID && limit && orgID) {
            ctx.logger.verbose("Send card request to approve email");
            await EmailToUser.sendCardRequestToApproveEmail(
              { cardholderID: userID, requesterID, limit, orgID },
              ctx,
            );
            return;
          }
          ctx.logger.error("Not valid data for send card request to approve email", { data });
          break;
        }
        case "card-replacelostorstolencard": {
          const { cardFormat, userID, orgID } = data ?? {};
          if (userID && orgID && cardFormat === "virtual") {
            const user = await Users.getUserByID(ctx, userID);
            if (!(await isAllowedToReceiveEmail(ctx, user))) {
              ctx.logger.verbose(
                `Skipping email to ${user.loginDecommissioned ? "decommissioned user" : ""} ${user.emailAddress} with emailStatus "${user.emailStatus}"`,
              );
              return;
            }
            ctx.logger.verbose("Send replacement card email", { emailAddress: user.emailAddress });
            await EmailToUser.sendReplacementCardEmail(user, getBaseUrl(ctx.env), ctx);
            return;
          }
          ctx.logger.error("Not valid data for send replacement card email", { data });
          break;
        }
        default: {
          ctx.logger.verbose(`Cards is not interested in this event: ${entityType}-${eventType}`);
          break;
        }
      }
    } catch (error) {
      ctx.logger.error(String(error), { error });
      throw error;
    }
    return ApiResponse.noContent();
  }
}
