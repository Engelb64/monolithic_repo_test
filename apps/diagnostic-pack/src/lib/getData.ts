import { decodeEmailPathParam, type Api, type IContext } from "@core/common";
import { ApiResponse } from "@core/service";

import { Ducktective, type IParams } from "./classes";

type IQueryParams = {
  end?: number;
  expand?: string;
  logs?: string;
  policies?: string;
  services?: string;
  start?: number;
  status?: string;
  timeframe?: string;
};

function extractExpandList(string?: string): string[] {
  const allowed = new Set([
    "user",
    "org",
    "cards",
    "events",
    "policy",
    "expenses",
    "rules",
    "fields",
    "forms",
  ]);

  if (string) {
    return string
      .split(",")
      .map((item) => item.trim())
      .filter((item) => allowed.has(item));
  }

  return [];
}

export function getParams(queryParams: IQueryParams): IParams {
  const { logs, start, end, timeframe, services, status, expand } = queryParams;
  const withLogs = !!logs;
  let startTime: number | undefined = start;
  let endTime: number | undefined = end;
  let servicesList: string[] | undefined;
  let statusCode: number = Number.parseInt(status ?? "");
  const expandList: string[] = extractExpandList(expand);

  if (!statusCode || statusCode < 200 || statusCode > 510) {
    statusCode = 500; // fallback to default
  }

  if (typeof timeframe === "string" && Number.parseInt(timeframe)) {
    const allowedUnits = {
      m: 1000 * 60,
      h: 1000 * 60 * 60,
      d: 1000 * 60 * 60 * 24,
    };
    const time = Number.parseInt(timeframe);
    let unit = timeframe.at(-1);
    if (!unit || !Object.keys(allowedUnits).includes(unit)) {
      unit = "h";
    }

    endTime = Date.now();
    startTime = Date.now() - time * allowedUnits[unit];
  }

  if (services) {
    servicesList = services.split(",").map((item) => item.trim());
  }

  return { withLogs, startTime, endTime, servicesList, statusCode, expandList };
}

export async function byLogin(request: Api.IRequest, ctx: IContext) {
  const loginID = decodeEmailPathParam(request.pathParams?.loginID);
  if (!loginID) {
    return ApiResponse.parameterRequired("loginID");
  }

  const params: IParams = getParams(request.queryParams as IQueryParams);
  const ducktective = new Ducktective(ctx.logger);
  try {
    const result = await ducktective.getDataByUserLogin(loginID, params);
    return ApiResponse.ok(result);
  } catch (e) {
    return {
      // @ts-expect-error TS18046
      statusCode: e.status || 500,
      // @ts-expect-error TS18046
      body: e.message || e,
    };
  }
}

export async function byExpense(request: Api.IRequest, ctx: IContext) {
  const expenseID = request.pathParams?.expenseID;
  if (!expenseID) {
    return ApiResponse.parameterRequired("expenseID");
  }

  const params: IParams = getParams(request.queryParams as IQueryParams);
  const ducktective = new Ducktective(ctx.logger);
  try {
    const result = await ducktective.getDataByExpenseID(expenseID, params);
    return ApiResponse.ok(result);
  } catch (e) {
    return {
      // @ts-expect-error TS18046
      statusCode: e.status || 500,
      // @ts-expect-error TS18046
      body: e.message || e,
    };
  }
}
