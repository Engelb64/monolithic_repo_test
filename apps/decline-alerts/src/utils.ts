import _ from "lodash";

import { getCycleFrequencyText, type ICard, type ICardProgramInstance } from "@core/cards-sdk";
import { Card, Organizations, type IOrganization } from "@core/center-sdk";
import {
  AWSUtils,
  getLambdaServiceRequest,
  RoleCode,
  S3UtilsV2,
  type IContext,
  type IUser,
} from "@core/common";

export type ITemplateSettings = {
  notifySupport: boolean;
  plainText: string;
  sendCopy: boolean;
  subject: string;
  sendToManager?: boolean;
};

export type IGeneralSettings = {
  ignoreCodes: string[];
  validCardStatus: string[];
};

export type IDeclineMessage = {
  amount: string;
  cardToken: string;
  declineCode: string;
  merchant: string;
  expirationDate?: string;
};

export const DeclineCodes = {
  transactionAmountLimit: "785",
  dailyAmountLimit: "786",
  cycleAmountLimit: "787",
  mccNotAvailable: "790",
} as const;

export type IMessageFields = {
  appLink: string;
  accountcode: string;
  amount: string;
  cardLastFour: string;
  cardholder: string;
  chemail: string;
  chfirstname: string;
  chlastname: string;
  code: string;
  cycleFrequency: string;
  merchant: string;
  orgname: string;
  spender: string;
  manager?: string;
};

type IUserCommunicationEmailPreferences = {
  allowDeclineAlerts?: boolean;
  alternateEmail?: string;
  optOut?: boolean;
};

type IUserCommunicationPreferences = {
  emails: IUserCommunicationEmailPreferences;
  isDeleted: boolean;
  orgID: string;
  pushNotifications: {
    optOut?: boolean;
  };
  userID: string;
};

type INotificationPreferences = {
  isEnabled: boolean;
  recipients: string[];
  type: string;
};

const INVALID_DATE_DECLINE_CODE = "784";
export class Utils {
  ctx: IContext;
  region: string;
  bucket: string;
  S3: S3UtilsV2;

  constructor(ctx: IContext) {
    const configBucket = ctx.config.buckets?.config;
    if (!configBucket) {
      throw new Error("Config bucket is not defined");
    }

    this.region = ctx.config.region;
    this.bucket = configBucket;
    this.ctx = ctx;
    this.S3 = new S3UtilsV2(ctx);
  }

  // contains card.orgID and card.cardholderID so we know org and user
  private async getCard(cardToken: string): Promise<ICard | undefined> {
    try {
      return await Card.getByReferenceID(this.ctx, cardToken, true);
    } catch (err) {
      // @ts-expect-error TS2322
      if (err.statusCode !== 404) {
        this.ctx.logger.error(`Error occurred while card ${cardToken}`, { error: err });
      }
      return undefined;
    }
  }

  private async getOrg(orgID: string): Promise<IOrganization> {
    return Organizations.getOrganization(orgID, this.ctx);
  }

  private async getCardholder(userID: string, orgID: string): Promise<IUser> {
    const request = getLambdaServiceRequest(
      "users",
      3,
      0,
      "GET",
      "/v3.0/{userID}/private",
      this.ctx,
    );

    request.pathParams = { userID };
    request.queryParams = { orgid: orgID };
    request.checkOrg = true; // required for orgID to be used

    try {
      return await request.send();
    } catch (error) {
      this.ctx.logger.error(`Error occurred while getting user data for by userID: ${userID}`, {
        error,
      });

      throw error;
    }
  }

  private async getOrgUsers(orgID: string): Promise<IUser[]> {
    const request = getLambdaServiceRequest("users", 3, 0, "GET", "/v3.0/private", this.ctx);

    request.queryParams = { orgid: orgID };
    request.checkOrg = true; // required for orgID to be used
    return await request.send();
  }

  private async getOrgFMs(orgID: string): Promise<IUser[]> {
    const users = await this.getOrgUsers(orgID);
    return users.filter((user) => user.roles.includes(RoleCode.FM));
  }

  private async getNotificationSettings(orgID: string): Promise<INotificationPreferences[]> {
    const request = getLambdaServiceRequest("notifications", 3, 0, "GET", "/v3.0/emails", this.ctx);

    request.queryParams = { orgid: orgID };
    request.checkOrg = true; // required for orgID to be used
    return await request.send();
  }

  private async getCardDeclinesRecipients(orgID: string): Promise<string[]> {
    const notifications = await this.getNotificationSettings(orgID);
    const settings = _.find(notifications, (item) => item.type === "CARD_DECLINES");

    return (settings && settings.isEnabled && settings.recipients) || [];
  }

  private async getOrgCommPrefs(orgID: string): Promise<IUserCommunicationPreferences[]> {
    const request = getLambdaServiceRequest(
      "communicationpreferences",
      3,
      0,
      "GET",
      "/v3.0",
      this.ctx,
    );

    request.queryParams = { orgid: orgID };
    request.checkOrg = true; // required for orgID to be used

    this.ctx.logger.info(
      `getCommPref request calling as ${this.ctx.user.ID} in org ${this.ctx.user.orgID}`,
      request,
    );
    let commPref: IUserCommunicationPreferences[] = [];

    try {
      const response = await request.send();
      commPref = response?.items;
    } catch (err) {
      // @ts-expect-error TS18046
      if (err.statusCode !== 404) {
        this.ctx.logger.error(`Error occurred while getting comm prefs for org ${orgID}`, err);
      }
    }

    return commPref;
  }

  private getCommPref(
    userId: string,
    orgCommPrefs: IUserCommunicationPreferences[],
  ): IUserCommunicationPreferences {
    const commPref: any = _.find(orgCommPrefs, (entry) => {
      return entry.userID == userId;
    });
    if (commPref) {
      commPref.emails = commPref.emails || {};
    }

    return commPref;
  }

  private async checkTemplateExists(tplName: string): Promise<boolean> {
    try {
      await AWSUtils.createS3(this.ctx).headObject({ Bucket: this.bucket, Key: tplName }).promise();

      return true;
    } catch (error) {
      this.ctx.logger.error("Failed to get metadata for template", { error });

      return false;
    }
  }

  private async getSettings<T>(tplName: string): Promise<T> {
    const path = `${tplName}.json`;
    return await this.S3.readJSONFile(this.bucket, path);
  }

  private async sendEmail({
    tplName,
    recipient,
    cc,
    fields,
  }: {
    cc: IUser[] | null;
    fields: unknown;
    tplName: string;
    recipient?: IUser;
  }): Promise<void> {
    this.ctx.logger.info(
      `Sending email to ${recipient?.emailAddress} and ${cc
        ?.map(({ emailAddress }) => emailAddress)
        .join(",")}`,
    );

    const request = getLambdaServiceRequest(
      "emails",
      3,
      0,
      "POST",
      "/v3.0/sendtemplate/private",
      this.ctx,
    );

    request.body = {
      user: recipient,
      template: tplName,
      cc: cc?.map((fm) => `${fm.firstName} ${fm.lastName} <${fm.emailAddress}>`),
      fields,
    };

    return await request.send();
  }

  static getBaseUrl(env) {
    const prefix = env === "prod" ? "my" : env;
    return `https://${prefix}.app-center.com`;
  }

  static isFMValid = (user) =>
    user.roles.includes(RoleCode.FM) && user.emailStatus === "deliverable";

  async prepareEmail(ctx: IContext, message: IDeclineMessage): Promise<void> {
    const { cardToken, amount, merchant, expirationDate } = message;
    let { declineCode } = message;

    const generalSettings: IGeneralSettings = await this.getSettings(
      "decline-alerts-templates/settings",
    );

    const { ignoreCodes, validCardStatus } = generalSettings;

    if (ignoreCodes.includes(declineCode.toString())) {
      this.ctx.logger.info(`Declined code ${declineCode} is ignore`);
      return;
    }

    const card = await this.getCard(cardToken);
    const cardLastFour = card?.last4;

    if (!card) {
      this.ctx.logger.warn(`Cannot find card ${cardToken} in env ${this.ctx.env}.`);
      return;
    }

    this.ctx.logger.info(`Have been found ${card.cardReferenceID} card in ${card.orgID} org.`);
    this.ctx.user.orgID = card.orgID;

    const cardExpirationYYMM = card.expirationYYMM;
    if (declineCode.toString() === INVALID_DATE_DECLINE_CODE && cardExpirationYYMM) {
      const [year, month] = [
        Number.parseInt(cardExpirationYYMM?.slice(0, 2), 10),
        Number.parseInt(cardExpirationYYMM?.slice(2), 10),
      ];

      if (`${year - 4}${month}` === expirationDate) {
        declineCode = `${declineCode}_oldExpiration`;
      }
    }

    if (!validCardStatus.includes(card.statusCode)) {
      this.ctx.logger.info(`${card.statusCode} status is ignore`);
      return;
    }

    const cardholder = await this.getCardholder(card.cardholderID, card.orgID);
    const org: IOrganization = await this.getOrg(card.orgID);

    const advancedCardDeclineNotificationsEnabled = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: card.orgID },
        user: { key: cardholder.ID, email: cardholder.emailAddress },
      },
      "release-advanced-card-decline-notifications",
    );

    const advancedDeclineCodes = Object.values(DeclineCodes);

    if (
      advancedCardDeclineNotificationsEnabled &&
      advancedDeclineCodes.includes(
        declineCode.toString() as (typeof DeclineCodes)[keyof typeof DeclineCodes],
      )
    ) {
      declineCode = `${declineCode}_advanced`;
    }

    let template = `decline-alerts-templates/${declineCode}.html`;

    if (!(await this.checkTemplateExists(template))) {
      template = "decline-alerts-templates/default.html";
    }

    const [tplSettings, orgCommPrefs] = await Promise.all([
      this.getSettings(template) as Promise<ITemplateSettings>,
      this.getOrgCommPrefs(card.orgID),
    ]);
    const orgFMs: IUser[] = [];
    const cc: IUser[] = [];
    const [recipients, users] = await Promise.all([
      this.getCardDeclinesRecipients(card.orgID),
      this.getOrgUsers(card.orgID),
    ]);
    this.ctx.logger.info(`Will be send to ${recipients.length} recipients`);
    for (const recipient of recipients) {
      const user = users.find((usr) => usr.ID === recipient);
      if (!user) continue;
      const userPrefs = this.getCommPref(user.ID, orgCommPrefs);
      const prefEmail = userPrefs?.emails?.alternateEmail || user.emailAddress;
      if (Utils.isFMValid(user)) {
        orgFMs.push({ ...user, emailAddress: prefEmail });
      }
      cc.push({ ...user, emailAddress: prefEmail });
    }
    if (!orgFMs.length) {
      for (const user of users) {
        const userPrefs = this.getCommPref(user.ID, orgCommPrefs);
        const prefEmail = userPrefs?.emails?.alternateEmail || user.emailAddress;
        if (Utils.isFMValid(user)) {
          orgFMs.push({ ...user, emailAddress: prefEmail });
        }
      }
    }

    const accountCodes = org.cardPrograms.map((program: ICardProgramInstance) => {
      if (program.programID == "Comdata Credit") {
        // @ts-expect-error TS18048
        return program.comdataID.accountCode;
      }
      return "OTHER";
    });

    const fields: IMessageFields = {
      appLink: `${Utils.getBaseUrl(ctx.env)}/login?orgid=${encodeURIComponent(card.orgID)}`,
      merchant,
      amount: Number.parseFloat(amount).toLocaleString(),
      spender: `${cardholder.firstName} ${cardholder.lastName} (${cardholder.emailAddress})`,
      cardholder: `${cardholder.firstName} ${cardholder.lastName}`,
      cardLastFour: cardLastFour || "",
      code: declineCode,
      cycleFrequency: getCycleFrequencyText(card),
      orgname: org.name,
      accountcode: accountCodes.join(", "),
      chfirstname: cardholder.firstName,
      chlastname: cardholder.lastName,
      chemail: cardholder.emailAddress,
    };

    if (orgFMs?.[0]) {
      fields.manager = `${orgFMs[0].firstName} ${orgFMs[0].lastName} (${orgFMs[0].emailAddress})`;
    }

    // some messages has to be delivered directly to org managers (like 793: Org is out of funds)
    if (tplSettings.sendToManager) {
      if (!orgFMs.length) {
        throw new Error(`No FM with deliverable email for ${org.name} organization`);
      }
      const [manager] = orgFMs;
      return this.sendEmail({
        tplName: template,
        recipient: manager,
        cc: cc.filter((recipient) => recipient.ID !== manager?.ID),
        fields,
      });
    }

    return this.sendEmail({
      tplName: template,
      recipient: cardholder,
      cc: cc.filter((recipient) => recipient.ID !== cardholder.ID),
      fields,
    });
  }
}
