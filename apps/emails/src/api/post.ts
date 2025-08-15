import _ from "lodash";

import { NotificationType, Organizations, Users, type ISendMailParams } from "@core/center-sdk";
import {
  ApiResponse,
  isValidEmail,
  Utils,
  type Api,
  type IApiResponse,
  type IContext,
} from "@core/common";

import { Dispatch, EmailToUser } from "../service";
import { getBaseUrl, getCsSignedAttachmentUrl, isStatusAllowed } from "../service/helpers";
import type { IRemindersParams } from "../service/reminders";
import { type IReimbursementParams } from "../types/api/ReimbursementEmail";
import { validateUserObject } from "./helpers";

export async function postDispatchEmail(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  const { orgID } = ctx.user;

  // Validate payload
  if (!request.requestBody) {
    throw ApiResponse.invalidRequest("You must pass the User ID in the request body");
  }

  // TODO
  // if (//missing fields)
  // 	return done(ApiResponse.parameterRequired("FIELDS"));
  ctx.logger.verbose(`sending dispatch emails for org: ${orgID}`);
  return Dispatch.sendEmail(orgID, ctx);
}

export async function postReminderEmail(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  const { orgID } = ctx.user;

  // Validate payload
  if (!request.requestBody && !ctx.user.hasRole("CR")) {
    throw ApiResponse.invalidRequest("You must pass the User ID in the request body");
  }

  const customMessage = _.get(request.requestBody, "customMessage", "");
  if (!customMessage && !ctx.user.hasRole("CR")) {
    throw ApiResponse.parameterRequired("customMessage");
  }

  ctx.logger.verbose(`sending reminder emails for org: ${orgID}.`);
  ctx.logger.verbose(`sending the custom message: ${customMessage}`);

  const service = _.get(request, "pathParams.service");
  const reminderType = _.get(request, "pathParams.reminderType");
  const searchBarFilter = _.get(request, "queryParams.searchbarfilter");
  const replyTo = _.get(request, "requestBody.replyTo", []);

  const data: IRemindersParams = {
    // @ts-expect-error TS2322
    service,
    // @ts-expect-error TS2322
    reminderType,
    // @ts-expect-error TS2322
    searchBarFilter,
    replyTo,
    customMessage,
  };
  ctx.logger.verbose("Sending message", { data });

  const message = {
    orgID,
    ...data,
  };

  const params = {
    Message: JSON.stringify(message),
    TopicArn: `arn:aws:sns:${ctx.config.region}:${ctx.accountID}:emails-send-reminders-${ctx.env}`,
    MessageAttributes: {
      slot: {
        DataType: "String",
        StringValue: ctx.alias || "stable",
      },
    },
  };

  // @ts-expect-error TS18048
  const sns = new ctx.params.SNS({ region: ctx.config.region });
  await sns.publish(params).promise();

  return ApiResponse.accepted();
}

export async function postPasswordResetEmail(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  // Validate payload
  if (!request.requestBody) {
    throw ApiResponse.invalidRequest("You must pass the User in the request body");
  }

  const { user, link } = request.requestBody;

  if (!user) {
    throw ApiResponse.parameterRequired("user");
  }

  if (!link) {
    throw ApiResponse.parameterRequired("link");
  }

  if (!isStatusAllowed(user.emailStatus)) {
    ctx.logger.verbose(
      `Skipping email to ${user.emailAddress} with emailStatus "${user.emailStatus}"`,
    );
    return ApiResponse.noContent();
  }

  try {
    const result = await EmailToUser.sendPasswordResetEmail(user, link, ctx);
    return ApiResponse.ok(result);
  } catch (err) {
    // eat failures to prevent bots fishing for user addresses
    ctx.logger.error(`error sending password reset to ${user.loginID}`, { error: err });
    return ApiResponse.noContent();
  }
}

export async function postReceiptEmailPrivate(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  // Validate payload
  if (!request.requestBody) {
    throw ApiResponse.invalidRequest("You must pass the User in the request body");
  }

  const { user, emailSubject } = request.requestBody;

  if (!user) {
    throw ApiResponse.parameterRequired("user");
  }

  if (!emailSubject) {
    throw ApiResponse.parameterRequired("emailSubject");
  }

  if (!isStatusAllowed(user.emailStatus)) {
    ctx.logger.verbose(
      `Skipping email to ${user.emailAddress} with emailStatus "${user.emailStatus}"`,
    );
    return ApiResponse.noContent();
  }

  try {
    const result = await EmailToUser.sendReceiptEmail(user, emailSubject, ctx);
    if (result?.messageId) {
      return ApiResponse.ok({ messageID: result.messageId });
    }
  } catch (err) {
    ctx.logger.error(`error sending receipt email to ${user.loginID}`, { error: err });
    throw err;
  }
  return ApiResponse.invalidRequest("Failed to send email.");
}

export async function postMagicLinkEmail(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  if (!request.requestBody) {
    throw ApiResponse.invalidRequest("You must pass the User in the request body");
  }
  const { user, code, loginLink } = request.requestBody;

  if (!user?.email) {
    throw ApiResponse.parameterRequired("email");
  }

  if (!user?.name) {
    throw ApiResponse.parameterRequired("name");
  }

  if (!code) {
    throw ApiResponse.parameterRequired("code");
  }

  try {
    const result = await EmailToUser.sendMagicLinkEmail({ user, code, loginLink, ctx });
    if (result?.messageId) {
      return ApiResponse.ok({ messageID: result.messageId });
    }
  } catch (err) {
    ctx.logger.error(`error sending magic email to ${user}`, { error: err });
    throw err;
  }
  return ApiResponse.invalidRequest("Failed to send email.");
}

export async function postLockedCardEmail(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  if (!request.requestBody) {
    throw ApiResponse.invalidRequest("You must pass the request body");
  }

  const { name, last4, emailAddress } = request.requestBody;

  const requiredParams = { name, last4, emailAddress };

  for (const [param, value] of Object.entries(requiredParams)) {
    if (!value) {
      throw ApiResponse.parameterRequired(param);
    }
  }

  try {
    const result = await EmailToUser.sendLockedCardEmail({ name, last4, emailAddress, ctx });

    if (result?.messageId) {
      return ApiResponse.ok({ messageID: result.messageId });
    }
  } catch (err) {
    ctx.logger.error(`error sending locked card email to ${emailAddress}`, { error: err });
    throw err;
  }
  return ApiResponse.invalidRequest("Failed to send email.");
}

export async function failedTmcApproverSyncEmail(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  if (!request.requestBody) {
    throw ApiResponse.invalidRequest("You must pass the org in the request body");
  }

  const { orgID, orgName } = request.requestBody;

  if (!orgID) {
    throw ApiResponse.parameterRequired("orgID");
  }

  if (!orgName) {
    throw ApiResponse.parameterRequired("orgName");
  }

  try {
    const result = await EmailToUser.sendFailedTmcSyncEmail({ orgID, orgName, ctx });

    if (result?.messageId) {
      return ApiResponse.ok({ messageID: result.messageId });
    }
  } catch (err) {
    ctx.logger.error(`error sending tmc approver sync email to ${orgID}`, { error: err });
    throw err;
  }
  return ApiResponse.invalidRequest("Failed to send email.");
}

export async function postWelcomeEmailPrivate(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  // Validate payload
  if (!request.requestBody) {
    throw ApiResponse.invalidRequest("You must pass the User in the request body");
  }

  const { user } = request.requestBody;

  if (!user) {
    throw ApiResponse.parameterRequired("user");
  }

  const failedFields = validateUserObject(user);

  if (failedFields.length) {
    throw ApiResponse.invalidRequest(
      `User object malformed: ${failedFields.join(", ")} props are required`,
    );
  }

  if (!isStatusAllowed(user.emailStatus)) {
    ctx.logger.verbose(
      `Skipping email to ${user.emailAddress} with emailStatus "${user.emailStatus}"`,
    );
    return ApiResponse.noContent();
  }

  try {
    const result = await EmailToUser.sendWelcomeEmail(user, ctx);

    if (result?.messageId) {
      return ApiResponse.ok({ messageID: result.messageId });
    }
  } catch (err) {
    ctx.logger.error(`error sending welcome email to ${user.loginID}`, { error: err });
    throw err;
  }
  return ApiResponse.invalidRequest("Failed to send email.");
}

export async function postIssueNewVirtualCardEmailPrivate(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  // Validate payload
  const user = _.get(request.requestBody, "user");
  if (!user) {
    throw ApiResponse.parameterRequired("user");
  }

  const failedFields = validateUserObject(user);

  if (failedFields.length) {
    throw ApiResponse.invalidRequest(
      `User object malformed: ${failedFields.join(", ")} props are required`,
    );
  }

  if (!isStatusAllowed(user.emailStatus)) {
    ctx.logger.verbose(
      `Skipping email to ${user.emailAddress} with emailStatus "${user.emailStatus}"`,
    );
    return ApiResponse.noContent();
  }
  const link = String(getBaseUrl(ctx.env));

  try {
    const result = await EmailToUser.sendIssueNewVirtualCardEmail(user, link, ctx);

    if (result?.messageId) {
      return ApiResponse.ok({ messageID: result.messageId });
    }
  } catch (err) {
    ctx.logger.error(`error sending email about issuing new virtual card to ${user.loginID}`, {
      error: err,
    });
    throw err;
  }
  return ApiResponse.invalidRequest("Failed to send email.");
}

export async function postReplacementEmailPrivate(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  // Validate payload
  if (!request.requestBody) {
    throw ApiResponse.invalidRequest("You must pass the User in the request body");
  }

  const { user } = request.requestBody;

  if (!user) {
    throw ApiResponse.parameterRequired("user");
  }

  const failedFields = validateUserObject(user);

  if (failedFields.length) {
    throw ApiResponse.invalidRequest(
      `User object malformed: ${failedFields.join(", ")} props are required`,
    );
  }

  if (!isStatusAllowed(user.emailStatus)) {
    ctx.logger.verbose(
      `Skipping email to ${user.emailAddress} with emailStatus "${user.emailStatus}"`,
    );
    return ApiResponse.noContent();
  }
  const link = String(getBaseUrl(ctx.env));

  try {
    const result = await EmailToUser.sendReplacementCardEmail(user, link, ctx);

    if (result?.messageId) {
      return ApiResponse.ok({ messageID: result.messageId });
    }
  } catch (err) {
    ctx.logger.error(`error sending replacement email to ${user.loginID}`, { error: err });
    throw err;
  }
  return ApiResponse.invalidRequest("Failed to send email.");
}

async function validateEmailAddress(ctx: IContext, email: string): Promise<string> {
  const { url, apikey, timeout } = await ctx.queryConfig<{
    apikey: string;
    timeout: number;
    url: string;
  }>("emails/usebouncer-config.json");
  const domainsToIgnore = await ctx.queryConfig<string[]>("emails/domains-to-ignore.json");

  // we only need to check fake emails on dev/stage. these are "valid" emails for non-prod env
  if (ctx.env !== "prod" && domainsToIgnore?.length) {
    for (const suffix of domainsToIgnore) {
      if (email.endsWith(suffix)) return "test";
    }
  }
  const formattedEmail = encodeURIComponent(email);
  const timeoutInSeconds = timeout / 1000;
  const params = {
    method: "get",
    url: `${url}?email=${formattedEmail}&timeout=${timeoutInSeconds}`,
    headers: { "x-api-key": apikey },
    timeout,
  };

  try {
    // @ts-expect-error TS18048
    const result = await ctx.params.axios.request(params);
    return result.data.status;
  } catch (e) {
    ctx.logger.error("Error occurred while trying validate email address", {
      email,
      params,
      error: e,
    });
    return "unknown";
  }
}

export async function postValidateEmailAddressPrivate(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  const emailAddress = _.get(request, "requestBody.email") as string;
  if (!emailAddress) {
    throw ApiResponse.invalidParameter("email");
  }
  const email = decodeURIComponent(emailAddress);
  try {
    const newEmailStatus = await validateEmailAddress(ctx, email);
    if (newEmailStatus) {
      return ApiResponse.ok({ emailStatus: newEmailStatus });
    }
  } catch (err) {
    ctx.logger.error("error validating email", { email, error: err });
    throw err;
  }
  return ApiResponse.invalidRequest("Failed to send email.");
}

async function handleWelcomeEmail(ctx: IContext, { user }, isBulkEmails = false) {
  const { emailStatus, emailVerified, loginID } = user;
  let newEmailStatus = emailStatus;
  if (emailStatus === "uncheck") {
    newEmailStatus = await validateEmailAddress(ctx, loginID);
    ctx.logger.verbose(`validateEmailAddress for ${loginID}`, { emailStatus, newEmailStatus });
  } else {
    ctx.logger.verbose(`skipping validateEmailAddress for ${loginID}`, { emailStatus });
  }
  let result = null;
  let error = null;
  if (!emailVerified || isBulkEmails) {
    // bypass email verified check for bulk emails
    try {
      // @ts-expect-error TS2322
      result = await postWelcomeEmailPrivate(
        {
          requestBody: {
            user: {
              ...user,
              emailStatus: newEmailStatus,
            },
          },
        } as Api.IRequest,
        ctx,
      );
      ctx.logger.verbose(`Welcome email sent to ${loginID}`, { result });
    } catch (e) {
      // @ts-expect-error TS2322
      error = e;
      ctx.logger.error(`Failed to send welcome email to ${loginID}`, { error: e });
    }
  }

  const response = {
    // @ts-expect-error TS2339
    ...result?.body,
    userForUpdate: null,
    error,
  };

  if (newEmailStatus !== emailStatus || isBulkEmails) {
    // when sending bulk emails we don't want userForUpdate to be null
    response.userForUpdate = {
      // ID: user.ID,
      // emailStatus: newEmailStatus,
      ...user,
      emailStatus: newEmailStatus,
    };
  }
  return response;
}

export async function postWelcomeEmailsListPrivate(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  const isBulkEmails = Boolean(request.queryParams?.isBulkEmails) || false;
  if (!request.requestBody || !Array.isArray(request.requestBody)) {
    throw ApiResponse.invalidRequest("You must pass the User list in the request body");
  }

  try {
    const result = [];
    await Utils.forEachBatch(
      request.requestBody,
      async (items) => {
        const res = await Promise.all(
          items.map(async (item) => {
            return handleWelcomeEmail(ctx, item, isBulkEmails);
          }),
        );
        // @ts-expect-error TS2345
        result.push(...res);
      },
      50,
    );

    return ApiResponse.ok(result);
  } catch (err) {
    ctx.logger.error("Error sending welcome email list to users", {
      body: request.requestBody,
      err,
    });
    throw err;
  }
}

export async function postPasswordChangeEmailPrivate(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  // Validate payload
  if (!request.requestBody) {
    throw ApiResponse.invalidRequest("You must pass the user in the request body");
  }

  const { user } = request.requestBody;

  if (!user) {
    throw ApiResponse.parameterRequired("user");
  }

  const failedFields = validateUserObject(user);

  if (failedFields.length) {
    throw ApiResponse.invalidRequest(
      `User object malformed: ${failedFields.join(", ")} props are required`,
    );
  }

  if (!isStatusAllowed(user.emailStatus)) {
    ctx.logger.verbose(
      `Skipping email to ${user.emailAddress} with emailStatus "${user.emailStatus}"`,
    );
    return ApiResponse.noContent();
  }

  try {
    const result = await EmailToUser.sendPasswordChangeEmail(user, ctx);

    if (result?.messageId) {
      return ApiResponse.ok({ messageID: result.messageId });
    }
  } catch (err) {
    ctx.logger.error(`error sending password change email to ${user.loginID}`, { error: err });
    throw err;
  }
  return ApiResponse.invalidRequest("Failed to send email.");
}

export async function postTemplatePrivate(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  // Validate payload
  if (!request.requestBody) {
    throw ApiResponse.invalidRequest("You must pass the user in the request body");
  }

  const { user, template, cc, fields, attachments } = request.requestBody;

  if (!user) {
    throw ApiResponse.parameterRequired("user");
  }

  const failedFields = validateUserObject(user);

  if (failedFields.length) {
    throw ApiResponse.invalidRequest(
      `User object malformed: ${failedFields.join(", ")} props are required`,
    );
  }

  if (!isStatusAllowed(user.emailStatus)) {
    ctx.logger.verbose(
      `Skipping email to ${user.emailAddress} with emailStatus "${user.emailStatus}"`,
    );
    return ApiResponse.noContent();
  }

  try {
    const result = await EmailToUser.sendTemplate({
      user,
      fields,
      tplName: template,
      carbonCopy: cc,
      attachments,
      ctx,
    });
    if (result?.length) {
      return ApiResponse.ok({ messageID: result });
    }
    throw ApiResponse.serverError(new Error("unexpected empty result"));
  } catch (err) {
    ctx.logger.error(`error template to ${user.loginID}`, { error: err });
    throw err;
  }
}

export async function postTemplateToSupportPrivate(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  // Validate payload
  if (!request.requestBody) {
    throw ApiResponse.invalidRequest("You must pass the user in the request body");
  }

  const { template, cc, fields, attachments } = request.requestBody;

  try {
    const result = await EmailToUser.sendTemplate({
      user: null,
      fields,
      tplName: template,
      carbonCopy: cc,
      attachments,
      ctx,
    });

    if (result?.length) {
      return ApiResponse.ok({ messageID: result });
    }
  } catch (err) {
    ctx.logger.error("error template to customer support", { error: err });
    throw err;
  }
  return ApiResponse.invalidRequest("Failed to send email.");
}

export async function postSendMail(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
  // Validate payload
  if (!request.requestBody) {
    throw ApiResponse.invalidRequest("You must pass the user in the request body");
  }

  const { emails, template, cc, fields } = request.requestBody;

  if (!emails?.length || !Array.isArray(emails)) {
    throw ApiResponse.invalidParameter("`emails` string[]");
  }

  if (cc && (!cc.length || !Array.isArray(cc))) {
    throw ApiResponse.invalidParameter("`cc` string[]");
  }

  if (!template || !_.isString(template)) {
    throw ApiResponse.invalidParameter("template");
  }

  try {
    await EmailToUser.sendMail(emails, fields, template, cc, ctx);
    return ApiResponse.noContent();
  } catch (error) {
    ctx.logger.error(
      `error sending mail to ${emails.length} recipients`,
      { error, emails, template },
      error,
    );
    throw error;
  }
}

export async function processEmailsToSend(
  emailToSend: ISendMailParams,
  ctx: IContext,
): Promise<IApiResponse> {
  const { emails, template, fields } = emailToSend;

  if (!emails?.length || !Array.isArray(emails)) {
    throw ApiResponse.invalidParameter("`emails` string[]");
  }

  if (!template || !_.isString(template)) {
    throw ApiResponse.invalidParameter("template");
  }

  try {
    await EmailToUser.sendMail(emails, fields, template, [], ctx);
    return ApiResponse.noContent();
  } catch (error) {
    ctx.logger.error(
      `error sending mail to ${emails.length} recipients`,
      { error, emails, template },
      error,
    );
    throw error;
  }
}

export async function postCustomerSupportMail(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  if (!request.requestBody) {
    throw ApiResponse.invalidRequest("You must pass the mail object in the request body");
  }

  const {
    subject,
    htmlBody,
    userEmail,
    attachments,
    recipientEmail,
    permanentlyRemoveAttachments,
    feature,
    body,
  } = request.requestBody;

  if (!isValidEmail(userEmail)) {
    throw ApiResponse.invalidParameter("userEmail");
  }

  if (userEmail.toLocaleLowerCase() !== ctx.user.emailAddress.toLocaleLowerCase()) {
    throw ApiResponse.invalidRequest("User email doesn`t match");
  }

  if (!htmlBody) {
    throw ApiResponse.invalidParameter("htmlBody");
  }

  if (!subject) {
    throw ApiResponse.invalidParameter("subject");
  }

  await EmailToUser.postCustomerSupportMail({
    subject,
    htmlBody,
    body,
    userEmail,
    feature,
    attachments,
    recipientEmail,
    permanentlyRemoveAttachments,
    ctx,
  });
  return ApiResponse.noContent();
}

export async function postCardNotReceivedSupportMail(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  if (!request.requestBody) {
    throw ApiResponse.invalidRequest("You must pass the request body");
  }

  const { isAddressCorrect } = request.requestBody;
  const { ID: userID, orgID } = ctx.user;
  const isCardReissuanceEnabled = await ctx.params?.featureFlags?.getFlagValue(
    {
      organization: { key: orgID },
      user: { key: userID },
    },
    "release-card-reissuance-backend",
  );
  if (!isCardReissuanceEnabled) {
    ctx.logger.verbose(`Card reissuance is not enabled for this user: ${orgID}`);
    return ApiResponse.noContent();
  }

  if (isAddressCorrect === undefined) {
    throw ApiResponse.parameterRequired("isAddressCorrect");
  }
  const isAddressCorrectBool = Utils.asBool(isAddressCorrect);

  // const user = await Users.getByID_private(userID, ctx);
  const [user, org] = await Promise.all([
    Users.getByID_private(userID, ctx),
    Organizations.getOrganization(orgID, ctx),
  ]);

  if (!user || !org) {
    return ApiResponse.invalidRequest("User or Org does not exist.");
  }

  await EmailToUser.postCardNotReceivedMail({
    user,
    isAddressCorrect: isAddressCorrectBool,
    recipientEmail: "support@getcenter.com",
    ctx,
    orgName: org.name,
  });

  return ApiResponse.noContent();
}

export async function getUploadAttachmentUri(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  // @ts-expect-error TS2322
  const contentType: string = _.get(request, "queryParams.contenttype");
  if (!contentType) throw ApiResponse.parameterRequired("contenttype");

  let extension: string | undefined = undefined;
  if (contentType.includes("jpeg") || contentType.includes("jpg")) extension = "jpg";
  else if (contentType.includes("json")) extension = "json";
  else if (contentType.includes("pdf")) extension = "pdf";
  else if (contentType.includes("png")) extension = "png";
  else if (contentType.includes("gif")) extension = "gif";

  if (!extension) throw ApiResponse.invalidRequest("Unsupported content type.");
  const filePath = `${Utils.newID()}.${extension}`;

  const result = {
    fileID: filePath,
    URI: await getCsSignedAttachmentUrl(ctx, "putObject", filePath, contentType),
  };
  return ApiResponse.ok(result);
}

export async function postCardOrderingEmailPrivate(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  // Validate payload
  if (!request.requestBody) {
    throw ApiResponse.invalidRequest("You must pass the User in the request body");
  }

  const { user, link, status } = request.requestBody;
  if (!user) {
    throw ApiResponse.parameterRequired("user");
  }

  if (!link && status !== "complete") {
    throw ApiResponse.invalidParameter("link");
  }

  const failedFields = validateUserObject(user);

  if (failedFields.length) {
    throw ApiResponse.invalidRequest(
      `User object malformed: ${failedFields.join(", ")} props are required`,
    );
  }

  try {
    const result = await EmailToUser.sendCardOrderingEmail(user, link, status, ctx);

    if (result?.messageId) {
      return ApiResponse.ok({ messageID: result.messageId });
    }
    return ApiResponse.noContent();
  } catch (err) {
    ctx.logger.error(`error sending card ordering email to ${user.loginID}`, { error: err });
    throw err;
  }
}

export async function postLowCardBalanceEmailPrivate(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  // Validate payload
  if (!request.requestBody) {
    throw ApiResponse.invalidRequest("You must pass the User in the request body");
  }

  const { recipients, data, threshold, accountCode, accountName, orgName, orgID } =
    request.requestBody;
  if (!Array.isArray(recipients) || !recipients.length) {
    throw ApiResponse.parameterRequired("recipients");
  }

  if (!threshold || !_.isNumber(threshold)) {
    throw ApiResponse.invalidParameter("Threshold");
  }

  if (!data?.length) {
    throw ApiResponse.invalidParameter("Users list");
  }
  recipients.forEach((user) => {
    const failedFields = validateUserObject(user, ["ID", "firstName", "lastName", "emailAddress"]);

    if (failedFields.length) {
      throw ApiResponse.invalidRequest(
        `User object malformed: ${failedFields.join(", ")} props are required`,
      );
    }
  });

  const additionalData = {
    accountCode,
    accountName,
    threshold,
    orgName,
    orgID,
  };

  try {
    const result = await EmailToUser.sendLowCardBalanceEmail(recipients, data, additionalData, ctx);

    if (result?.length) {
      return ApiResponse.ok({ messageID: result });
    }
  } catch (err) {
    ctx.logger.error("error sending Low balance email", { error: err });
    throw err;
  }
  return ApiResponse.invalidRequest("Failed to send email.");
}

export async function postLowAccountBalanceEmailPrivate(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  // Validate payload
  if (!request.requestBody) {
    throw ApiResponse.invalidRequest("You must pass the User in the request body");
  }

  const { recipients, data, accountCode, accountName, orgName, orgID } = request.requestBody;
  if (!Array.isArray(recipients) || !recipients.length) {
    throw ApiResponse.parameterRequired("recipients");
  }

  if (
    !data ||
    !["isPrefunded", "currencyCode", "accountCode", "balance"].every(
      (p) => Object.prototype.hasOwnProperty.call(data, p) && !_.isNil(data[p]),
    )
  ) {
    throw ApiResponse.invalidParameter("Data");
  }
  recipients.forEach((user) => {
    const failedFields = validateUserObject(user, ["ID", "firstName", "lastName", "emailAddress"]);

    if (failedFields.length) {
      throw ApiResponse.invalidRequest(
        `User object malformed: ${failedFields.join(", ")} props are required`,
      );
    }
  });

  const additionalData = {
    accountCode,
    accountName,
    orgName,
    orgID,
  };

  try {
    const result = await EmailToUser.sendLowAccountBalanceEmail(
      recipients,
      data,
      additionalData,
      ctx,
    );

    if (result?.messageId) {
      return ApiResponse.ok({ messageID: result.messageId });
    }
  } catch (err) {
    ctx.logger.error("error sending Low balance email", { error: err });
    throw err;
  }
  return ApiResponse.invalidRequest("Failed to send email.");
}

export async function postReimbursementEmail(
  params: IReimbursementParams,
  ctx: IContext,
): Promise<IApiResponse> {
  if (!params.eventType) {
    throw ApiResponse.parameterRequired("eventType");
  }

  if (!params.notificationType) {
    throw ApiResponse.parameterRequired("notification type");
  }

  const isNotificationTypeValid = Object.values(NotificationType).includes(params.notificationType);

  if (!isNotificationTypeValid) {
    throw ApiResponse.invalidParameter("notificationType");
  }

  if (!params.accountCode) {
    throw ApiResponse.invalidParameter("accountCode");
  }

  const { recipients } = params;
  if (!Array.isArray(recipients) || !recipients.length) {
    throw ApiResponse.parameterRequired("recipients");
  }
  recipients.forEach((user) => {
    const failedFields = validateUserObject(user, ["ID", "firstName", "lastName", "emailAddress"]);
    if (failedFields.length) {
      throw ApiResponse.invalidRequest(
        `User object malformed: ${failedFields.join(", ")} props are required`,
      );
    }
  });
  try {
    await EmailToUser.sendReimbursementTemplate(params, ctx);
    return ApiResponse.noContent();
  } catch (err) {
    ctx.logger.error("error sending Reimbursement email", { error: err });
    throw err;
  }
}

export async function postReimbursementEmailPrivate(
  request: Api.IRequest,
  ctx: IContext,
): Promise<IApiResponse> {
  if (!request.requestBody) {
    throw ApiResponse.invalidRequest(
      "You must pass the reimbursement parameters in the request body",
    );
  }
  const params: IReimbursementParams = request.requestBody;
  return postReimbursementEmail(params, ctx);
}
