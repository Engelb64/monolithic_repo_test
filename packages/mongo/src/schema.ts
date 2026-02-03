import _ from "lodash";
import type { CreateIndexesOptions, Document, IndexSpecification } from "mongodb";

import type { IIndexCreate } from "./index";

/**
 * Slightly more specific than just a mongo Document.
 */
type IBsonType = {
  bsonType: string | string[];
} & Document;

/**
 * Values used for json-schema validationLevel
 * @see https://www.mongodb.com/docs/manual/core/schema-validation/specify-validation-level/#std-label-schema-specify-validation-level
 */
export const validationLevel = {
  strict: "strict",
  moderate: "moderate",
  off: "off",
} as const;

/**
 * Values used for json-schema validationAction
 * @see https://www.mongodb.com/docs/manual/core/schema-validation/handle-invalid-documents/
 */
export const validationAction = {
  error: "error",
  warn: "warn",
} as const;

/**
 * Values used to sort index data.
 * @see https://docs.mongodb.com/manual/core/index-compound/#sort-order
 */
export const sort = {
  ASC: 1,
  DESC: -1,
} as const;

/**
 * "primitive" BSON types
 * @see https://docs.mongodb.com/manual/reference/bson-types/
 */

/** Shorthand wrapper around multiple() that allows a schema entry to also support null values */
export const nullable = <T extends IBsonType>(type: T): T => multiple(type, bson.null);

export const bson = {
  /*
   * nested types
   */
  array: { bsonType: "array" },
  object: { bsonType: "object" },
  /*
   * standard types
   */
  binData: { bsonType: "binData" },
  bool: { bsonType: "bool" },
  date: { bsonType: "date" },
  javascript: { bsonType: "javascript" },
  maxKey: { bsonType: "maxKey" },
  minKey: { bsonType: "minKey" },
  null: { bsonType: "null" },
  objectId: { bsonType: "objectId" },
  regex: { bsonType: "regex" },
  string: { bsonType: "string" },
  timestamp: { bsonType: "timestamp" },

  /*
   * Numeric types.  Javascript often mis-transforms numeric types, so
   * please use `number` instead of one of the more specific types, as
   * it is an alias for integer, decimal, double, and/or long
   */
  number: { bsonType: "number" },
  decimal: { bsonType: "decimal" },
  double: { bsonType: "double" },
  int: { bsonType: "int" },
  long: { bsonType: "long" },
} as const;

/**
 * UUID in a format compatible with `transform.MongoUUID`
 */
export const uuid = bson.binData;

/**
 * Per-record meta data. This is used for compatibility with records that
 * used to use the DynamoDB EventBus, but may change over time to support
 * other use cases.
 * TODO: more documentation, better understanding of what the fields are for
 * TODO: typescript interface for this data so we know what it looks like
 */
export const entityMeta: IBsonType = {
  ...bson.object,
  additionalProperties: false,
  properties: {
    alias: bson.string,
    timestamp: bson.date,
    eventType: bson.string,
    lastModified: bson.number,
    data: {
      ...bson.object,
      additionalProperties: true,
    },
    skip: nullable(bson.bool),
  },
} as const;

/**
 * Schema for _id properties are complex keys containing an orgID and record ID.
 * Note that this only works keys with Center-generated UUID values. Use
 * `complexStringKey` for things like `userID` that must remain strings.
 * @see transform.ts
 */
export const entityKey: IBsonType = {
  ...bson.object,
  additionalProperties: false,
  properties: {
    orgID: uuid,
    ID: uuid,
  },
} as const;

/**
 * Used to refer to an entity in different collection with an `entityKey` `_id`.
 */
export const entityReference: IBsonType = {
  ...bson.object,
  additionalProperties: false,
  properties: {
    ID: entityKey,
    name: bson.string,
  },
} as const;

/**
 * Variation on `complexKey` with a string ID. E.g., for userID values
 * (from Auth0) that are in a format not compatible with work with uuid-mongodb
 * encoding.
 * @see transform.ts
 */
export const entityKeyString: IBsonType = {
  ...bson.object,
  additionalProperties: false,
  properties: {
    orgID: uuid,
    ID: bson.string,
  },
} as const;

/**
 * Used to refer to an entity in different collection with an
 * `entityKeyString` `_id`.
 */
export const entityReferenceString: IBsonType = {
  ...bson.object,
  additionalProperties: false,
  properties: {
    ID: entityKeyString,
    name: bson.string,
  },
} as const;

/**
 * Shorthand to create an index specification
 *
 * @param name Index name
 * @param columns Columns to index
 */
export function index(
  name: string,
  columns: IndexSpecification,
  options?: Omit<CreateIndexesOptions, "name">,
): IIndexCreate {
  return {
    columns,
    options: {
      ...options,
      name,
    },
  };
}

/** Allows specifying multiple bson types (e.g. string and number) */
export function multiple<T extends IBsonType>(type: T, ...additionalTypes: IBsonType[]): T {
  const merged: string[] = _.isString(type.bsonType) ? [type.bsonType] : type.bsonType;
  additionalTypes.forEach((additionalType) => {
    if (_.isString(additionalType.bsonType)) {
      merged.push(additionalType.bsonType);
    } else if (_.isArray(additionalType.bsonType)) {
      merged.push(...additionalType.bsonType);
    }
  });
  const updated = _.cloneDeep(type); // don't modify the original
  updated.bsonType = _.uniq(merged);
  return updated;
}
