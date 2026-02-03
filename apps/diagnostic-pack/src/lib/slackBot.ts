import { parse, stringify } from "querystring";

import { HttpClient, RoleCode, Utils, type Api, type IContext } from "@core/common";
import { ApiResponse } from "@core/service";

import { Ducktective, type IParams } from "./classes";
import { getParams } from "./getData";
import helpText from "./helpText";

type GetDataInput = {
  parts: string[];
  channel?: string;
  responseUrl?: string;
  user?: string;
};

async function invokeSelf(ctx: IContext, data: unknown) {
  ctx.user.roles = [RoleCode.CR];
  ctx.user.hasRole = () => true;

  const request = Utils.getLambdaServiceRequest(
    "diagnostic-pack",
    3,
    0,
    "POST",
    "/v3.0/processSlackRequest",
    ctx,
  );

  request.body = data;

  await request.send();

  ctx.logger.verbose("Sent response to Slack");
}

function showHelp(): ApiResponse {
  return new ApiResponse(
    200,
    {
      response_type: "ephemeral",
      text: helpText,
    },
    false,
    {
      "Content-Type": "application/json",
    },
  );
}

async function getData(
  ctx: IContext,
  { parts, responseUrl, channel, user }: GetDataInput,
): Promise<ApiResponse> {
  const id = parts.shift() ?? "";
  const data: Record<string, unknown> = {};

  const emailValidator = new RegExp(/^[\w-+.]+@([\w-]+\.)+[\w-]{2,}$/i);
  const uuidValidator = new RegExp(
    /^[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/i,
  );

  for (const part of parts) {
    const [key, value] = part.split("=");

    if (key) {
      data[key] = value || true;
    }
  }

  let payload: Record<string, unknown> | undefined;
  let ackResponse: string;

  if (emailValidator.test(id)) {
    ackResponse = `Searching for user ${id}...`;
    payload = { loginID: id };
  } else if (uuidValidator.test(id)) {
    ackResponse = `Searching for expense ${id}...`;
    payload = { expenseID: id };
  } else {
    ackResponse = `Unknown entity: ${id}`;
  }

  data.expand = data.expand || data.exp || "";

  data.logs = data.logs || data.log;
  if (data.logs && typeof data.logs === "string") {
    data.services = data.logs;
    data.logs = true;
  }

  data.policies = data.policies || data.pol;
  if (data.policies === true) {
    data.policies = "rules,fields,forms";
  }

  data.timeframe = data.timeframe || data.time;
  if (!data.timeframe || typeof data.timeframe !== "string") {
    data.timeframe = "12h";
  }

  data.status = data.status || data.stat;
  if (!data.status || typeof data.status !== "string") {
    data.status = "500";
  }

  const params: IParams = getParams(data);

  if (payload) {
    await invokeSelf(ctx, { ...payload, responseUrl, params, channel, user });
    await Utils.wait(50);
  }

  return new ApiResponse(
    200,
    {
      response_type: "ephemeral",
      text: ackResponse,
    },
    false,
    {
      "Content-Type": "application/json",
    },
  );
}

export async function processRequest(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
  const reqData = parse(request.requestBody);
  const { token, text, response_url, channel_id, user_id } = reqData;
  const expectedToken = process.env.CID_SLACK_AUTH_TOKEN || "7L7fJXivAM00tgUJQSpkFHcz";

  if (token !== expectedToken) {
    return ApiResponse.forbidden();
  }

  if (text && typeof text !== "string") {
    return ApiResponse.invalidRequest("Text must be a string if provided.");
  }

  if (response_url && typeof response_url !== "string") {
    return ApiResponse.invalidRequest("Response URL must be a string if provided.");
  }

  if (channel_id && typeof channel_id !== "string") {
    return ApiResponse.invalidRequest("Channel ID must be a string if provided.");
  }

  if (user_id && typeof user_id !== "string") {
    return ApiResponse.invalidRequest("User ID must be a string if provided.");
  }

  ctx.logger.verbose(`Got ${text} message from Slack`);

  const parts = text?.replace(/\s+/g, " ").trim().split(" ") ?? [];
  const command = parts && Array.isArray(parts) ? parts.shift() : "help";

  if (command === "help" || command === "list" || command === "h" || command === "l") {
    return showHelp();
  }

  if (command === "fetch" || command === "get" || command === "f" || command === "g") {
    return getData(ctx, {
      parts,
      responseUrl: response_url,
      channel: channel_id,
      user: user_id,
    });
  }

  return new ApiResponse(
    200,
    {
      response_type: "ephemeral",
      text: `What do you mean by "${command}"?`,
    },
    false,
    {
      "Content-Type": "application/json",
    },
  );
}

export async function respondToBot(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
  const { loginID, expenseID, responseUrl, params, channel, user } = request.requestBody;
  ctx.logger.verbose("Processing slack command with params:", { loginID, expenseID, params });

  const duck = new Ducktective(ctx.logger);
  let result;
  try {
    if (loginID) {
      result = await duck.getDataByUserLogin(loginID, params);
    } else if (expenseID) {
      result = await duck.getDataByExpenseID(expenseID, params);
    }
  } catch (error) {
    ctx.logger.error("Error on getting data", { error });
  }

  if (!result) {
    const data = {
      text: `Cannot get ${loginID || expenseID}.`,
      response_type: "ephemeral",
    };

    const httpClient = new HttpClient();
    await httpClient.post(responseUrl, data);

    return ApiResponse.noContent();
  }

  const data = JSON.stringify(result, null, "  ");

  const message = {
    token:
      process.env.CID_SLACK_BOT_TOKEN || "xoxb-6805537207-1630585441075-oYbHassa3ecM4nadOezatn9P",
    channels: channel,
    content: data,
    initial_comment: `<@${user}> here's data on ${loginID || expenseID}`,
    title: `Data on ${loginID || expenseID}`,
    filename: `${loginID || expenseID}.json`,
  };

  const headers = {
    "Content-Type": "application/x-www-form-urlencoded",
  };

  ctx.logger.verbose("Trying to upload additional data with params:", data);

  const httpClient = new HttpClient();

  try {
    await httpClient.post("https://slack.com/api/files.upload", stringify(message), { headers });
  } catch (err) {
    ctx.logger.error("Error occurred while uploading additional data.", err);

    const payload = {
      text: "Unable to load additional data for your request",
      response_type: "ephemeral",
    };

    await httpClient.post(responseUrl, payload);
  }

  return ApiResponse.noContent();
}
