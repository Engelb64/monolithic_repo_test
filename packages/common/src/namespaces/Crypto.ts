import * as crypto from "crypto";
import _ from "lodash";

import type { IContext } from "../interfaces/Types";

//TODO: These are temporary until we can come up with other values with more entropy.
const SALT = "E9AAA465D38043FB8A0D1E4232FB8542BF99334B695C4798A80817488FE01B20";
const IV = "0EAEB2E61B1D";

// cache these for perf
// NOTE:
// We MUST clear a specific key after a failed decrypt because future values are different for the same key.
// This is different than described in the documentation.
const passwordKeyCache: Record<string, Buffer> = {};

function keyFromPasswordCache(password: string, salt: Buffer): Buffer {
  let key = passwordKeyCache[password];
  if (!key) {
    // derive key: 32 byte key length - in assumption the masterkey is a cryptographic and NOT a password there is no need for
    // a large number of iterations. It may can replaced by HKDF
    key = crypto.pbkdf2Sync(password, salt, 2145, 32, "sha512");
    passwordKeyCache[password] = key;
  }
  return key;
}

export function encryptAES256_GCM(text: string, password: string): string {
  //Using pure random values breaks the client's ability to find values that have been cached.
  //So we need to use values that are more deterministic, and yet user-specific, so they have
  //enough entropy.
  //let salt = crypto.randomBytes(64);
  //let iv = crypto.randomBytes(12);

  //A user ID is 24 bytes long. We can't really use it for the salt or IV.
  const salt = Buffer.from(SALT); //Two UUIDs, minus the hyphens, is 64 bytes.
  const iv = Buffer.from(IV); //5th part of a UUID is 12 bytes.

  const key = keyFromPasswordCache(password, salt);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([salt, iv, tag, encrypted]).toString("base64");
}

export function decryptAES256_GCM(value: string, password: string) {
  const data = Buffer.from(value, "base64");
  const salt = data.slice(0, 64);
  const iv = data.slice(64, 76);
  const tag = data.slice(76, 92);
  const text = data.slice(92);

  // derive key using; 32 byte key length
  const key = keyFromPasswordCache(password, salt);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  // eslint-disable-next-line @typescript-eslint/restrict-plus-operands
  return decipher.update(text) + decipher.final("utf8");
}

/*
 * Unused. Keep for posterity.

export function encryptAES256_CTR(text: string, password: string) {
  const cipher = crypto.createCipher("aes-256-ctr", password);
  let crypted = cipher.update(text, "utf8", "hex");
  crypted += cipher.final("hex");
  return crypted;
}

export function decryptAES256_CTR(text: string, password: string) {
  const decipher = crypto.createDecipher("aes-256-ctr", Buffer.from(password));
  let dec = decipher.update(text, "hex", "utf8");
  dec += decipher.final("utf8");
  return dec;
}

*/

/**
 * Currently unused. Referenced but commented out in packages/service/src/classes/LambdaApi.ts
function getCryptoMode(ctx: IContext, done: any) {
  //TODO: EUR-3892: After the initial cutover to AES 256 GCM, enable these lines of code,
  //and remove the rest of the code block.
  const cryptoMode = "AES256GCM";
  ctx.logger.verbose(`Using ${cryptoMode} for field protection.`);
  return done(null, cryptoMode);
  /*
		//Default to AES 256 CTR for now, since that's what's running in production.
		let cryptoMode = "AES256CTR";
		try {
			S3UtilsV2.readJSONFile(ctx, ctx.config.buckets.config, "field-protection-crypto.json", (err, result) => {
				if (err) {
					//File doesn't exist, or permission error. Default to AES 256 CTR mode.
					ctx.logger.warn("Failed to load temporary crypto settings file. Field protection will use AES 256 CTR.", err);
					ctx.loger.info("Config Settings", ctx.config);
					cryptoMode = "AES256CTR";
				} else {
					//Get the value from the result.
					cryptoMode = _.get(result, "cryptoMode", "AES256CTR");
				}
			});
		} catch (e) {
			//File doesn't exist, or permission error. Default to AES 256 CTR mode.
			ctx.logger.warn("Failed to load temporary crypto settings file. Field protection will use AES 256 CTR.", e);
			cryptoMode = "AES256CTR";
		}

		ctx.logger.info(`Using ${cryptoMode} for field protection.`);
		return done(null, cryptoMode);
  * /
}
*/

function isProtectableField(resourcePath: string, propertyPath: string, key: string): boolean {
  //Ignore values in headers and requestContext for now. API Gateway passes some and we need to ignore them.
  if (propertyPath.startsWith("headers")) return false;
  //if (propertyPath.startsWith("requestContext")) return false;

  //		let fullPath = `${resourcePath}.${propertyPath}`;

  //TODO: Create a Jira to optimize this. I hate having the service rule hard-coded.
  //It's just taking too much time.
  if (resourcePath === "/budgetperiods") {
    return key === "orgid";
  }

  // don't encrypt i2c Card Program ID
  if (resourcePath.startsWith("/cardprograms") && key === "ID") {
    return false;
  }

  // don't decrypt most of the proxy fields when passed in artificially
  if (resourcePath.startsWith("/debug/i2c/request")) {
    // only the memberId is protected
    return key === "MemberId";
  }

  // don't decrypt i2c fields when passed in artificially
  if (resourcePath.startsWith("/processorgateway/notification")) {
    // no protected fields
    return false;
  }

  // decrypt org instance Card Program ID (avoid the programID specialProperty)
  if (resourcePath.startsWith("/cards") && key === "programID") {
    return true;
  }

  // encrypt all user role resources (orgID, costCenterID, etc)
  const userResourcePaths = ["/users", "/users/{userID}", "/organizations/{organizationID}/users"];
  if (
    userResourcePaths.includes(resourcePath) && // all of these end in this string
    /roles.resources.resource$/.test(propertyPath)
  ) {
    return true;
  }

  // encrypt transactionID's in reminder notifications: resourcePath /notifications propertyPath: meta.transactions.1
  if (resourcePath.startsWith("/notifications") && propertyPath.startsWith("meta.transactions")) {
    return true;
  }

  //If the property is nested, then look for a rule for it.
  let found = _.get(specialProperties, propertyPath) as boolean;
  if (found !== undefined) return found;

  //If the path isn't excluded yet, then see if the field should be.
  found = _.get(specialProperties, key) as boolean;
  if (found !== undefined) return found;

  //All non-excluded ID fields should be protected.
  if (key.toLowerCase().endsWith("id")) return true;

  //Its a normal field and doesn't need to be protected.
  return false;
}

export function protect(resourcePath: string, o: any, ctx: IContext) {
  const userID = _.get(ctx, "user.ID");
  if (!userID) throw new Error("No user passed to protect() function.");

  const obj = _.cloneDeep(o);
  protectFields(resourcePath, null, obj, ctx.user.ID);
  return obj;
}

// eslint-disable-next-line max-params
function protectFields(
  resourcePath: string,
  parentPath: string | null,
  o: any,
  encryptionKey: string,
) {
  if (_.isArray(o)) {
    _.each(o, (entry) => {
      protectFields(resourcePath, parentPath, entry, encryptionKey);
    });
  } else {
    for (const key in o) {
      const propertyPath = parentPath ? `${parentPath}.${key}` : key;

      if (typeof o[key] === "string") {
        if (isProtectableField(resourcePath, propertyPath, key)) {
          const unprotectedValue = o[key];
          o[key] = protectValue(unprotectedValue, encryptionKey);
        }
      } else if (_.isArray(o[key])) {
        if (isProtectableField(resourcePath, propertyPath, key)) {
          o[key] = protectArrayValues(o[key], encryptionKey);
        } else {
          //Go deeper...
          protectFields(resourcePath, propertyPath, o[key], encryptionKey);
        }
      } else {
        protectFields(resourcePath, propertyPath, o[key], encryptionKey);
      }
    }
  }
}

function protectArrayValues(o: string[], encryptionKey: string) {
  const result: string[] = [];

  for (const element of o) {
    const unprotectedValue = element ?? "";
    const protectedValue = protectValue(unprotectedValue, encryptionKey);
    result.push(protectedValue);
  }

  return result;
}

export function protectValue(unprotectedValue: string, password: string) {
  //The ciphertext will be a base64-encoded, encrypted string.
  //We need to make sure the cyphertext safe to pass in a URL.
  const base64EncryptedValue = encryptAES256_GCM(unprotectedValue, password);
  const protectedValue = base64EncryptedValue
    .replace(/\//g, "_")
    .replace(/\+/g, ".")
    .replace(/=/g, "-");
  return protectedValue;
}

function unprotectMultiValue(protectedValues: string, encryptionKey: string) {
  //This is special logic for the costcenterids query param on GET /allowances.
  //Protected IDs passed in as a CSV. Who thought of this? ;-)
  const values = protectedValues.split(",");

  let results = "";
  _.forEach(values, (value) => {
    if (results) results += ",";
    results += unprotectValue(value, encryptionKey);
  });

  return results;
}

export function unprotect(resourcePath: string, o: any, ctx: IContext) {
  const userID = _.get(ctx, "user.ID");
  if (!userID) throw new Error("No user passed to unprotect() function.");

  const obj = _.cloneDeep(o);
  try {
    unprotectFields(resourcePath, null, obj, userID, ctx);
  } catch {
    ctx.logger.error(`decrypt failed with ${userID} - resetting cached key`);
    // cached key is now invalid - future decryption with this key will fail
    delete passwordKeyCache[userID];
    return null;
  }
  return obj;
}

// eslint-disable-next-line max-params
function unprotectFields(
  resourcePath: string,
  parentPath: string | null,
  o: any,
  encryptionKey: string,
  ctx: IContext,
) {
  if (_.isArray(o)) {
    _.each(o, (entry) => {
      unprotectFields(resourcePath, parentPath, entry, encryptionKey, ctx);
    });
  } else {
    for (const key in o) {
      const propertyPath = parentPath ? `${parentPath}.${key}` : key;

      if (typeof o[key] === "string") {
        if (isProtectableField(resourcePath, propertyPath, key)) {
          const protectedValue = o[key];

          try {
            o[key] = protectedValue.includes(",")
              ? unprotectMultiValue(protectedValue, encryptionKey)
              : unprotectValue(protectedValue, encryptionKey);
          } catch (e) {
            ctx.logger.error(`Failed to unprotect field ${propertyPath}`, e);
            throw new Error(`Failed to unprotect field ${propertyPath}`);
          }
        }
      } else if (typeof o[key] === "object") {
        unprotectFields(resourcePath, propertyPath, o[key], encryptionKey, ctx);
      }
    }
  }
}

export function unprotectValue(protectedValue: string, password: string) {
  //The protected value will arrive as a URL-safe, base64-encoded, encrypted string.
  //Convert the URL-safe string back to a normal base64-encoded string, and then decrypt it.
  const decodedValue = protectedValue.replace(/_/g, "/").replace(/\./g, "+").replace(/-/g, "=");
  const unprotectedValue = decryptAES256_GCM(decodedValue, password);
  return unprotectedValue;
}

const specialProperties = {
  children: true,
  loginid: false,
  loginID: false,
  programID: false, //i2c programID
  employeeID: false, //Employee ID for Concur integration
  stakeholderID: false, //i2c stakeholderID
  cardReferenceID: false, // don't encrypt cardReferenceID - it's an i2c value needed for Concur
  masterFundingAccountReferenceID: false, // MFA cardReferenceID from i2c
  offset: true,
  transID: false, //i2c transaction ID from VISA network
  costcenterids: true,
  cardids: true,
  externalID: false, // costcenter external ID
  deviceID: false,
  "context.principalID": false,
  "context.requestID": false,
  "pathParams.requestID": true,
  "period.ID": false,
  "body.period.ID": false,
  "queryParams.accounts": true,
  "queryParams.orgid": true,
  "users.FM": true,
  "users.SP": true,
  replacementFor: true,
};
