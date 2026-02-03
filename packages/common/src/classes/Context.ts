import * as uuid from "uuid"; // don't want to depend on Utils

import { AccessChecker, PermissionKinds, type Permission } from "@core/access-checker";
import { CenterLogger, type ILogger } from "@core/logger";

import type { IConfig } from "../interfaces/Config";
import type { ICallingClient, IContext, IDependencies } from "../interfaces/Types";
import type { IUser } from "../interfaces/User";
import Config, { type ConfigRecord } from "./Config";
import { RoleCode } from "./Roles";
import { User } from "./User";

export class Context implements IContext {
  public accountID?: string;
  public config: IConfig;
  public env: string;
  public logger: ILogger;
  public params: IDependencies;
  public service: string;
  public requestID?: string;
  public alias?: string;
  public forwardedFor?: string[];
  public client?: ICallingClient;

  public dryRun?: boolean;
  public debug?: boolean;
  private _user: IUser = {
    orgID: "synthetic",
    loginID: "synthetic@auto.domain",
    firstName: "synthesized",
    lastName: "user",
    emailAddress: "synthetic@auto.domain",
    ID: "synthetic-user-id",
    cards: [],
    roles: [RoleCode.CR], // default user is CR for inter-service calls
    hasToggle: () => true,
    hasRole: () => true,
    highestRole: () => RoleCode.CR,
  };

  private _calledBy: string[] = [];

  // eslint-disable-next-line max-params
  constructor(
    user?: IUser,
    logger?: ILogger,
    config?: IConfig,
    dependencies?: IDependencies,
    requestID?: string,
    client?: ICallingClient,
  ) {
    this.env = process.env.TSID_ENVIRONMENT || "dev";
    this.params = dependencies || {};
    this.requestID = requestID || uuid.v4();
    this.service = "";

    this.logger = logger || new CenterLogger("default", "0.0.0");
    this.logger.set("env", this.env);
    this.logger.set("requestid", this.requestID);

    this.config = config || {
      region: "us-west-2",
    };

    if (user) {
      this._user = new User(user);
    }

    if (client) {
      this.client = client;
    }

    // We could enable this but it increases execution time for no current
    // benefit. We can restore it if we determine there is a real need, but
    // the performance impact is significant enough to warrant leaving the
    // commented-out code here along with this warning.
    // autoBind(this);
  }

  public get user(): IUser {
    return this._user;
  }

  public set user(user: IUser) {
    this._user = new User(user);
  }

  public set calledBy(calledBy: string[]) {
    this._calledBy = calledBy || [];
    if (this._calledBy.length && this._calledBy.includes(this.service)) {
      this.logger.warn("Possible request loop");
    }
  }

  public get calledBy(): string[] {
    return this._calledBy;
  }

  /** Returns the configuration for the specified key **/
  public async queryConfig<T = ConfigRecord>(key: NonNullable<string>): Promise<T> {
    return await Config.get<T>(this, key);
  }

  public mergeParams(newParams?: IDependencies): Context {
    if (newParams) {
      for (const [paramName, paramValue] of Object.entries(newParams)) {
        this.params[paramName as string] = paramValue as unknown;
      }
      // We can't just call setContext on the few new params in the loop above because
      // some dependencies check into each other (esp. IsUnitTest) and will throw errors
      // when setting context if the full context isn't copied over.
      setContextOnParams(this);
    }
    return this;
  }

  public callerHasAdminAccess(serviceName?: string): boolean {
    const requiredAccess = {
      roles: [RoleCode.FM],
      permissions: [`${serviceName || this.service}.${PermissionKinds.edit}` as Permission],
    };
    return AccessChecker.callerHasAccess(this.user, requiredAccess);
  }
}

// eslint-disable-next-line max-params
export function getCtx(
  user?: IUser,
  logger?: ILogger,
  config?: IConfig,
  dependencies?: IDependencies,
  requestID?: string,
  client?: ICallingClient,
): IContext {
  const ctx = new Context(user, logger, config, dependencies, requestID, client);
  return setContextOnParams(ctx);
}

/**
 * Helper function to ensure setCtx gets called on any appropriate ctx.params values.
 */
export function setContextOnParams(ctx: IContext): IContext {
  if (ctx?.params) {
    for (const dependency of Object.values(ctx.params)) {
      setParamContext(ctx, dependency);
    }
  }
  return ctx;
}

/**
 * "private" helper function to set the ctx value on a single context param.
 */
function setParamContext(ctx: IContext, dependency: unknown) {
  if (!dependency) {
    return;
  }
  const typedDep = dependency as { setCtx: (ctx: IContext) => void };
  if (typeof typedDep.setCtx === "function") {
    typedDep.setCtx(ctx);
  }
}
