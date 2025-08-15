import _ from "lodash";
import moment from "moment";

import type { IAccountBalance } from "@core/cards-sdk";
import { Card, type IOrganization } from "@core/center-sdk";
import { Utils, type IContext } from "@core/common";

import { Mongo } from "../mongo";
import { Slack } from "../slack";
import type { IAdditionalDataList, IEmailNotification, SlackMessage } from "../types";
import { BaseNotificationHandler } from "./BaseNotificationHandler";

type DataToSend = {
  accountCode: string;
  balance: number;
  currencyCode: string;
  orgID: string;
  orgName: string;
  isPrefunded?: boolean;
};

type SendMsgToSupportInput = {
  accountCode: string;
  accountName: string;
  isPrefunded?: boolean;
};

type UpdateIsPrefundedInOrgInput = {
  instanceID: string;
  orgID: string;
  overwrittenAccFunding: boolean;
  isPrefunded?: boolean | null;
};

export class CardProgramBalanceNotification extends BaseNotificationHandler {
  private getDataToSend(cardProgramBalance: IAccountBalance, orgInfo: IOrganization): DataToSend {
    const { accountBalance, creditLimit, accountCode } = cardProgramBalance;
    const { name: orgName, ID: orgID, currencyCode } = orgInfo;
    const actualBalance = creditLimit - accountBalance;
    return {
      isPrefunded: creditLimit === 0,
      balance: actualBalance,
      accountCode,
      orgName,
      orgID,
      currencyCode,
    };
  }

  private hasBalanceReachedThreshold(settings: IEmailNotification, balance: number): boolean {
    // @ts-expect-error this needs to be looked at
    return balance <= settings?.meta?.threshold;
  }

  private async sendNotification(ctx: IContext, data: unknown) {
    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/lowaccountbalance/private",
      ctx,
    );
    request.body = data;
    return request.send();
  }

  private async sendMsgToSupport(
    ctx: IContext,
    { accountName, accountCode, isPrefunded }: SendMsgToSupportInput,
  ) {
    const data = {
      template: "email-templates/CreditLimitFundingChanged.html",
      fields: {
        accountCode,
        accountName,
        organization: accountName,
        oldBalance: isPrefunded ? "not zero" : "zero",
        newBalance: isPrefunded ? "to zero" : "from zero",
        prevAccType: isPrefunded ? "Prefunded" : "Credit",
        currAccType: isPrefunded ? "Credit" : "Prefunded",
        valueInSubject: isPrefunded ? "to Zero" : "from Zero",
      },
    };
    // is as a Credit account vs a Prefunded account
    const request = Utils.getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/customersupport/sendtemplate/private",
      ctx,
    );
    request.body = data;
    return request.send();
  }

  private async updateIsPrefundedInOrg(
    ctx: IContext,
    { orgID, instanceID, overwrittenAccFunding, isPrefunded = null }: UpdateIsPrefundedInOrgInput,
  ) {
    const request = Utils.getLambdaServiceRequest(
      "organizations",
      3,
      0,
      "PATCH",
      "/v3.0/{organizationID}/cardprograms/{instanceID}",
      ctx,
    );
    request.pathParams = { organizationID: orgID, instanceID };
    request.body = { isPrefunded, overwrittenAccFunding };
    return request.send();
  }

  private notifyError(
    ctx: IContext,
    orgDetails: IOrganization,
    title = "Low Account Funds Error Handling",
  ): Promise<void> {
    const textMessage = `:scream: ${title} Alert`;
    const message: SlackMessage = {
      username: "AWS Error Reporter",
      icon_emoji: ":scream:",
      attachments: [
        {
          color: "#87000a",
          fallback: textMessage,
          text: String(textMessage),
          fields: [
            { title: "RequestID", value: ctx?.requestID ?? "", short: false },
            { title: "Env", value: process.env?.TSID_ENVIRONMENT ?? "dev", short: true },
            { title: "Time", value: moment().format("YYYY-DD-MMTHH-mm-ss"), short: true },
            { title: "orgID", value: orgDetails.ID, short: false },
            { title: "orgName", value: orgDetails.name, short: true },
            {
              title: "accountCode",
              value: orgDetails?.cardPrograms
                .map((item) => item?.comdataID?.accountCode)
                .filter((item) => !_.isEmpty(item))
                .join(),
              short: true,
            },
          ],
        },
      ],
    };
    return Slack.notifyError(ctx, message);
  }

  async checkAndSendNotification(
    ctx: IContext,
    settings: IEmailNotification,
    additionData: IAdditionalDataList,
  ) {
    try {
      const { orgID } = ctx.user;
      if (settings.recipients.length === 0 || !settings?.meta?.threshold) return;
      const { userList, orgDetails } = additionData;
      if (userList?.length === 0) {
        ctx.logger.warn(`Have not found any users for org ${orgID}`);
        return;
      }
      if (!orgDetails?.currencyCode) {
        ctx.logger.warn(`Something with inforamtion about org ${orgID}`);
        return;
      }

      const objectWithComdataID = orgDetails?.cardPrograms.find((item) => Boolean(item.comdataID));
      if (!objectWithComdataID) {
        ctx.logger.warn(`Can't find a card program in ${orgID}`);
        return;
      }
      if (objectWithComdataID.overwrittenAccFunding && objectWithComdataID.isPrefunded === null) {
        ctx.logger.warn(`Need to update isPrefunded in org ${orgID}`);
        await Mongo.updateNotification(ctx, {
          orgID,
          type: settings.type,
          updates: { isEnabled: false },
        });

        return;
      }
      const cardProgramBalance: IAccountBalance = await Utils.retry(
        async () => {
          return await Card.getAccountInfo(ctx);
        },
        () => true,
        1,
      ).catch(async (err) => {
        ctx.logger.error("get cardProgramBalance err", { error: err });
        await this.notifyError(ctx, orgDetails);
        throw err;
      });

      if (_.isEmpty(cardProgramBalance)) {
        const errMessage = `Have not found any card programs for org ${orgID}`;
        ctx.logger.error(errMessage);
        await this.notifyError(ctx, orgDetails, errMessage);
        return;
      }
      const userMapByID = _.keyBy(userList, "ID");
      const data = this.getDataToSend(cardProgramBalance, orgDetails);
      if (
        !_.has(objectWithComdataID, "overwrittenAccFunding") ||
        (!objectWithComdataID.overwrittenAccFunding && _.isNil(objectWithComdataID?.isPrefunded))
      ) {
        ctx.logger.verbose(
          `Need to update isPrefunded in org ${orgID} and set ${data.isPrefunded}`,
        );
        await this.updateIsPrefundedInOrg(ctx, {
          orgID,
          instanceID: objectWithComdataID.ID,
          overwrittenAccFunding: false,
          isPrefunded: data.isPrefunded,
        });
      } else if (objectWithComdataID?.isPrefunded !== data?.isPrefunded) {
        ctx.logger.warn(`Need to review ${data.accountCode} account program`);
        const promises: Promise<unknown>[] = [
          this.sendMsgToSupport(ctx, {
            accountName: orgDetails.name,
            accountCode: data.accountCode,
            isPrefunded: data?.isPrefunded,
          }),
        ];
        if (!objectWithComdataID.overwrittenAccFunding) {
          if (objectWithComdataID?.isPrefunded !== null) {
            promises.push(
              this.updateIsPrefundedInOrg(ctx, {
                orgID,
                instanceID: objectWithComdataID.ID,
                overwrittenAccFunding: true,
              }),
            );
          }
          promises.push(
            Mongo.updateNotification(ctx, {
              orgID,
              type: settings.type,
              updates: { isEnabled: false },
            }),
          );
        }
        await Promise.all(promises);
        if (!objectWithComdataID.overwrittenAccFunding) return;
        data.isPrefunded = objectWithComdataID?.isPrefunded;
      }
      if (!this.hasBalanceReachedThreshold(settings, data.balance)) {
        ctx.logger.verbose(`${data.accountCode} hasn't reached a threshold`);
        return;
      }
      const recipients = this.getRecipientsList(settings, userMapByID);
      if (recipients.length === 0) {
        ctx.logger.warn("Cannot find active users to send the notification");
        return;
      }
      ctx.logger.verbose("Low Account Balance notification settings:", { settings });
      await this.sendNotification(ctx, { recipients, data });
    } catch (e) {
      ctx.logger.error("promise failed", { error: e });
      throw e;
    }
  }
}
