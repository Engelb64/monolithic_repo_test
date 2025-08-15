import { BaseNotificationHandler } from "./BaseNotificationHandler";

export class ReimbursementNotification extends BaseNotificationHandler {
  checkAndSendNotification() {
    // currently we don't want to send any notifications for this yet
    // this will be completed in future ticket
    return;
  }
}
