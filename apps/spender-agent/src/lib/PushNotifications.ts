import _ from "lodash";

import { AWSUtils, type IContext, type IUser } from "@core/common";

import type { INotification } from "./jobs/ReceiptMatcher";

export default class PushNotifications {
  static async send(user: IUser, notification: INotification, ctx: IContext) {
    await PushNotifications.sendToAllDevices(user, notification, ctx);
  }

  private static async sendToAllDevices(user: IUser, notification: INotification, ctx: IContext) {
    if (!user.pushDeviceTokens) {
      const message = `Push notification will not be sent because ${user.loginID} does not have push notifications enabled.`;
      ctx.logger.warn(message);
      return;
    }

    const processedARNs: string[] = [];

    let deviceTokens = user.pushDeviceTokens?.ios ?? [];
    for (let i = 0; i < deviceTokens.length; i++) {
      const targetARN = user.pushDeviceTokens?.ios?.[i];

      if (targetARN && !_.includes(processedARNs, targetARN)) {
        processedARNs.push(targetARN);
        await PushNotifications.sendToIOS(targetARN, notification, ctx);
      }
    }

    deviceTokens = user.pushDeviceTokens?.android ?? [];
    for (let i = 0; i < deviceTokens.length; i++) {
      const targetARN = user.pushDeviceTokens?.android?.[i];

      if (targetARN && !_.includes(processedARNs, targetARN)) {
        processedARNs.push(targetARN);
        await PushNotifications.sendToAndroid(targetARN, notification, ctx);
      }
    }
  }

  private static async sendToAndroid(
    targetARN: string,
    notification: INotification,
    ctx: IContext,
  ) {
    const androidPushNotification = JSON.stringify({
      data: {
        body: notification.body,
        title: notification.title,
        meta: {
          expenseID: notification.expenseID,
          orgID: notification.orgID,
          userID: notification.userID,
        },
        subjectCode: notification.subjectCode,
      },
    });

    const params = {
      TargetArn: targetARN,
      Message: JSON.stringify({
        GCM: androidPushNotification,
      }),
      MessageStructure: "json",
    };
    const sns = AWSUtils.createSNS(ctx);

    try {
      await sns.publish(params).promise();
      ctx.logger.info(`Push notification sent successfully to ${params.TargetArn}.`);
    } catch (err) {
      //Log the error, but don't fail the call.
      ctx.logger.warn(`Failed to send push notification to ${params.TargetArn}.`, {
        error: err,
        snsParams: params,
      });
    }
  }

  private static async sendToIOS(targetARN: string, notification: INotification, ctx: IContext) {
    const iosPushNotification = JSON.stringify({
      aps: {
        alert: {
          title: notification.title,
          body: notification.body,
        },
        "thread-id": `${notification.subjectCode}_${notification.orgID}`,
        category: `${notification.subjectCode}_${notification.orgID}`,
      },
      subjectCode: notification.subjectCode,
      meta: {
        expenseID: notification.expenseID,
        orgID: notification.orgID,
        userID: notification.userID,
      },
    });

    const params = {
      TargetArn: targetARN,
      Message: JSON.stringify({
        APNS: iosPushNotification,
        APNS_SANDBOX: iosPushNotification,
      }),
      MessageStructure: "json",
    };

    const sns = AWSUtils.createSNS(ctx);

    try {
      await sns.publish(params).promise();
      ctx.logger.info(`Push notification sent successfully to ${params.TargetArn}.`);
    } catch (err) {
      //Log the error, but don't fail the call.
      ctx.logger.warn(`Failed to send push notification to ${params.TargetArn}.`, {
        error: err,
        snsParams: params,
      });
    }
  }
}
