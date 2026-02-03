import _ from "lodash";

import type {
  ExpenseStatusType,
  IExpense,
  IUserCommunicationPreferences,
  NotificationRecipient,
} from "@core/center-sdk";
import {
  EmailStatus,
  Utils,
  type IContext,
  type ILambdaServiceRequest,
  type IPaginatedResponse,
  type IUser,
} from "@core/common";

import { serviceAPIs } from "../consts";
import { EmailSender } from "./EmailSender";
import { LambdaRequest } from "./LambdaRequest";

// lazy init
let domainsToIgnore: string[];

export type ISMTPConfig = {
  // address we send from
  fromEmailAddress: string;
  host: string;
  password: string;
  serviceName: string;
  ssl: boolean;
  user: string;
  // support@app.getcenter.com
  forwardEmailAddress?: string;
  // true to redirect support responses to forwardEmailAddress - should only be true for one environment
  forwardResponses?: boolean;
  port?: number;
  supportEmailAddress?: string;
  supportPhone?: string;
};

// cache this
let smtpConfig: ISMTPConfig | undefined = undefined;

const { COMMUNICATION_PREFERENCES, EXPENSES, USERS } = serviceAPIs;

export const initializeEmailTransporter = EmailSender.createTransport;

export const getSMTPConfig = async (ctx): Promise<ISMTPConfig> => {
  if (ctx.params.IsUnitTest || !smtpConfig) {
    ctx.logger.verbose(`Getting SMTP config for environment ${ctx.env}`);
    smtpConfig = await ctx.queryConfig("smtp.json");
  }
  return smtpConfig!;
};

export const areNotificationsDisabled = async (
  ctx: IContext,
  { orgID, user }: { user: NotificationRecipient; orgID?: never } | { orgID: string; user?: never },
): Promise<boolean> => {
  return (
    (await ctx.params!.featureFlags!.getFlagValue(
      user
        ? {
            organization: { key: user.orgID },
            user: { key: user.ID, email: user.emailAddress || user.loginID },
          }
        : {
            organization: { key: orgID },
          },
      "kill-switch-disable-notifications",
    )) ?? false
  );
};

export const queryConstructor = (params) => {
  let queryString = "";
  const queryParam = [];
  const buildQueryString = (val, key) => {
    // @ts-expect-error TS2345
    if (val !== null && val !== undefined) queryParam.push({ [key]: val });
  };
  _.forEach(params, buildQueryString);
  if (queryParam.length > 0) {
    const qParams = queryParam.map((param, idx) => {
      // @ts-expect-error TS2769
      const [property] = Object.keys(queryParam[idx]);
      // @ts-expect-error TS18048
      const q = `${property.toLowerCase()}=${encodeURIComponent(queryParam[idx][property])}`;

      if (idx > 0) return `&${q}`;
      return q;
    });
    queryString = `?${qParams.join("")}`;
  }
  return queryString;
};

export const transformArrToObj = <T extends Record<string, any> = Record<string, any>>(
  itemsArr: T[],
  key: keyof T = "ID",
) => {
  const obj: Record<string, T> = {};
  for (const item of itemsArr) {
    obj[item[key]] = item;
  }
  return obj;
};

export const constructTemplate = (string, vars, transformFuncs = {}) => {
  if (!string || !vars) {
    return "";
  }
  let hasNonStringElement = false;
  const re = /\$\{(.+?)\}/g; // Finds all template variables to replace (eg: ${var})
  const varsInString = string.match(re).map((v) => v.slice(2, -1)); // Array of keys to loop through
  let constructedString = string;
  const labelElements = string.split(/(\${\b})|(\b)/);

  // Process all keys in string template
  for (const key of varsInString) {
    const val = vars[key];
    const element = transformFuncs[key] ? transformFuncs[key](val, vars) : val;
    let elementIdx = labelElements.indexOf(key);
    if (elementIdx > 0 && labelElements[elementIdx - 1] === "${") elementIdx = -1;
    if (_.isString(element) && !hasNonStringElement) {
      const placeholder = "${" + key + "}";
      constructedString = constructedString.replace(placeholder, element);
    } else {
      hasNonStringElement = true;
    }
    if (elementIdx >= 0) labelElements[elementIdx] = element;
  }
  // Returns either a string or series of nodes
  return hasNonStringElement
    ? // For string elements, we strip out [${}] chars
      labelElements.map((e) => (_.isString(e) ? e.replace("${", "").replace("}", "") : e))
    : constructedString;
};

export const getPaginatedCollection = async <T>(
  ctx,
  apiCall,
  queryParams: ILambdaServiceRequest["queryParams"] = {},
  path = "",
  // eslint-disable-next-line max-params
) => {
  let items: T[] = [];
  let page = 0;
  for (;;) {
    // Get the next page of expenses...
    const response = await LambdaRequest.call<IPaginatedResponse<T>>(
      ctx,
      apiCall,
      queryParams,
      path,
    );

    // If !length, we're done here.
    if (!response?.items?.length) break;
    page++;
    // Add the expenses to the results.
    items = [...items, ...response.items];
    // If we've reached the last page then break.
    if (response.pagination.pages === page) {
      break;
    }
    // Continue fetching from the next offset...
    queryParams.offset = response.pagination.offset;
  }
  return items;
};

export const getUsers = async (ctx, params = {}): Promise<Record<string, IUser>> => {
  ctx.logger.verbose("Getting users for emails…");
  const userItems = await getPaginatedCollection<IUser>(ctx, USERS, { limit: 500, ...params });
  return transformArrToObj(userItems);
};

export const getCommPrefs = async (
  ctx,
  params = {},
): Promise<Record<string, IUserCommunicationPreferences>> => {
  ctx.logger.verbose("Getting comm prefs…");
  const commPrefsItems = await getPaginatedCollection<IUserCommunicationPreferences>(
    ctx,
    COMMUNICATION_PREFERENCES,
    {
      limit: 500,
      ...params,
    },
  );
  return transformArrToObj(commPrefsItems, "userID");
};

/**
 * get communication preferences
 * @param ctx
 * @param user
 * @returns null if no override is found
 */
export const getUserCommPref = async (ctx, user) => {
  ctx.logger.verbose(`Getting user ${user.ID} comm prefs`, { user });
  const request = Utils.getLambdaServiceRequest(
    COMMUNICATION_PREFERENCES,
    3,
    0,
    "GET",
    "/v3.0/{userID}",
    ctx,
  );
  request.checkOrg = true; // force receiver to use our provided orgid
  request.pathParams = { userID: user.ID };
  request.queryParams = { orgid: user.orgID };

  try {
    return await request.send();
  } catch (ex) {
    // it's entirely ok to not have a communication preferences override.
    // @ts-expect-error TS18046
    if (ex.statusCode == 404) {
      return null;
    }
    throw ex;
  }
};

export type GetExpensesParams = {
  filter?: string;
  orgid?: string;
  status?: ExpenseStatusType | `${ExpenseStatusType},${ExpenseStatusType}`;
};

export const getExpenses = async (ctx: IContext, params: GetExpensesParams = {}) => {
  ctx.logger.verbose("Getting expenses…", { params });
  return getPaginatedCollection<IExpense>(
    ctx,
    EXPENSES,
    { limit: 500, view: "reminders", ...params },
    "/private",
  );
};

export async function isTestEmail(ctx: IContext, emailAddress: string): Promise<boolean> {
  if (!domainsToIgnore) {
    ctx.logger.verbose("getting domainsToIgnore config");
    domainsToIgnore = await ctx.queryConfig<string[]>("emails/domains-to-ignore.json");
  }

  for (const suffix of domainsToIgnore) {
    if (emailAddress.endsWith(suffix)) {
      return true;
    }
  }

  return false;
}

/**
 * Send email with retry to handle throttling
 * @param ctx
 * @param transporter
 * @param emailAddress
 * @param email
 * @param retryCount
 * @param rawResults If true, returns the raw results instead of boolean success/fail.
 */
export const sendWithRetry = async (
  ctx: IContext,
  transporter: any,
  emailAddress: string,
  email: any,
  retryCount: number,
  rawResults?: boolean,
  // eslint-disable-next-line max-params
): Promise<any> => {
  ctx.logger.verbose("Emailing user: ", { emailAddress });
  if (await isTestEmail(ctx, emailAddress)) {
    ctx.logger.verbose(`Test email for ${emailAddress}`, { email });
    const testResult = { messageId: "skipped-test-address" };
    return rawResults ? testResult : true;
  }

  let retry = retryCount;
  let lastError: unknown = undefined;
  let result: any = undefined;
  while (retry > 0) {
    try {
      result = await transporter.sendMail(email);
      // Return either raw results, or true for success
      return rawResults ? result : true;
    } catch (err) {
      lastError = err;
      const errMessage = _.get(err, "message", "");
      if (errMessage.toLowerCase().includes("throttl")) {
        ctx.logger.warn("retry send due to SES throttling", { errMessage });
      } else {
        ctx.logger.error("Failed to send", { error: err });
      }
      retry--;

      // self-throttle
      await Utils.wait(500);
    }
  }

  if (retry < 1) {
    ctx.logger.error("retries exhausted - abandoning email", { email });
  }

  // Everything at this point should be a failure.
  if (rawResults) {
    throw lastError;
  }
  return false;
};

export const isAllowedToReceiveEmail = async (
  ctx: IContext,
  user: NotificationRecipient,
): Promise<boolean> => {
  if (user.loginDecommissioned) {
    return false;
  }
  if (await areNotificationsDisabled(ctx, { user })) {
    return false;
  }
  // allow anything but 'undeliverable'
  return user.emailStatus !== EmailStatus.undeliverable;
};

export const getCsSignedAttachmentUrl = async (
  ctx: IContext,
  operation: string,
  filePath: string,
  contentType?: string,
  // eslint-disable-next-line max-params
) => {
  // @ts-expect-error TS18048
  return await ctx.params.s3UtilsV2.getSignedUrl(
    // @ts-expect-error TS18048
    ctx.config.buckets.emails,
    operation,
    `cid-cs-emails/attachments/${filePath}`,
    contentType,
  );
};

export const getRecipientsList = (list: NotificationRecipient[]) => {
  if (!list || list.length === 0) return "";
  return list
    .filter((user) => user?.emailAddress)
    .map((user) => `${user.firstName} ${user.lastName} <${user.emailAddress}>`);
};

export const currencyFormat = (value) =>
  (value / 100).toFixed(2).replace(/\d(?=(\d{3})+\.)/g, "$&,");

export const getBaseUrl = (env) => {
  const prefix = env === "prod" ? "my" : env;
  return `https://${prefix}.app-center.com`;
};
