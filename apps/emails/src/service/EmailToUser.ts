import * as fs from "fs";
import * as os from "os";
import { pipeline } from "stream";
import { promisify } from "util";
import type { S3 } from "aws-sdk";
import _ from "lodash";

import {
  notificationRecipientKeys,
  Organizations,
  Users,
  type NotificationRecipient,
} from "@core/center-sdk";
import {
  ApiResponse,
  CIDError,
  EmailStatus,
  RoleCode,
  Time,
  Utils,
  type IContext,
  type IUser,
} from "@core/common";

import type { IAttachment, ICardBalanceEmail } from "../types";
import { type IReimbursementParams } from "../types/api/ReimbursementEmail";
import {
  areNotificationsDisabled,
  currencyFormat,
  getBaseUrl,
  getCsSignedAttachmentUrl,
  getRecipientsList,
  getSMTPConfig,
  getUserCommPref,
  initializeEmailTransporter,
  isAllowedToReceiveEmail,
  isTestEmail,
  queryConstructor,
  sendWithRetry,
  type ISMTPConfig,
} from "./helpers";
import { createReimbursementTemplate } from "./reimbursements";

type ICustomerSupportMail = {
  ctx: IContext;
  subject: string;
  userEmail: string;
  attachments?: string[];
  body?: string;
  feature?: string;
  htmlBody?: string;
  permanentlyRemoveAttachments?: boolean;
  recipientEmail?: string;
};

type IMailConfig = {
  SMTPConfig: ISMTPConfig;
  template: string; // template
  transporter: any; // nodemailer
  settings?: any; // template settings
};

const supportEmailAddress = "support@app.getcenter.com";
const forwardEmailAddress = "support@getcenter.com";
const supportPhone = "888-355-0887";

export const getTemplate = async (ctx: IContext, templateName: string) => {
  ctx.logger.verbose(`Getting Emails ${templateName} template for environment ${ctx.env}`, {
    config: ctx.config,
  });

  const result = await ctx.params!.s3UtilsV2!.readFile(ctx.config.buckets!.config!, templateName);
  return result?.Body;
};

const getTemplateSettings = (ctx: IContext, templateName: string) => {
  ctx.logger.verbose(`Getting Emails ${templateName} template settings for environment ${ctx.env}`);
  return ctx.params!.s3UtilsV2!.readJSONFile(ctx.config.buckets!.config!, templateName);
};

const prepareConfiguration = async (
  ctx: IContext,
  tplName?: string,
  fetchSettings?: boolean,
): Promise<IMailConfig> => {
  const promises = [getSMTPConfig(ctx), initializeEmailTransporter(ctx)];

  if (tplName) {
    promises.push(getTemplate(ctx, tplName));
  }

  if (fetchSettings) {
    promises.push(getTemplateSettings(ctx, `${tplName}.json`));
  }

  const [SMTPConfig, transporter, template, settings] = await Promise.all(promises);
  return { SMTPConfig, template, transporter, settings };
};

export const replaceFields = (text: string, fields: any) => {
  let result = text;
  for (const key in fields) {
    const value = fields[key];

    if (Array.isArray(value)) {
      const eachRegex = new RegExp(`{{#each ${key}}}([\\s\\S]*?){{\\/each}}`, "gi");
      result = result.replace(eachRegex, (substr, innerTemplate) => {
        return value.map((item) => replaceFields(innerTemplate, item)).join("");
      });
    } else {
      const rx = new RegExp(`{{${key}}}`, "gi");
      result = result.replace(rx, value);
    }
  }
  return result;
};

const prepareTemplate = (text: string, user: any, fields: any): string => {
  let result = text;
  if (user) {
    result = result.replace(/{{fname}}/gi, user.firstName);
    result = result.replace(/{{lname}}/gi, user.lastName);
    result = result.replace(/{{loginid}}/gi, user.loginID);
  }

  if (fields.appLink) {
    result = result.replace(/{{appLink}}/gi, fields.appLink);
  }

  result = replaceFields(result, fields);

  return result;
};

const getEmailAddress = async (ctx, user): Promise<string | undefined> => {
  if (user.loginDecommissioned) {
    ctx.logger.verbose("User is decommissioned; treat as having no email address.", {
      userID: user.ID,
      email: user.emailAddress,
    });
    return undefined;
  }
  if (await areNotificationsDisabled(ctx, { user })) {
    ctx.logger.verbose("User org has notifications disabled; treat as having no email address.", {
      userID: user.ID,
      email: user.emailAddress,
    });
    return undefined;
  }

  const commPref = await getUserCommPref(ctx, user);
  if (commPref) {
    const {
      emails: { optOut, alternateEmail },
    } = commPref;
    return optOut ? undefined : alternateEmail || user.emailAddress;
  } else {
    return user.emailAddress;
  }
};

export async function sendLockedCardEmail({
  name,
  last4,
  emailAddress,
  ctx,
}: {
  ctx: IContext;
  emailAddress: string;
  last4: string;
  name: string;
}) {
  const tplName = "email-templates/LockedCard.html";

  const { transporter, SMTPConfig, template } = await prepareConfiguration(ctx, tplName);
  const fromEmailAddress = supportEmailAddress;
  const cs = _.get(SMTPConfig, "forwardEmailAddress", forwardEmailAddress);

  let html = template.toString();

  html = html.replace(/{{name}}/gi, name);
  html = html.replace(/{{last4}}/gi, last4);

  const message = {
    headers: {
      "x-cid-recipient-user": emailAddress,
      "reply-to": cs,
    },
    to: `<${emailAddress}>`,
    from: `${SMTPConfig.serviceName} <${fromEmailAddress}>`,
    subject: "Your card has been admin locked",
    text: "Your card has been admin locked",
    html,
  };

  ctx.logger.info(`Sending locked card email message to ${emailAddress}...`);

  return sendWithRetry(ctx, transporter, emailAddress, message, 3, true);
}

export async function sendFailedTmcSyncEmail({
  orgID,
  orgName,
  ctx,
}: {
  ctx: IContext;
  orgID: string;
  orgName: string;
}) {
  const spotnanaDefaultApproverAvailableEmail = await ctx.params?.featureFlags?.getFlagValue(
    {
      organization: { key: orgID },
      user: { key: ctx.user.ID },
    },
    "release-spotnana-bulk-default-approver-email",
  );
  const tplName = "email-templates/FailedSpotnanaApproverSync.html";

  const { transporter, SMTPConfig, template } = await prepareConfiguration(ctx, tplName);
  const fromEmailAddress = supportEmailAddress;
  const cs = _.get(SMTPConfig, "forwardEmailAddress", forwardEmailAddress);
  const emailAddress = spotnanaDefaultApproverAvailableEmail || forwardEmailAddress;

  let html = template.toString();
  html = html.replace(/{{orgName}}/gi, orgName);
  html = html.replace(/{{orgID}}/gi, orgID);
  html = html.replace(/{{dateTime}}/gi, Time.now());

  const message = {
    headers: {
      "x-cid-recipient-user": emailAddress,
      "reply-to": cs,
    },
    to: `<${emailAddress}>`,
    from: `${SMTPConfig.serviceName} <${fromEmailAddress}>`,
    subject: "Failed Default Approver Sync to Spotnana",
    text: "Failed Default Approver Sync to Spotnana",
    html,
  };

  ctx.logger.info(`Sending failed tmc approver sync email message to ${emailAddress}...`);

  return sendWithRetry(ctx, transporter, emailAddress as string, message, 3, true);
}

export async function sendMagicLinkEmail({
  user,
  code,
  loginLink,
  ctx,
}: {
  code: string;
  ctx: IContext;
  user: any;
  loginLink?: string;
}) {
  const tplName = "email-templates/MagicLinkEmail.html";

  const { transporter, SMTPConfig, template } = await prepareConfiguration(ctx, tplName);
  const fromEmailAddress = "no-reply@getcenter.com";
  const emailAddress = user.email;

  if (emailAddress) {
    let html = template.toString();
    html = html.replace(/{{name}}/gi, user.name);
    html = html.replace(/{{code}}/gi, code);
    html = html.replace(/{{loginLink}}/gi, loginLink || "https://my.app-center.com/login");

    const message = {
      headers: {
        "x-cid-recipient-user": emailAddress,
      },
      to: `<${emailAddress}>`,
      from: `${SMTPConfig.serviceName} <${fromEmailAddress}>`,
      subject: "Confirm your CenterCard Account",
      text: "Confirm your CenterCard Account",
      html,
    };

    ctx.logger.info(`Sending magic email message to ${emailAddress}...`);

    return sendWithRetry(ctx, transporter, emailAddress, message, 3, true);
  }
  ctx.logger.info("No email address provided. Sending terminated.");
  return false;
}

export async function sendWelcomeEmail(
  user: { ID: string; firstName: string; lastName: string; orgID: string; emailAddress?: string },
  ctx: IContext,
) {
  const isUserSanctionLockEnabled = await ctx.params?.featureFlags?.getFlagValue(
    {
      organization: { key: user.orgID },
    },
    "release-user-sanction-lock",
  );
  const emailTemplate = isUserSanctionLockEnabled
    ? "email-templates/WelcomeEmail-PostClose2025.html"
    : "email-templates/WelcomeEmail.html";
  const { transporter, SMTPConfig, template } = await prepareConfiguration(ctx, emailTemplate);
  const fromEmailAddress = _.get(SMTPConfig, "fromEmailAddress", supportEmailAddress);
  const cs = _.get(SMTPConfig, "forwardEmailAddress", forwardEmailAddress);
  const emailAddress = await getEmailAddress(ctx, user);

  if (emailAddress) {
    const subject = "Welcome to Center";
    const message = {
      headers: {
        "x-cid-recipient-user": user.ID,
        "reply-to": cs,
      },
      to: `${user.firstName} ${user.lastName} <${emailAddress}>`,
      from: `${SMTPConfig.serviceName} <${fromEmailAddress}>`,
      subject,
      text: subject + " - Get Started",
      html: template.toString(),
    };

    ctx.logger.verbose(`Sending welcome email message to ${emailAddress}...`);
    ctx.logger.verbose("Welcome email:", { message });

    return sendWithRetry(ctx, transporter, emailAddress, message, 3, true);
  } else {
    ctx.logger.verbose("No email address provided. Sending terminated.");
  }
}

export async function sendReplacementCardEmail(user: any, link: string, ctx: IContext) {
  const { transporter, SMTPConfig, template } = await prepareConfiguration(
    ctx,
    "email-templates/ReplacementEmailVirtualCard.html",
  );

  const organization = await Organizations.getOrganization(user.orgID, ctx);

  const queryString = queryConstructor({ orgid: user.orgID });

  const fromEmailAddress = _.get(SMTPConfig, "fromEmailAddress", supportEmailAddress);
  const cs = _.get(SMTPConfig, "forwardEmailAddress", forwardEmailAddress);
  let html = template.toString();
  html = html.replace(/{{name}}/gi, user.firstName);
  html = html.replace(/{{loginid}}/gi, user.loginID);
  html = html.replace(/{{fromEmailAddress}}/gi, fromEmailAddress);
  html = html.replace(/{{organization}}/gi, organization.name);
  html = html.replace(/{{ raw link }}/gi, `${link}${queryString}`);

  const message = {
    headers: {
      "x-cid-recipient-user": user.ID,
      "reply-to": cs,
    },
    to: `${user.firstName} ${user.lastName} <${user.emailAddress}>`,
    from: `${SMTPConfig.serviceName} <${fromEmailAddress}>`,
    subject: "Replacement Virtual Card",
    text: "We are noting you that your virtual card has been replaced.",
    html,
  };

  ctx.logger.verbose(
    `Sending info email that virtual card has been replaced ${user.emailAddress}...`,
  );

  return sendWithRetry(ctx, transporter, user.emailAddress, message, 3, true);
}

export async function sendIssueNewVirtualCardEmail(user: any, link: string, ctx: IContext) {
  const { transporter, SMTPConfig, template } = await prepareConfiguration(
    ctx,
    "email-templates/IssueVirtualCardEmail.html",
  );

  const organization = await Organizations.getOrganization(user.orgID, ctx);

  const queryString = queryConstructor({ orgid: user.orgID });

  const fromEmailAddress = _.get(SMTPConfig, "fromEmailAddress", supportEmailAddress);
  const cs = _.get(SMTPConfig, "forwardEmailAddress", forwardEmailAddress);
  let html = template.toString();
  html = html.replace(/{{name}}/gi, user.firstName);
  html = html.replace(/{{loginid}}/gi, user.loginID);
  html = html.replace(/{{fromEmailAddress}}/gi, fromEmailAddress);
  html = html.replace(/{{organization}}/gi, organization.name);
  html = html.replace(/{{ raw link }}/gi, `${link}${queryString}`);

  const message = {
    headers: {
      "x-cid-recipient-user": user.ID,
      "reply-to": cs,
    },
    to: `${user.firstName} ${user.lastName} <${user.emailAddress}>`,
    from: `${SMTPConfig.serviceName} <${fromEmailAddress}>`,
    subject: "Your virtual card is here",
    text: "We are noting you that your virtual card has been issued.",
    html,
  };

  ctx.logger.verbose(
    `Sending info email that virtual card has been issued ${user.emailAddress}...`,
  );

  return sendWithRetry(ctx, transporter, user.emailAddress, message, 3, true);
}

export async function sendPasswordResetEmail(user: any, link: string, ctx: IContext) {
  const { transporter, SMTPConfig, template } = await prepareConfiguration(
    ctx,
    "email-templates/PasswordLinkEmail.html",
  );

  const organization = await Organizations.getOrganization(user.orgID, ctx);

  const fromEmailAddress = _.get(SMTPConfig, "fromEmailAddress", supportEmailAddress);
  const cs = _.get(SMTPConfig, "forwardEmailAddress", forwardEmailAddress);
  let html = template.toString();
  html = html.replace(/{{organization}}/gi, organization.name);
  html = html.replace(/{{ raw link }}/gi, link);

  const message = {
    headers: {
      "x-cid-recipient-user": user.ID,
      "reply-to": cs,
    },
    to: `${user.firstName} ${user.lastName} <${user.emailAddress}>`,
    from: `${SMTPConfig.serviceName} <${fromEmailAddress}>`,
    subject: "Password Reset Link",
    text: "Here is the link you requested to access your new CenterCard account. Click it to sign in to the CenterCard mobile app, where you'll be prompted to create a new password.",
    html,
  };

  ctx.logger.verbose(`Sending password reset email message to ${user.emailAddress}...`);
  ctx.logger.verbose("Password reset email:", { message });

  return sendWithRetry(ctx, transporter, user.emailAddress, message, 3, true);
}

export async function sendPasswordChangeEmail(user: any, ctx: IContext) {
  const { transporter, SMTPConfig, template } = await prepareConfiguration(
    ctx,
    "email-templates/PasswordChangedEmail.html",
  );

  const fromEmailAddress = _.get(SMTPConfig, "fromEmailAddress", supportEmailAddress);
  const cs = _.get(SMTPConfig, "forwardEmailAddress", forwardEmailAddress);
  const emailAddress = await getEmailAddress(ctx, user);

  const organization = await Organizations.getOrganization(user.orgID, ctx);

  if (emailAddress) {
    let html = template.toString();
    html = html.replace(/{{name}}/gi, user.firstName);
    html = html.replace(/{{loginid}}/gi, user.loginID);
    html = html.replace(/{{fromEmailAddress}}/gi, fromEmailAddress);
    html = html.replace(/{{organization}}/gi, organization.name);

    const message = {
      headers: {
        "x-cid-recipient-user": user.ID,
        "reply-to": cs,
      },
      to: `${user.firstName} ${user.lastName} <${emailAddress}>`,
      from: `${SMTPConfig.serviceName} <${fromEmailAddress}>`,
      subject: "CenterCard Account Notification",
      text: "Your CenterCard account password was recently changed.",
      html,
    };

    ctx.logger.verbose(`Sending password change email message to ${emailAddress}...`);
    ctx.logger.verbose("Password change email:", { message });

    return sendWithRetry(ctx, transporter, emailAddress, message, 3, true);
  } else {
    ctx.logger.verbose("No email address provided. Sending terminated.");
  }
}

export async function sendReceiptEmail(user: any, emailSubject: string, ctx: IContext) {
  const { transporter, SMTPConfig, template } = await prepareConfiguration(
    ctx,
    "email-templates/ReceiptForwardingEmail.html",
  );

  const fromEmailAddress = _.get(SMTPConfig, "fromEmailAddress", supportEmailAddress);
  const cs = _.get(SMTPConfig, "forwardEmailAddress", forwardEmailAddress);
  const emailAddress = await getEmailAddress(ctx, user);
  const organization = await Organizations.getOrganization(user.orgID, ctx);

  if (emailAddress) {
    let html = template.toString();
    html = html.replace(/{{name}}/gi, user.firstName);
    html = html.replace(/{{email}}/gi, emailSubject);
    html = html.replace(/{{fromEmailAddress}}/gi, fromEmailAddress);
    html = html.replace(/{{organization}}/gi, organization.name);

    const message = {
      headers: {
        "x-cid-recipient-user": user.userID,
        "reply-to": cs,
      },
      to: `${user.firstName} ${user.lastName} <${emailAddress}>`,
      from: `${SMTPConfig.serviceName} <${fromEmailAddress}>`,
      subject: "Receipt Forwarding Notification",
      text: "We were unable to forward the emailed receipts to the recipient.",
      html,
    };

    ctx.logger.verbose(`Sending Receipt Forwarding email message to ${emailAddress}...`);
    ctx.logger.verbose("Receipt Forwarding email:", { message });

    return sendWithRetry(ctx, transporter, emailAddress, message, 3, true);
  }
  ctx.logger.verbose("No email address provided. Sending terminated.");
  return false;
}

export async function sendTemplate({
  user,
  fields,
  tplName,
  carbonCopy,
  attachments = [],
  ctx,
}: {
  attachments: IAttachment[] | string[];
  carbonCopy: string[];
  ctx: IContext;
  fields: any;
  tplName: string;
  user: null | NotificationRecipient;
}) {
  const { transporter, SMTPConfig, template, settings } = await prepareConfiguration(
    ctx,
    tplName,
    true,
  );

  if (!template || !settings) {
    throw ApiResponse.notFound(`Cannot find template or settings for template ${tplName}`);
  }

  const fromEmailAddress = _.get(SMTPConfig, "fromEmailAddress", supportEmailAddress);
  const cs = SMTPConfig?.forwardEmailAddress ?? forwardEmailAddress;
  const csPhone = SMTPConfig?.supportPhone?.replace(/\./g, "-") ?? supportPhone;

  let emailAddress: string | undefined = _.get(
    SMTPConfig,
    "supportEmailAddress",
    supportEmailAddress,
  );
  if (user) {
    emailAddress = await getEmailAddress(ctx, user);
  }

  if (emailAddress) {
    const subject = settings.subject
      ? prepareTemplate(settings.subject, user, fields)
      : "No Subject";
    //Add fromEmailAddress variable
    _.set(fields, "fromEmailAddress", fromEmailAddress);
    _.set(fields, "supportEmail", cs);
    _.set(fields, "supportPhone", csPhone);
    const html = prepareTemplate(template.toString(), user, fields);
    const plainText =
      typeof settings.plainText === "string"
        ? prepareTemplate(settings.plainText, user, fields)
        : subject;
    const to = user ? `${user.firstName} ${user.lastName} ` : "";
    const headers = user
      ? {
          headers: {
            "x-cid-recipient-user": user.ID,
            "reply-to": cs,
          },
        }
      : null;

    const message = {
      ...headers,
      to: `${to}<${emailAddress}>`,
      from: `${SMTPConfig.serviceName} <${fromEmailAddress}>`,
      subject,
      text: plainText,
      html,
      cc: undefined,
      bcc: cs,
      attachments,
    };

    if (attachments?.length) {
      message.attachments = await Promise.all(
        attachments.map(async (item) => {
          ctx.logger.info(`Getting signed attachment URL for ${item}`);
          return typeof item === "string"
            ? {
                path: await getCsSignedAttachmentUrl(ctx, "getObject", item),
              }
            : item;
        }),
      );
    }

    const returnMessageId = (responseObj, itemsLength) => {
      if (responseObj?.messageId) {
        ctx.logger.verbose(
          `Template sent for ${itemsLength} users, mesageID: ${responseObj.messageId}`,
        );
        return responseObj.messageId;
      } else {
        ctx.logger.error("No messageId for sendTemplate response");
        return "";
      }
    };

    const ccList = settings.sendCopy && carbonCopy?.length ? carbonCopy : [];

    let resultMessageID = "";
    if (ccList.length) {
      await Utils.forEachBatch(
        ccList,
        async (items) => {
          if (items.length) {
            message.cc = items.join(", ");
          }
          ctx.logger.verbose(`Sending email message ${tplName} to ${emailAddress}...`, {
            message: _.pick(message, ["headers", "to", "from", "subject", "cc"]),
          });

          const result = await sendWithRetry(ctx, transporter, emailAddress!, message, 3, true);
          resultMessageID = returnMessageId(result, items.length + 2);
        },
        48,
      );
    } else {
      const result = await sendWithRetry(ctx, transporter, emailAddress, message, 3, true);
      resultMessageID = returnMessageId(result, 1);
    }

    return resultMessageID;
  } else {
    ctx.logger.verbose("No email address provided. Sending terminated.");
  }
}

// eslint-disable-next-line max-params
export async function sendMail(
  emails: string[],
  fields: any,
  tplName: string,
  carbonCopy: string[],
  ctx: IContext,
  attachments: IAttachment[] = [],
): Promise<void> {
  const { transporter, SMTPConfig, template, settings } = await prepareConfiguration(
    ctx,
    tplName,
    true,
  );

  if (!template) {
    throw ApiResponse.notFound(`Cannot find template or settings for template ${tplName}`);
  }

  const fromEmailAddress = _.get(SMTPConfig, "fromEmailAddress", supportEmailAddress);
  const cs = _.get(SMTPConfig, "forwardEmailAddress", forwardEmailAddress);

  const subject = settings?.subject ? prepareTemplate(settings.subject, {}, fields) : "No Subject";
  //Add fromEmailAddress variable
  _.set(fields, "fromEmailAddress", fromEmailAddress);
  const html = prepareTemplate(template.toString(), {}, fields);
  const plainText =
    settings && typeof settings.plainText === "string"
      ? prepareTemplate(settings.plainText, {}, fields)
      : subject;

  for (const address of emails) {
    const message = {
      headers: {
        "reply-to": cs,
      },
      to: `${address} <${address}>`,
      from: `${SMTPConfig.serviceName} <${fromEmailAddress}>`,
      subject,
      text: plainText,
      html,
      cc: undefined,
      attachments: [],
    };

    const ccList = carbonCopy?.length ? carbonCopy : [];
    if (attachments?.length) {
      ctx.logger.info("Adding attachments to email message", { attachments });
      if (!ctx?.config?.buckets?.emails) {
        throw new CIDError("ctx.config.buckets.emails is empty");
      }
      // @ts-expect-error TS2322
      message.attachments = await Promise.all(
        attachments.map(async (item) => {
          let content;
          if ("filename" in item) {
            ctx.logger.info(`Getting signed attachment URL for ${item.filename}`);
            content = await ctx?.params?.s3UtilsV2?.readFile(
              ctx?.config?.buckets?.emails ?? "",
              item.filename ?? "",
            );
          }
          return {
            filename: item.filename,
            content: content?.Body,
          };
        }),
      );
    }
    if (ccList.length) {
      // @ts-expect-error TS2322
      message.cc = ccList.join(", ");
    }
    ctx.logger.info("Sending email message...", { message });

    await sendWithRetry(ctx, transporter, address, message, 3, true);

    // self-throttle
    await Utils.wait(100);
  }
}

export async function postCustomerSupportMail({
  ctx,
  subject,
  htmlBody,
  userEmail,
  attachments,
  recipientEmail,
  permanentlyRemoveAttachments,
}: ICustomerSupportMail): Promise<any> {
  const promises = [getSMTPConfig(ctx), initializeEmailTransporter(ctx)];

  const [SMTPConfig, transporter] = await Promise.all(promises);
  const message = {
    headers: {
      "reply-to": userEmail,
    },
    to: recipientEmail || SMTPConfig.supportEmailAddress,
    from: `${SMTPConfig.serviceName} <${SMTPConfig.fromEmailAddress}>`,
    subject,
    text: "", // TODO: support body object here
    html: htmlBody,
    attachments: null,
  };

  if (attachments?.length) {
    // @ts-expect-error TS2322
    message.attachments = await Promise.all(
      attachments.map(async (item) => ({
        path: await getCsSignedAttachmentUrl(ctx, "getObject", item),
      })),
    );
  }

  const sendMailResult = await sendWithRetry(
    ctx,
    transporter,
    recipientEmail || SMTPConfig.supportEmailAddress,
    message,
    3,
  );

  // remove s3 object
  if (attachments?.length && permanentlyRemoveAttachments && sendMailResult) {
    // @ts-expect-error TS18048
    const s3 = new ctx.params.S3({ region: ctx.config.region });

    if (!ctx.config.buckets?.emails) {
      throw new CIDError("ctx.config.buckets.emails is empty");
    }

    const deleteParams = {
      Bucket: ctx.config.buckets.emails,
      Delete: { Objects: attachments.map((key) => ({ Key: `cid-cs-emails/attachments/${key}` })) },
    };

    await s3.deleteObjects(deleteParams).promise();
  }
  return sendMailResult;
}

export async function postCardNotReceivedMail({
  ctx,
  user,
  isAddressCorrect,
  recipientEmail,
  orgName,
}: {
  ctx: IContext;
  isAddressCorrect: boolean;
  orgName: string;
  recipientEmail: string;
  user: IUser;
}): Promise<any> {
  const { transporter, SMTPConfig, template } = await prepareConfiguration(
    ctx,
    "email-templates/CardNotReceived.html",
  );
  const { billingAddress, orgID, firstName, lastName } = user;

  const subject = `No Replacement Card Received - ${orgName}, ${orgID}`;
  const text = isAddressCorrect
    ? "their address to be correct"
    : "that the following address was incorrect";

  let htmlBody = template.toString();
  htmlBody = htmlBody.replace(/{{text}}/gi, text);
  htmlBody = htmlBody.replace(/{{cardholder}}/gi, `${firstName} ${lastName}`);
  htmlBody = htmlBody.replace(
    /{{address}}/gi,
    `${
      billingAddress?.address ?? billingAddress?.address1
    }, ${billingAddress?.city}, ${billingAddress?.state}, ${billingAddress?.postalCode}, ${billingAddress?.country}`,
  );
  const cs = _.get(SMTPConfig, "forwardEmailAddress", forwardEmailAddress);

  const message = {
    headers: {
      "reply-to": cs,
    },
    to: recipientEmail || SMTPConfig.forwardEmailAddress,
    from: `${SMTPConfig.serviceName} <${SMTPConfig.fromEmailAddress}>`,
    subject,
    html: htmlBody,
  };

  return sendWithRetry(ctx, transporter, recipientEmail, message, 3);
}

// eslint-disable-next-line max-params
export async function sendCardOrderingEmail(
  user: Partial<IUser>,
  link: string,
  status: string,
  ctx: IContext,
) {
  const { transporter, SMTPConfig, template } = await prepareConfiguration(
    ctx,
    "email-templates/CardOrderingEmail.html",
  );

  const fromEmailAddress = _.get(SMTPConfig, "fromEmailAddress", supportEmailAddress);
  const cs = _.get(SMTPConfig, "forwardEmailAddress", forwardEmailAddress);
  const emailAddress = await getEmailAddress(ctx, user);
  // @ts-expect-error TS2345
  const organization = await Organizations.getOrganization(user.orgID, ctx);
  const isError = status !== "complete";
  if (emailAddress) {
    let html = template.toString();
    const successText = "Your bulk card order has been fully processed.";
    const errorText = `There were some errors ordering cards. The error file has been attached to this email for your reference.
		<br/>
		<br/>
		If you did not make this request or have questions about this notice, please contact support at ${forwardEmailAddress} or 888.355.0887.
		`;
    html = html.replace(/{{result}}/gi, isError ? "Error" : "Processed");
    html = html.replace(/{{text}}/gi, isError ? errorText : successText);
    html = html.replace(/{{fromEmailAddress}}/gi, fromEmailAddress);
    html = html.replace(/{{organization}}/gi, organization.name);

    const message = {
      headers: {
        "x-cid-recipient-user": user.ID,
        "reply-to": cs,
      },
      to: `${user.firstName} ${user.lastName} <${emailAddress}>`,
      from: `${SMTPConfig.serviceName} <${fromEmailAddress}>`,
      subject: `Card Order ${isError ? "Error" : "Processed"}`,
      text: `Card Order ${isError ? "Error" : "Processed"}`,
      html,
      attachments: null,
    };
    if (isError && link) {
      // @ts-expect-error TS2322
      message.attachments = [
        {
          filename: "CardOrdering.error.csv",
          path: link,
        },
      ];
    }

    ctx.logger.verbose(`Sending Card ordering email message to ${emailAddress}...`);
    ctx.logger.verbose("Card ordering email:", { message });

    return sendWithRetry(ctx, transporter, emailAddress, message, 3, true);
  } else {
    ctx.logger.verbose("No email address provided. Sending terminated.");
  }
}

// eslint-disable-next-line max-params
export async function sendLowCardBalanceEmail(
  recipients: Partial<IUser>[],
  data: ICardBalanceEmail[],
  additionalData,
  ctx: IContext,
) {
  const { transporter, SMTPConfig, template } = await prepareConfiguration(
    ctx,
    "email-templates/LowCardBalanceEmail.html",
  );

  const targetIDs: string[] = _.map(recipients, (user) => {
    return user.ID!;
  }).filter(Boolean);
  const targetUsers: IUser[] = await Users.getBatchUsers_private(ctx, {
    userIDs: targetIDs,
    orgID: additionalData.orgID,
  });

  // skip undeliverable emails
  const toRecipients: IUser[] = [];
  for (const user of targetUsers) {
    if (await isAllowedToReceiveEmail(ctx, user)) {
      toRecipients.push(user);
    }
  }

  const usersList = _.orderBy(data, ["relativeBalance"], ["asc"]);

  // eslint-disable-next-line unicorn/consistent-function-scoping
  const createUsersList = (list) => {
    return list
      .map(
        (u) =>
          `<li>${u.firstName} ${u.lastName} has ${Math.floor(
            u.relativeBalance * 100,
          )}% left based on available balance of $${currencyFormat(
            u.balance,
          )} and limit of $${currencyFormat(u.limit)}</li>`,
      )
      .join("\n");
  };

  let resultMessageID: any = "";
  const queryString = queryConstructor({ orgid: additionalData.orgID });

  const fromEmailAddress = _.get(SMTPConfig, "supportEmailAddress", supportEmailAddress);
  const cs = _.get(SMTPConfig, "forwardEmailAddress", forwardEmailAddress);

  await Utils.forEachBatch(
    toRecipients,
    async (items) => {
      const fields = {
        ...additionalData,
        list: createUsersList(usersList),
        count: usersList.length,
        threshold: additionalData.threshold * 100,
        appLink: `${getBaseUrl(ctx.env)}/admin/users${queryString}`,
        hiddenFirstName: items[0].firstName,
        hiddenLastName: items[0].lastName,
        hiddenID: items[0].ID,
        organization: additionalData.orgName,
      };

      const emailAddress = items[0]?.emailAddress;
      const subject = `Company CenterCard Limit Report - ${additionalData.orgName} - ${additionalData.accountCode}`;
      if (emailAddress) {
        let html = template
          .toString()
          .split(/{{hiddenEmail}}/gi)
          .join(items[0].emailAddress)
          .replace(/{{fromEmailAddress}}/gi, fromEmailAddress);
        html = replaceFields(html, fields);

        const message = {
          headers: {
            "x-cid-recipient-user": items[0].ID,
            "reply-to": cs,
          },
          to: getRecipientsList(items),
          bcc: cs,
          from: `${SMTPConfig.serviceName} <${fromEmailAddress}>`,
          subject,
          text: subject,
          html,
          attachments: null,
        };

        ctx.logger.verbose(`Sending Low card balance email message to ${emailAddress}...`);
        ctx.logger.verbose("Low card balance email:", { message });

        const result = await sendWithRetry(ctx, transporter, emailAddress, message, 3, true);
        if (result?.messageId) {
          ctx.logger.verbose(`Message sent for ${items.length + 1} users, mesageID: `, { result });
          resultMessageID = result.messageId;
        } else {
          ctx.logger.error("No messageId for sendLowCardBalanceEmail response");
        }
      } else {
        ctx.logger.verbose("No email address provided. Sending terminated.");
      }
    },
    49,
  );

  if (resultMessageID.length) return resultMessageID;
}

// eslint-disable-next-line max-params
export async function sendLowAccountBalanceEmail(
  recipients: Partial<IUser>[],
  data,
  additionalData,
  ctx: IContext,
) {
  const { transporter, SMTPConfig, template } = await prepareConfiguration(
    ctx,
    "email-templates/LowAccountBalanceEmail.html",
  );

  const fromEmailAddress = _.get(SMTPConfig, "supportEmailAddress", supportEmailAddress);
  const cs = _.get(SMTPConfig, "forwardEmailAddress", forwardEmailAddress);
  const subType = `CenterCard ${data.isPrefunded ? "" : "Credit "}Account Funding Warning`;
  const subject = `${subType} - ${data.orgName} - ${data.accountCode}`;
  const comment = data.isPrefunded
    ? "Please Note: If you have already initiated a funds transfer, please ignore this message as your funds should be reflected in your Center Account shortly."
    : `IMPORTANT: If you have already initiated a funds transfer, please notify our Customer Support team (${fromEmailAddress} or 888.355.0887) with the date of transfer, method of transfer and dollar amount ASAP. If you do not notify Customer Support, these funds will be applied as a credit to your account toward your next statement.`;
  let payment;
  if (data.currencyCode === "CAD") {
    payment =
      "To Make Your Payment by Customer - (Wire or ACH)<br/>" +
      "Give your bank the following instructions:<br/>" +
      "Bank Name: Comdata Inc<br/>" +
      "Acccount Number: 2384925<br/>" +
      "Bank ID: 006<br/>" +
      "Branch #: 00011<br/>" +
      "City: Montreal<br/>" +
      "Province: QC H3B 4S9";
  } else {
    payment = data.isPrefunded
      ? "To Make Your Payment by Customer - Initiated ACH<br/>" +
        "Give your bank the following instructions:<br/>" +
        "Receiving Bank: Regions Bank, 2090 Parkway Office Circle, Birmingham, AL  35244<br/>" +
        "ABA Routing Number: 064000017<br/>" +
        "Comdata, Inc., Acct. Number: 0153989392<br/>" +
        "<br/>" +
        "To Make Your Payment - Bank Wire<br/>" +
        "Give your bank the following instructions:<br/>" +
        "Receiving Bank: Regions Bank, 2090 Parkway Office Circle, Birmingham, AL  35244<br/>" +
        "ABA Routing Number: 062005690<br/>" +
        "BNF: Comdata, Inc., Acct. Number:  0153989392"
      : "To Make Your Payment by Customer - (Wire or ACH)<br/>" +
        "Give your bank the following instructions:<br/>" +
        "Receiving Bank: Regions Bank, 2090 Parkway Office Circle, Birmingham, AL  35244<br/>" +
        "ABA Routing Number: 062000019<br/>" +
        "Comdata, Inc., Acct. Number: 0018411568";
  }
  let resultMessageID: any = "";
  await Utils.forEachBatch(
    recipients,
    async (items) => {
      const emailAddress = items[0]?.emailAddress;
      if (emailAddress) {
        const fields = {
          ...data,
          comment,
          payment,
          balance: currencyFormat(data.balance),
          hiddenFirstName: items[0].firstName,
          hiddenLastName: items[0].lastName,
          hiddenCaseSubType: subType,
          organization: data.orgName,
        };
        let html = template.toString();
        html = html.split(/{{hiddenEmail}}/gi).join(items[0].emailAddress);
        html = html.replace(/{{fromEmailAddress}}/gi, fromEmailAddress);
        html = replaceFields(html, fields);

        const message = {
          headers: {
            "x-cid-recipient-user": items[0].ID,
            "reply-to": cs,
          },
          to: getRecipientsList(items),
          bcc: cs,
          from: `${SMTPConfig.serviceName} <${fromEmailAddress}>`,
          subject,
          text: subject,
          html,
          attachments: null,
        };

        ctx.logger.verbose(`Sending Low card balance email message to ${emailAddress}...`);
        ctx.logger.verbose("Low card balance email:", { message });

        const result = await sendWithRetry(ctx, transporter, emailAddress, message, 3, true);
        if (result?.messageId) {
          ctx.logger.verbose(`Message sent for ${items.length + 1} users, mesageID: `, { result });
          resultMessageID = result.messageId;
        } else {
          ctx.logger.error("No messageId for sendLowAccountBalanceEmail response");
        }
      } else {
        ctx.logger.verbose("No email address provided. Sending terminated.");
      }
    },
    49,
  );

  if (resultMessageID.length) return resultMessageID;
}

export async function sendReimbursementTemplate(params: IReimbursementParams, ctx: IContext) {
  const { transporter, SMTPConfig, template, settings } = await prepareConfiguration(
    ctx,
    "email-templates/reimbursementEmail.html",
    true,
  );
  const html = template.toString();
  const fromEmailAddress = _.get(SMTPConfig, "fromEmailAddress", supportEmailAddress);
  const cs = _.get(SMTPConfig, "forwardEmailAddress", forwardEmailAddress);
  params["supportEmail"] = cs;
  params["supportPhone"] = SMTPConfig.supportPhone;
  // @ts-expect-error TS2531
  params.timestamp = Time.parseDate(params.timestamp).toFormat("MM/dd/yyyy");
  const { subject, textEmail, htmlEmail, notifySupport } = createReimbursementTemplate(
    params,
    html,
    settings,
    ctx,
  );

  const bcc = notifySupport ? cs : undefined;

  let resultMessageID: any = "";

  await Utils.forEachBatch(
    params.recipients,
    async (items: NotificationRecipient[]) => {
      const isTestEmailResults: PromiseSettledResult<boolean>[] = await Promise.allSettled(
        items.map(async (item: NotificationRecipient) => isTestEmail(ctx, item.emailAddress)),
      );

      const filteredRecipients = items.filter((item, index) => {
        const result = isTestEmailResults[index];
        return (
          result?.status === "rejected" ||
          (result?.status === "fulfilled" && result.value === false)
        );
      });

      const [firstRecipient] = filteredRecipients;

      if (firstRecipient) {
        const { ID, emailAddress, firstName, lastName } = firstRecipient;
        const fields = {
          hiddenFirstName: firstName,
          hiddenLastName: lastName,
          hiddenEmail: emailAddress,
          accountCode: params.accountCode,
          orgName: params.organizationName,
          organization: params.organizationName,
          hiddenCaseSubType: params.eventType.split(/(?=[A-Z])/).join(" "),
        };
        const message = {
          headers: {
            "x-cid-recipient-user": ID,
            "reply-to": cs,
          },
          to: getRecipientsList(filteredRecipients),
          bcc,
          from: `${SMTPConfig.serviceName} <${fromEmailAddress}>`,
          subject,
          text: textEmail,
          html: replaceFields(htmlEmail, fields),
        };
        ctx.logger.verbose(`Sending reimbursement notification to ${emailAddress}`, {
          recipients: message.to,
          orgID: params.orgID,
          eventType: params.eventType,
          notificationType: params.notificationType,
        });
        ctx.logger.verbose("Reimbursements notification email:", { message });
        const result = await sendWithRetry(ctx, transporter, emailAddress, message, 3, true);
        if (result?.messageId) {
          ctx.logger.info(
            `Reimbursement notification sent to ${filteredRecipients.length + 1} users`,
            {
              result,
              recipients: message.to,
              orgID: params.orgID,
              eventType: params.eventType,
              notificationType: params.notificationType,
            },
          );
          resultMessageID = result.messageId;
        } else {
          ctx.logger.error("No messageId for reimbursement response", { result });
        }
      } else {
        ctx.logger.warn("No email address provided. Sending terminated.", {
          emailRecipients: items,
          filteredRecipients,
        });
      }
    },
    49,
  );

  if (resultMessageID.length) return resultMessageID;
}

export type ICardRequestToApproveEmailData = {
  cardholderID: string;
  limit: string;
  orgID: string;
  requesterID: string;
};

export const sendCardRequestToApproveEmail = async (
  data: ICardRequestToApproveEmailData,
  ctx: IContext,
) => {
  const { transporter, SMTPConfig, template } = await prepareConfiguration(
    ctx,
    "email-templates/CardRequestToApproveEmail.html",
  );
  const { cardholderID, requesterID, limit, orgID } = data;

  const requestUsers = Utils.getLambdaServiceRequest("users", 3, 0, "GET", "/v3.0/private", ctx);
  requestUsers.queryParams = { orgid: orgID, archived: false };

  const orgUsers = (await requestUsers.send()) as IUser[];

  const organization = await Organizations.getOrganization(orgID, ctx);

  const { cardholder, requester, recipients } = orgUsers.reduce(
    (acc, user: IUser) => {
      if (user.ID === cardholderID) {
        acc.cardholder = _.pick(user, notificationRecipientKeys);
      }
      if (user.ID === requesterID) {
        acc.requester = _.pick(user, notificationRecipientKeys);
      }
      if (user.emailStatus !== EmailStatus.undeliverable && user.roles?.includes(RoleCode.FM)) {
        acc.recipients.push(_.pick(user, notificationRecipientKeys));
      }
      return acc;
    },
    { recipients: [] } as unknown as {
      cardholder: Partial<IUser>;
      recipients: NotificationRecipient[];
      requester: Partial<IUser>;
    },
  );

  const { firstName: requesterFirstName, lastName: requesterLastName } = requester;
  const {
    firstName: cardholderFirstName,
    lastName: cardholderLastName,
    emailAddress: cardholderEmailAddress,
  } = cardholder;

  const queryString = queryConstructor({ orgid: orgID });

  let resultMessageID = "";
  await Utils.forEachBatch(
    recipients,
    async (items: NotificationRecipient[]) => {
      const [firstRecipient] = items;
      if (firstRecipient) {
        const { firstName: recipientFirstName, emailAddress } = firstRecipient;
        const fromEmailAddress = _.get(SMTPConfig, "supportEmailAddress", supportEmailAddress);
        const cs = _.get(SMTPConfig, "forwardEmailAddress", forwardEmailAddress);
        const subject = `Card request for ${cardholderFirstName} ${cardholderLastName}`;

        const fields = {
          recipientFirstName,
          requesterFirstName,
          requesterLastName,
          cardLimit: _.round(_.toNumber(limit) / 100, 2),
          cardholderFirstName,
          cardholderLastName,
          fromEmailAddress,
          appLink: `${getBaseUrl(ctx.env)}/myapprovals/cards${queryString}`,
          organization: organization.name,
        };

        let html = template.toString();
        html = replaceFields(html, fields);

        const message = {
          headers: {
            "x-cid-recipient-user": items[0]!.ID,
            "reply-to": cs,
          },
          to: getRecipientsList(items),
          from: `${SMTPConfig.serviceName} <${fromEmailAddress}>`,
          subject,
          text: subject,
          html,
          attachments: null,
        };

        ctx.logger.verbose(
          `Sending card request for ${cardholderFirstName} ${cardholderLastName} ${cardholderEmailAddress} emails to ${recipientFirstName}`,
        );
        ctx.logger.verbose("card request to approve email:", { message });

        const result = await sendWithRetry(ctx, transporter, emailAddress, message, 3, true);
        if (result?.messageId) {
          ctx.logger.verbose(`Message sent for ${items.length + 1} users, mesageID: `, { result });
          resultMessageID = result.messageId;
        } else {
          ctx.logger.error("No messageId for sendCardRequestToApproveEmail response");
        }
      }
    },

    1,
  );

  return resultMessageID;
};

export const sendVirtualCardsExport = async (message: any, ctx: IContext): Promise<ApiResponse> => {
  const s3info = message?.Records?.[0]?.s3;
  if (!s3info) {
    return ApiResponse.notFound("No s3 info in message");
  }

  const bucket = s3info.bucket.name;
  if (!bucket) {
    return ApiResponse.notFound("No bucket name in s3 info");
  }

  const fileKey = s3info.object.key;
  if (!fileKey) {
    return ApiResponse.notFound("No file key in s3 info");
  }

  ctx.logger.verbose("Received create object message from S3", {
    bucket,
    fileKey,
  });

  // @ts-expect-error TS18048
  const s3: S3 = new ctx.params.S3({ region: ctx.config.region });
  const fileHead = await s3
    .headObject({
      Bucket: bucket,
      Key: fileKey,
    })
    .promise();

  const audience =
    fileHead.Metadata?.audience?.split(",").filter((emailAddress) => !!emailAddress) ?? [];
  if (audience.length === 0) {
    return ApiResponse.notFound("No audience in file metadata. Skip sending email");
  }

  const localFilePath = `${os.tmpdir()}/ghost-cards.csv`;
  const localFileWriteStream = fs.createWriteStream(localFilePath);
  const downloadStream = s3
    .getObject({
      Bucket: bucket,
      Key: fileKey,
    })
    .createReadStream();

  await promisify(pipeline)(downloadStream, localFileWriteStream);

  ctx.logger.verbose("Downloaded list of virtual cards to local file", {
    localFilePath,
  });

  const { transporter, SMTPConfig } = await prepareConfiguration(ctx);
  const fromEmailAddress = SMTPConfig?.supportEmailAddress ?? supportEmailAddress;
  const cs = _.get(SMTPConfig, "forwardEmailAddress", forwardEmailAddress);

  for (const emailAddress of audience) {
    const emailMessage = {
      headers: {
        "reply-to": cs,
      },
      from: `${SMTPConfig.serviceName} <${fromEmailAddress}>`,
      to: emailAddress,
      subject: "List of ghost cards",
      attachments: [
        {
          filename: "ghost-cards.csv",
          path: localFilePath,
        },
      ],
    };

    await sendWithRetry(ctx, transporter, emailAddress, emailMessage, 3);
  }

  ctx.logger.verbose("Sent ghost cards list to all recipients");

  return ApiResponse.accepted();
};
