import { SecretsManager } from "aws-sdk";

import { TMCName, type IOrganization } from "@core/center-sdk";
import { autoBind, Config, type IContext, type IUser, type IUserEventData } from "@core/common";
import type { ILogger } from "@core/logger";

import type { CreateUserResponse, UpdateUserResponse } from ".";
import { SpotnanaTMC } from "../internal";

const clientTokenConfigKey = "travel/tmc-client-token";

/** keyed by tmcName */
type TClientTokenConfig = Record<string, { timestamp: number; token: string }>;

export abstract class BaseTMC {
  abstract readonly tmcName: TMCName; // to be set directly in the subclass

  protected readonly ctx: IContext;
  protected readonly secretsManager: SecretsManager;
  protected readonly logger: ILogger;
  protected readonly org: IOrganization;
  protected baseURL!: string;

  constructor(ctx: IContext, org: IOrganization, secretsManager?: SecretsManager) {
    this.secretsManager = secretsManager || new SecretsManager({ region: ctx.config?.region });
    this.ctx = ctx;
    this.logger = ctx.logger;
    this.org = org;

    autoBind(this);
  }

  static createTMCClient(
    ctx: IContext,
    name: TMCName,
    org: IOrganization,
    secretsManager?: SecretsManager,
  ) {
    switch (name) {
      case TMCName.spotnana: {
        return new SpotnanaTMC(ctx, org, secretsManager);
      }
      default: {
        throw new Error("TMC is not implemented yet");
      }
    }
  }

  abstract createUser(userObject: IUser): Promise<CreateUserResponse>;

  abstract updateUser(userUpdates: IUserEventData, userObject: IUser): Promise<UpdateUserResponse>;

  abstract deleteUser(userID: string): Promise<any>;

  protected async getCachedAuthToken(timeoutInSeconds?: number): Promise<string | undefined> {
    const tokenList = await this.ctx.queryConfig<TClientTokenConfig>(clientTokenConfigKey);
    const tmcToken = tokenList[this.tmcName];
    if (tmcToken?.token) {
      if (tmcToken.timestamp && timeoutInSeconds && timeoutInSeconds > 0) {
        const delta = Date.now() / 1000 - tmcToken.timestamp;
        if (delta > timeoutInSeconds) {
          return undefined;
        }
      }
      return tmcToken.token;
    }
    return undefined;
  }

  protected async cacheAuthToken(token: string): Promise<void> {
    const tokenList = await this.ctx.queryConfig<TClientTokenConfig>(clientTokenConfigKey);
    tokenList[this.tmcName] = {
      token,
      timestamp: Math.round(Date.now() / 1000),
    };
    await Config.put({ ctx: this.ctx, data: tokenList, key: clientTokenConfigKey });
  }
}
