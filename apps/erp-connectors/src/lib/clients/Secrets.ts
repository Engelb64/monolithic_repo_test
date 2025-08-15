import assert from "assert";
import type { SecretsManager } from "aws-sdk";

import { CIDError, wait, type IContext } from "@core/common";

import type { IAccessToken } from "../connectors/base/IAccessToken";

const SECRET_SETTLE_WAIT_ATTEMPTS = 4;
const SECRET_SETTLE_WAIT_INTERVAL = 250;

type SaveInput = {
  description: string;
  key: string;
  value: Record<string, unknown>;
};

type SaveAccessTokenInput = {
  description: string;
  key: string;
  newToken: IAccessToken;
};

const deleteSecret = async (key: string, ctx: IContext): Promise<void> => {
  // @ts-expect-error TS18048
  const sm: SecretsManager = new ctx.params.SecretsManager({ region: ctx.config.region });
  try {
    await sm.deleteSecret({ SecretId: key, RecoveryWindowInDays: 7 }).promise();
  } catch (error) {
    // @ts-expect-error TS18046
    if (error.code === "ResourceNotFoundException") {
      ctx.logger.warn(`Unable to delete secret because key ${key} could not be found.`);
    } else {
      throw error;
    }
  }
};

const get = async (key: string, ctx: IContext) => {
  try {
    ctx.logger.verbose(`Retrieving token for key ${key}.`);

    // @ts-expect-error TS18048
    const sm: SecretsManager = new ctx.params.SecretsManager({ region: ctx.config.region });
    const secret = await sm.getSecretValue({ SecretId: key }).promise();
    if (!secret.SecretString) throw new Error("SecretString is missing from secret.");
    const token = JSON.parse(secret.SecretString);

    ctx.logger.verbose(`Token for key ${key} retrieved successfully.`);

    return token;
  } catch (err) {
    let missingSecret = false;
    if (
      // @ts-expect-error TS18046
      err.message ===
      "You can't perform this operation on the secret because it was marked for deletion."
    ) {
      ctx.logger.error("Unable to retrieve secret because it is marked for deletion.");
      missingSecret = true;
      // @ts-expect-error TS18046
    } else if (err.code === "ResourceNotFoundException") {
      ctx.logger.error("Unable to retrieve secret because it could not be found.");
      missingSecret = true;
    }
    throw new CIDError(`Error retrieving secret for key ${key}`, {
      cause: err,
      details: { missingSecret },
    });
  }
};

const save = async (ctx: IContext, { key, description, value }: SaveInput): Promise<void> => {
  assert(key, "Missing key.");
  assert(description, "Missing description.");
  assert(value, "Missing value.");

  let newValue = value?.access_token;
  if (!newValue) newValue = value?.password;

  // @ts-expect-error TS18048
  const sm: SecretsManager = new ctx.params.SecretsManager({ region: ctx.config.region });

  try {
    const result = await sm.describeSecret({ SecretId: key }).promise();
    if (result.DeletedDate) await sm.restoreSecret({ SecretId: key }).promise();
    await sm
      .updateSecret({
        SecretId: key,
        Description: description,
        SecretString: JSON.stringify(value),
      })
      .promise();
    ctx.logger.verbose(`Token updated with key ${key}.`);
  } catch (err) {
    // @ts-expect-error TS18046
    if (err.statusCode === 400 && err.code === "ResourceNotFoundException") {
      await sm
        .createSecret({
          Name: key,
          Description: description,
          SecretString: JSON.stringify(value),
        })
        .promise();
      ctx.logger.verbose(`Token created with key ${key}.`);

      await wait(SECRET_SETTLE_WAIT_INTERVAL);
    } else {
      throw err;
    }
  }

  ctx.logger.verbose("Waiting for credentials to be strongly consistent...");
  for (let i = 0; i < SECRET_SETTLE_WAIT_ATTEMPTS; i++) {
    const secret = await sm.getSecretValue({ SecretId: key }).promise();
    if (!secret.SecretString) throw new Error("SecretString is missing from secret.");
    const secretJSON = JSON.parse(secret.SecretString);

    //
    //TODO: Change code to check for settles credentials.
    //

    let storedValue = secretJSON?.access_token;
    if (!storedValue) storedValue = secretJSON?.password;
    if (!storedValue) {
      ctx.logger.warn("Secret from Secrets Manager does not contain new value yet.", storedValue);
      await wait(SECRET_SETTLE_WAIT_INTERVAL);
      continue;
    }

    if (storedValue === newValue) {
      ctx.logger.verbose("Credentials are consistent.");
      break;
    }

    ctx.logger.verbose("Credentials are not consistent yet. Waiting...");
    await wait(SECRET_SETTLE_WAIT_INTERVAL);
  }
};

const saveAccessToken = async (
  ctx: IContext,
  { key, description, newToken }: SaveAccessTokenInput,
): Promise<void> => {
  assert(key, "Missing key.");
  assert(description, "Missing description.");
  assert(newToken, "Missing newToken.");
  assert(newToken.access_token, "Value for newToken is missing access_token property.");

  await save(ctx, {
    key,
    description,
    value: newToken,
  });
};

export default {
  delete: deleteSecret,
  get,
  save,
  saveAccessToken,
};
