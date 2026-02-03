import type { SecretsManager } from "aws-sdk";

import type { IContext } from "../interfaces/Types";
import { createSecretsManager } from "./AWSUtils";
import { wait } from "./Utils";

const SECRET_SETTLE_WAIT_ATTEMPTS = 4;
const SECRET_SETTLE_WAIT_INTERVAL = 250;

export class SecretsUtils {
  private _secretsManager?: SecretsManager;
  private _options?: SecretsManager.ClientConfiguration;

  constructor(ctx?: IContext, options?: SecretsManager.ClientConfiguration) {
    this._options = options;
    if (ctx) this.setCtx(ctx);
  }

  setCtx(ctx: IContext) {
    this._secretsManager = createSecretsManager(ctx, this._options);
  }

  get secretsManager(): SecretsManager {
    return this._secretsManager!;
  }

  async get<T>(ctx: IContext, key: string): Promise<T | null> {
    try {
      const secret = await this.secretsManager.getSecretValue({ SecretId: key }).promise();
      return secret.SecretString ? (JSON.parse(secret.SecretString) as T) : null;
    } catch (err: any) {
      if (err.code === "InvalidRequestException") {
        ctx.logger.warn("Unable to retrieve secret because it is marked for deletion.");
        return null;
      } else if (err.code === "ResourceNotFoundException") {
        ctx.logger.warn("Unable to retrieve secret because it could not be found.");
        return null;
      } else {
        throw err;
      }
    }
  }

  async save(ctx: IContext, key: string, description: string, value: any): Promise<void> {
    try {
      const result = await this.secretsManager.describeSecret({ SecretId: key }).promise();
      if (result.DeletedDate) await this.secretsManager.restoreSecret({ SecretId: key }).promise();
      await this.secretsManager
        .updateSecret({
          SecretId: key,
          Description: description,
          SecretString: JSON.stringify(value),
        })
        .promise();
    } catch (err: any) {
      if (err.statusCode === 400 && err.code === "ResourceNotFoundException") {
        await this.secretsManager
          .createSecret({
            Name: key,
            Description: description,
            SecretString: JSON.stringify(value),
          })
          .promise();
      } else {
        throw err;
      }
    }

    for (let i = 0; i < SECRET_SETTLE_WAIT_ATTEMPTS; i++) {
      const secret = await this.secretsManager.getSecretValue({ SecretId: key }).promise();

      if (JSON.stringify(value) === secret.SecretString) {
        break;
      } else {
        ctx.logger.warn("Secret from Secrets Manager does not contain new value yet.");
        await wait(SECRET_SETTLE_WAIT_INTERVAL);
        continue;
      }
    }
  }

  async delete(ctx: IContext, key: string): Promise<void> {
    await this.secretsManager.deleteSecret({ SecretId: key, RecoveryWindowInDays: 7 }).promise();
  }
}
