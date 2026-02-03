import fs from "fs";
import _ from "lodash";
import minimist from "minimist";

import {
  isAxiosError,
  type AxiosError,
  type AxiosRequestConfig,
  type AxiosResponse,
} from "@core/common";

import { Cards as _Cards } from "./Cards";
import { CostCenters as _CostCenters } from "./CostCenters";
import { EventBus as _EventBus } from "./EventBus";
import { Expenses as _Expenses } from "./Expenses";
import { Flags as _FL } from "./Flags";
import { GeneralLedger as _GL } from "./GeneralLedger";
import { HTTPRequest as _HTTPRequest } from "./HTTPRequest";
import { MasterFundingAccount as _MasterFundingAccount } from "./MasterFundingAccount";
import { Merchants as _Merchants } from "./Merchants";
import { Notifications as _Notifications } from "./Notifications";
import { Organizations as _Organizations } from "./Organizations";
import { Users as _Users } from "./Users";

export * from "./Types";
export * from "./Expect";
export * from "./FeatureFlags";
export * from "./LocalDynamoDBHelper";
export * from "./MockSQSClient";
export * from "./Utils";
export * from "./VitestUtils";
export { TestCredentials, authTestUser, getAuthToken } from "./Credentials";

export * as Mocks from "./Mocks";

export * as DynamoSchemas from "./DynamoSchemas";

//Export the command line arguments in a more friendly format (--argname).
export const argv = minimist(process.argv.slice(2));

export const Cards = _Cards;
export type Cards = _Cards;

export const CostCenters = _CostCenters;
export type CostCenters = _CostCenters;

export const EventBus = _EventBus;
export type EventBus = _EventBus;

export const Expenses = _Expenses;
export type Expenses = _Expenses;

export const Flags = _FL;
export type Flags = _FL;

export const GeneralLedger = _GL;
export type GeneralLedger = _GL;

export const HTTPRequest = _HTTPRequest;
export type HTTPRequest = _HTTPRequest;

export const Merchants = _Merchants;
export type Merchants = _Merchants;

export const Notifications = _Notifications;
export type Notifications = _Notifications;

export const MasterFundingAccount = _MasterFundingAccount;
export type MasterFundingAccount = _MasterFundingAccount;

export const Organizations = _Organizations;
export type Organizations = _Organizations;

export const Users = _Users;
export type Users = _Users;

/** @deprecated replace this with a new mockable version of Config */
export function loadConfig() {
  let path = argv.config as string;

  if (!path) {
    // default to local
    console.log("looking for local override");
    path = "./config/centerid.json.local";
    if (fs.existsSync(path)) return loadJSONFile(path);

    console.log();
    console.log("ERROR: No configuration file specified. Use --config {full path to config file}.");
    console.log();
    // eslint-disable-next-line unicorn/no-process-exit
    process.exit(1);
  }

  if (fs.existsSync(path)) return loadJSONFile(path);

  console.log();

  console.log(`ERROR: No configuration file exists at ${argv.config}`);
  console.log();
  // eslint-disable-next-line unicorn/no-process-exit
  process.exit(1);
}

export function loadFile(path: string) {
  return fs.readFileSync(path, "utf8");
}

export function loadJSONFile(path: string) {
  const contents = loadFile(path);
  return JSON.parse(contents);
}

/** @deprecated delete this function */
export function log(message: string, meta?: unknown) {
  if (!argv.showlogs) return;

  console.log(message);

  if (meta) {
    if (_.isObject(meta)) console.log(JSON.stringify(meta, null, 4));
    else console.log(meta);
  }
}

/** @deprecated Anything calling this should be moved into center-SDK or a named method for the specific API */
export async function callAPI<T = any>(
  environment: string,
  accessToken: string,
  options: AxiosRequestConfig & {
    dryRun?: boolean;
  },
): Promise<AxiosResponse<T>> {
  if (!options.headers) {
    options.headers = {};
  }

  if (accessToken) {
    options.headers.Authorization = `Bearer ${accessToken}`;
  }

  if (options.dryRun) {
    options.headers["X-DryRun"] = true;
  }

  const request = new HTTPRequest(environment);
  const response = await request.sendRequest(options);
  return response as AxiosResponse<T>;
}

export const checkError = (error: unknown): error is AxiosError => {
  return isAxiosError(error);
};
