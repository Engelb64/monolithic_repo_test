/**
 * Name:            api.ts
 * Copyright:       Copyright 2015 - 2017 Center ID, All Rights Reserved
 * Description:     This file contains a class named API. the entry method into the service. It is invoked by the Lambda runtime.
 * Usage:
 *                  1. In the class constructor, use the on() method to register your route handlers.
 *                  2. Create one or more methods to handle the API requests registered in step 1.
 *                  3. Specify path path parameter names in curly braces. They are used for route handler matching
 *                     as well as to populate named parameters in the request.pathParams.
 */
import type { SQSRecord } from "aws-lambda";
import _ from "lodash";

import {
  notificationRecipientKeys,
  Organizations,
  Users,
  type NotificationRecipient,
} from "@core/center-sdk";
import {
  AlertsSubjectCode,
  CARD_REISSUANCE_SUBJECTCODE_LIST,
  CIDError,
  type Api,
  type IApiResponse,
  type IContext,
  type IDependencies,
  type INotification,
  type IPaginatedResponse,
  type IUser,
  type SendPushNotificationInput,
} from "@core/common";
import { ApiResponse, LambdaApi } from "@core/service";

import packageJSON from "../package.json";
import {
  CardBalanceNotification,
  CardProgramBalanceNotification,
  ReimbursementNotification,
  RemindersNotification,
  type BaseNotificationHandler,
} from "./handlers";
import { Mongo } from "./mongo";
import { areNotificationsDisabled, Service } from "./service";
import { NotificationType, type IAdditionalDataList, type IEmailNotification } from "./types";
import {
  CardDeclinesValidator,
  LowCardBalanceValidator,
  LowProgramsFundValidator,
  ReimbursementsValidator,
  RemindersValidator,
  type BaseValidator,
} from "./validators";

type INotificationsPaginatedResponse = {
  actionsCount?: number;
  alertsCount?: number;
} & IPaginatedResponse<INotification>;

const MapNotificationHandlerToType: Record<NotificationType, BaseNotificationHandler | null> = {
  [NotificationType.LOW_CARD_BALANCE]: new CardBalanceNotification(),
  [NotificationType.LOW_PROGRAM_FUNDS]: new CardProgramBalanceNotification(),
  [NotificationType.SUBMITTAL_REMINDERS]: new RemindersNotification(),
  [NotificationType.APPROVAL_REMINDERS]: new RemindersNotification(),
  [NotificationType.REIMBURSEMENTS]: new ReimbursementNotification(),
  [NotificationType.CARD_DECLINES]: null,
};

export class API extends LambdaApi {
  constructor(dependencies: IDependencies) {
    super(packageJSON, dependencies);

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS

    this.on("GET", "/v3.0", this.getNotifications.bind(this));
    this.on("PUT", "/v3.0/{notificationID}/readstatus", this.updateReadStatus.bind(this));
    this.on("POST", "/v3.0/pushnotifications", this.sendMeAPushNotification.bind(this));
    this.on("GET", "/v3.0/emails", this.getEmailNotification.bind(this));
    this.on("POST", "/v3.0/emails", this.updateEmailNotifications.bind(this));
    this.on("POST", "/v3.0/sending/private", this.checkAndSendNotification.bind(this));
  }

  protected async onQueuedMessageEvent(record: SQSRecord, ctx: IContext): Promise<IApiResponse> {
    const { body, eventSourceARN } = record;
    const sqs: { Message: string; TopicArn: string } = JSON.parse(body);
    ctx.logger.verbose("Processing SQS event", { sqs });
    if (eventSourceARN.includes("notifications-processor")) {
      try {
        const sqsMsg: SendPushNotificationInput = _.isString(sqs.Message)
          ? JSON.parse(sqs.Message)
          : sqs.Message;
        const { notification } = sqsMsg;
        const { subjectCode, orgID, userID } = notification;
        const isCardReissuanceReminder = CARD_REISSUANCE_SUBJECTCODE_LIST.includes(
          subjectCode as AlertsSubjectCode,
        );
        ctx.logger.verbose("isCardReissuanceReminder", { isCardReissuanceReminder, subjectCode });
        if (isCardReissuanceReminder) {
          const featureFlags = ctx.params?.featureFlags;
          Service.validateNotificationProcessorRequiredFields(ctx, sqsMsg);
          const isCardReissuanceEnabled = featureFlags?.getFlagValue(
            {
              organization: { key: orgID ?? "" },
              user: { key: userID ?? "" },
            },
            "release-card-reissuance-backend",
          );
          if (!isCardReissuanceEnabled) {
            ctx.logger.verbose(`Card reissuance is not enabled for this user: ${orgID}`);
            return ApiResponse.noContent();
          }
        }
        await Service.sendPushNotification(ctx, sqsMsg);
      } catch (error) {
        ctx.logger.error("Error processing SQS event", {
          error: CIDError.exposeErrorProperties(error),
        });
        return ApiResponse.invalidRequest("Error processing SQS event");
      }
    }
    return ApiResponse.noContent();
  }

  async getNotifications(request: Api.IRequest, ctx: IContext) {
    const userID = ctx.user.ID;
    ctx.logger.verbose("called getNotifications()", { userID: userID ?? "BLANK_USERID" });
    if (!userID) {
      throw ApiResponse.invalidRequest("User not found.");
    }

    const notifications = await Service.getNotificationsForUser(userID, ctx);
    const sortedNotifications = _.orderBy(notifications, ["sentDateTime"], ["desc"]);

    ctx.logger.verbose("retrieved notifications; now going to format the response");

    const unreadNotifications = sortedNotifications.filter((notification) => !notification.isRead);
    const alertsCount = unreadNotifications.filter((notification) =>
      Service.isAlertSubjectCode(notification.subjectCode),
    ).length;

    const actionsCount = unreadNotifications.filter((notification) =>
      Service.isActionSubjectCode(notification.subjectCode),
    ).length;

    const pagedCollection = ApiResponse?.pagedCollection(
      request.requestURI!,
      sortedNotifications,
      25,
      ctx,
    );

    const response = pagedCollection.body as INotificationsPaginatedResponse;
    response.actionsCount = actionsCount;
    response.alertsCount = alertsCount;

    return pagedCollection;
  }

  async sendMeAPushNotification(_request: Api.IRequest, ctx: IContext) {
    const notification: INotification = {
      pushNotificationTitle: "Test",
      pushNotificationBody: "This is a test push notification.",
      subjectCode: AlertsSubjectCode.Test,
      meta: {
        foo: "bar",
        userID: ctx.user.ID,
        orgID: ctx.user.orgID,
      },
    };
    await Service.sendPushNotification(ctx, {
      notification,
      userID: ctx.user.ID,
    });

    return ApiResponse?.noContent();
  }

  async updateReadStatus(request: Api.IRequest, ctx: IContext) {
    if (!request.pathParams?.notificationID) throw ApiResponse.parameterRequired("notificationID");
    if (!request.requestBody) throw ApiResponse.invalidRequest("Missing body.");
    if (!request.requestBody.isRead)
      throw ApiResponse.invalidRequest("Body must have the isRead property set to true.");

    const { notificationID } = request.pathParams;
    const { isRead } = request.requestBody;

    ctx.logger.verbose("Going to update read status for notification.", { notificationID });

    const [notification] = await Service.getNotificationsByID(notificationID, ctx);
    if (!notification) {
      throw ApiResponse.notFound("notification not found.");
    }

    if (!_.isEqual(notification.userID, ctx.user.ID)) {
      ctx.logger.warn("User does not have permission to update notification.");
      throw ApiResponse.forbidden();
    }

    if (notification.isRead) {
      ctx.logger.verbose("The notification is already marked as read. We will not update it.");
      return ApiResponse.noContent();
    }

    ctx.logger.verbose("Marking the notification as read.");
    await Service.markAsRead(notificationID, isRead, ctx);

    return ApiResponse.noContent();
  }

  async getEmailNotification(request: Api.IRequest, ctx: IContext) {
    const notifications = await Mongo.getOrgNotificationByOrgID(ctx);
    const withFullNameRecipients = _.get(request, "queryParams.withFullName", false);

    if (withFullNameRecipients) {
      const notificationsWithFullNameRecipients = await API.injectRecipientsWithFullName(
        ctx,
        notifications,
      );
      return ApiResponse.ok(notificationsWithFullNameRecipients);
    }
    return ApiResponse.ok(notifications);
  }

  static async injectRecipientsWithFullName(ctx: IContext, notifications: IEmailNotification[]) {
    const userIDs = notifications.flatMap((notification) => notification.recipients);
    const uniqueIDs: string[] = _.uniq(userIDs);
    const users: Pick<IUser, "ID" | "firstName" | "lastName">[] = await Users.getBatchUsers_private(
      ctx,
      {
        userIDs: uniqueIDs,
        orgID: ctx.user.orgID,
        properties: ["ID", "firstName", "lastName"],
        includeArchived: true,
      },
    );
    const usersMap = users.reduce<
      Record<string, Pick<IUser, "ID" | "firstName" | "lastName"> & { fullName: string }>
    >((acc, item) => {
      acc[item.ID] = {
        ...item,
        fullName: `${item.firstName} ${item.lastName}`,
      };
      return acc;
    }, {});
    return notifications.map((notification) => {
      const recipientsWithFullName = notification.recipients.map(
        (userID: string) => usersMap[userID],
      );
      return {
        ...notification,
        recipientsWithFullName,
      };
    });
  }

  async updateEmailNotifications(request: Api.IRequest, ctx: IContext) {
    const { orgID } = ctx.user;
    const body = request.requestBody;
    const currentState = await Mongo.getOrgNotificationByOrgID(ctx);
    if (_.isEqual(body, currentState)) {
      return ApiResponse.noContent();
    }
    ctx.logger.verbose("Previous settings", { currentState });
    const updates = API.getUpdateEmailNotifications(ctx, body);
    await (currentState?.length
      ? Mongo.updateOrgNotifications(ctx, updates)
      : Mongo.createOrgNotifications(ctx, { ID: orgID, data: updates }));

    return ApiResponse.noContent();
  }

  static getValidator(ctx: IContext, type: NotificationType): BaseValidator {
    const mapTypeNotificationToData = {
      [NotificationType.LOW_CARD_BALANCE]: LowCardBalanceValidator,
      [NotificationType.LOW_PROGRAM_FUNDS]: LowProgramsFundValidator,
      [NotificationType.CARD_DECLINES]: CardDeclinesValidator,
      [NotificationType.SUBMITTAL_REMINDERS]: RemindersValidator,
      [NotificationType.APPROVAL_REMINDERS]: RemindersValidator,
      [NotificationType.REIMBURSEMENTS]: ReimbursementsValidator,
    };
    const className = mapTypeNotificationToData[type];
    if (!className) {
      ctx.logger.warn(`Invalid notification type ${type}`);
      throw ApiResponse.invalidRequest("Invalid notification type");
    }
    const Validator = mapTypeNotificationToData[type];

    return new Validator(ctx.params?.OpenAPI);
  }

  static getUpdateEmailNotifications(
    ctx: IContext,
    body: IEmailNotification[],
  ): IEmailNotification[] {
    return body.filter(Boolean).map((item) => {
      const validator: BaseValidator = this.getValidator(ctx, item.type);
      const errors = validator.validateData(item);
      if (errors.length !== 0) {
        // Since we only return one partial error to the caller, let's make sure the full details go into the log.
        ctx.logger.warn("Invalid request body", { errors });
        throw ApiResponse.invalidRequest(`${errors[0]?.property} ${errors[0]?.message}`);
      }
      const updates = {};
      const schema = validator.getValidationSchema();
      Object.keys(schema.properties).forEach((prop) => {
        const value = _.get(item, prop, null);
        _.set(updates, prop, value);
      });
      return updates as IEmailNotification;
    });
  }

  async checkAndSendNotification(request: Api.IRequest, ctx: IContext) {
    ctx.logger.verbose(`Check notifications for ${ctx.user.orgID} org`);
    const types = new Set(_.get(request, ["requestBody", "types"], []));
    const orgNotifications = await Mongo.getOrgNotificationByOrgID(ctx);
    const activeNotification = orgNotifications.filter(
      ({ type, isEnabled }) => isEnabled && ((types.size && types.has(type)) || types.size === 0),
    );
    ctx.logger.verbose(
      `Found ${activeNotification.length} notification settings for ${ctx.user.orgID} org`,
      { types },
    );
    if (activeNotification.length === 0) {
      return ApiResponse.noContent();
    }

    if (await areNotificationsDisabled(ctx, { orgID: ctx.user.orgID })) {
      ctx.logger.verbose(`Notifications are disabled for ${ctx.user.orgID} org`);
      return ApiResponse.noContent();
    }

    const orgDetails = await Organizations.getOrganization(ctx.user.orgID, ctx);

    const userList: NotificationRecipient[] = await Users.getAllInOrgPrivate(ctx, {
      archived: false,
      properties: notificationRecipientKeys,
      timeout: 60000,
    });

    const additionData: IAdditionalDataList = {
      userList,
      orgDetails,
    };
    const errors: unknown[] = [];
    const messages: string[] = [];
    for (const notification of activeNotification) {
      const handler = MapNotificationHandlerToType[notification.type];
      if (!handler) {
        continue;
      }

      try {
        await handler.checkAndSendNotification(ctx, notification, additionData);
      } catch (e) {
        ctx.logger.error(`Can't handle ${notification.type} notification ${ctx.user.orgID}`, {
          error: e,
        });
        errors.push(e);
        messages.push(`Can't handle ${notification.type} notification`);
      }
    }
    if (messages.length) {
      const status = (errors[0] as { statusCode?: number })?.statusCode || 400;
      return ApiResponse.fromStatusCode(status, messages.join(". "));
    }
    return ApiResponse.noContent();
  }
}
