import { Binary, MongoNetworkTimeoutError, type Document } from "mongodb";

import { MongoErrorCodes, type ICollectionCreate, type ISortParams } from "./types";

// eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-var-requires
const { EJSON } = require("bson");

/**
 * Utility function to print out the `mongosh` commands to create a collection
 * by hand.
 */
export function mongoshCreateCollection(collection: ICollectionCreate) {
  console.log(`mongosh commands to create collection ${collection.name}:`);
  console.log();
  console.log(`db.createCollection('${collection.name}', ${JSON.stringify(collection.schema)});`);
  console.log();
  if (collection.indexes) {
    for (const indexSpec of collection.indexes) {
      console.log(
        `db.${collection.name}.createIndex(${JSON.stringify(indexSpec.columns)}, ${JSON.stringify(
          indexSpec.options,
        )});`,
      );
    }
  }
  console.log();
  if (collection.views) {
    for (const viewSpec of collection.views) {
      console.log(
        `db.createCollection('${viewSpec.name}', { viewOn: '${
          collection.name
        }', pipeline: ${JSON.stringify(viewSpec.pipeline)}});`,
      );
    }
  }
}

/**
 * Utility function to print out the `mongosh` commands to update the validator
 * of an existing collection by hand.
 */
export function mongoshUpdateCollectionValidator(collection: ICollectionCreate) {
  console.log(`mongosh command to update collection ${collection.name} validator:`);
  console.log();
  console.log(
    `db.runCommand(${JSON.stringify({
      collMod: collection.name,
      validator: collection.schema.validator,
      validationLevel: collection.schema.validationLevel,
      validationAction: collection.schema.validationAction,
    })})`,
  );
}

/**
 * Utility function to convert string params to an object for sorting in Mongo queries
 */
export function parseSortParams(str: string): ISortParams {
  if (!str) return {};
  const searchParams = str.split(";");
  const sortBy = {};

  for (const p of searchParams) {
    let property = p;
    let order = "asc"; // default
    if (p.includes("[")) {
      property = p.slice(0, Math.max(0, p.lastIndexOf("[")));
      order = p.slice(p.indexOf("[") + 1, p.lastIndexOf("]"));
      if (!["asc", "desc"].includes(order)) {
        throw new Error(`Sorting order is not supported for ${order} for the param ${property}`);
      }
    }
    if (property) sortBy[property] = order === "asc" ? 1 : -1;
  }

  return sortBy;
}

/**
 * Stringifies a MongoDB document (really, any key/value object) into a string that can be pasted
 * into Mongodb Compass. This is useful because certain things like javascript Date values are
 * converted tostrings with JSON.stringify, which then require additional manual work to convert
 * debug logs into usable queries.
 *
 * This currently uses EJSON.stringify, which is ok, and then performs some regular expression
 * matching to simplify some of the more common mongo shell function names for easier readability.
 */
export function stringifyMongo(query: Document, pretty = true): string {
  const response = EJSON.stringify(query);
  if (pretty) {
    return (
      response
        // UUID
        .replace(/\{"\$binary":\{"base64":"(.+?)","subType":"0?4"\}\}/g, (match, p1) => {
          const asHex = new Binary(Buffer.from(p1, "base64"), 4).toUUID();
          return `UUID("${asHex}")`;
        })
        // Date
        .replace(/\{"\$date":"(.+?)"\}/g, 'ISODate("$1")')
        // Regex
        .replace(
          /\{"\$regularExpression":\{"pattern":"(.+?)","options":"(.*?)"\}\}/g,
          (match, p1, p2) => `/${p1.replace("\\\\", "\\")}/${p2}`,
        )
    );
  }
  return response;
}

/**
 * Returns true if the specified error is any number of known transient problems that
 * are safe to retry from inside of a Utils.retry() loop.
 */
export function isRetryableMongoError(error: any): boolean {
  if (!error) return false;
  return Boolean(
    error.message == MongoErrorCodes.UpdateNotAcknowledged ||
      error.message == MongoErrorCodes.ConditionalUpdateFailed ||
      error instanceof MongoNetworkTimeoutError ||
      error.errorType == "MongoNetworkTimeoutError" ||
      (error.stack?.length && error.stack.includes("MongoNetworkTimeoutError")),
  );
}
