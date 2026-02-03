import { CardStatus, type ICard } from "@core/cards-sdk";
import { Card, type NotificationRecipient } from "@core/center-sdk";
import { Utils, type IContext } from "@core/common";

import type { IAdditionalDataList, IEmailNotification } from "../types";
import { BaseNotificationHandler } from "./BaseNotificationHandler";

type NotificationData = {
  balance: number;
  firstName: string;
  lastName: string;
  limit: number;
  relativeBalance: number;
};

export class CardBalanceNotification extends BaseNotificationHandler {
  private getDataToSend(
    cards: ICard[],
    usersByID: Record<string, NotificationRecipient>,
    settings: IEmailNotification,
  ) {
    return cards.reduce<NotificationData[]>((acc, card) => {
      const user = usersByID[card.cardholderID];
      const balance = Number(card.balance);
      const relativeBalance = balance / card.limit;
      if (!user || !settings.meta?.threshold || relativeBalance > settings.meta.threshold) {
        return acc;
      }

      acc.push({
        firstName: user.firstName,
        lastName: user.lastName,
        limit: card.limit,
        balance,
        relativeBalance,
      });

      return acc;
    }, []);
  }

  private async sendLowBalanceNotification(
    ctx: IContext,
    data: {
      accountCode: string | undefined;
      data: NotificationData[];
      orgID: string;
      orgName: string;
      recipients: NotificationRecipient[];
      threshold: number;
    },
  ) {
    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/lowbalanceemail/private",
      ctx,
    );
    request.body = data;
    return request.send();
  }

  private async getActiveCards(ctx: IContext): Promise<ICard[]> {
    const result: ICard[] = [];
    const pageSize = 200;
    let offset: string | undefined = undefined;

    do {
      const response = await Card.getCards(ctx, {
        orgID: ctx.user.orgID,
        statuses: [CardStatus.Open],
        limit: pageSize,
        offset,
      });

      result.push(...response.items);

      offset = response.pagination.offset || undefined;
    } while (offset);

    return result;
  }

  async checkAndSendNotification(
    ctx: IContext,
    settings: IEmailNotification,
    additionData: IAdditionalDataList,
  ) {
    try {
      if (settings.recipients.length === 0 || !settings?.meta?.threshold) return;

      const { orgID } = ctx.user;

      const threshold = settings.meta?.threshold;
      const { userList, orgDetails } = additionData;
      const { name: orgName } = orgDetails;
      const userMapByID = userList.reduce<Record<string, NotificationRecipient>>((acc, user) => {
        acc[user.ID] = user;
        return acc;
      }, {});

      const recipients = this.getRecipientsList(settings, userMapByID);
      if (recipients.length === 0) {
        ctx.logger.warn("Cannot find active users to send the notification");
        return;
      }

      const cards = await this.getActiveCards(ctx);
      if (cards.length === 0) {
        ctx.logger.verbose(`Have not found any cards for org ${orgID}`);
        return;
      }

      const data = this.getDataToSend(cards, userMapByID, settings);
      if (data.length === 0) {
        ctx.logger.verbose("Haven't found cards with low balance");
        return;
      }

      const [accountCode] = cards.at(0)?.cardProgramInstanceID?.split("|") ?? [];

      await this.sendLowBalanceNotification(ctx, {
        recipients,
        data,
        threshold,
        accountCode,
        orgName,
        orgID,
      });
    } catch (error) {
      ctx.logger.error("Error in CardBalanceNotification", { error });
      throw error;
    }
  }
}
