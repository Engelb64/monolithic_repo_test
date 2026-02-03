import type {
  CreateCollectionOptions,
  CreateIndexesOptions,
  DbOptions,
  Document,
  IndexSpecification,
  MongoClientOptions,
} from "mongodb";

/**
 * These are Center-defined fields added to the root of most of our MongoDB
 * documents.
 */
export const ProtectedFields = {
  /**
   * When not null, this field identifies that a document has bene soft-deleted
   * @see TSoftDeleteProps
   */
  DELETED: "_deleted",
  /**
   * Metadata about this document
   * @see TMetaProps
   */
  META: "_meta",
  /**
   * Used to store pre-calculated "query-only" fields that can reduce query-time
   * load on the collection and allow indexing and/or partialFilterExpression of
   * values that might not otherwise be feasible. For examples, see:
   *
   * - Booking: values added in Booking class projector
   * - DwollaTransfer: values added in transformer
   *
   * Any value can be stored in this property, and will depend on the specific
   * use cases of the collection and its queries. Values will usually be added
   * to this property in the transformer so they get added/updated with each
   * save. Use cases include:
   *
   * - String representation of the name of the day of the week for a date
   *   property, so it can be added to a fulltext index.
   * - Replace an expensive `$ifNull(prop1, prop1)` query-time check by
   *   pre-calculating the matching value ahead of time and allowing it to be
   *   added to an index.
   */
  SEARCH: "_search",
} as const;

export type TProtectedFields = (typeof ProtectedFields)[keyof typeof ProtectedFields];

/**
 * The shape of the value of a document's _deleted property.
 */
export type TSoftDeleteProps = {
  /** When the record was soft-deleted */
  dateTime: Date;
  /** A note about how/who/why the record was deleted */
  note: string;
};

/**
 * The shape of the value of a document's _meta property.
 */
export type TMetaProps = {
  /** alias/slot (for records specific to a developer slot) */
  alias?: string;
  /** Last changed time (for EventBus) in milliseconds since the unix epoch (e.g. `Date.now()`) */
  lastModified?: number;
  /* When true, notifies any trigger handlers for object updates to ignore this skip event */
  skip?: boolean;
};

/**
 * List of error codes that throw as `new CIDError(MongoErrorCodes.*)`
 */
export const MongoErrorCodes = {
  /**
   * The update response was not acknowledged by the server.
   */
  UpdateNotAcknowledged: "UpdateNotAcknowledged",
  /**
   * The sequence value resulted in a failed update (which can be retried).
   * This is similar to DynanoDB's ConditionalCheckFailedException.
   */
  ConditionalUpdateFailed: "ConditionalUpdateFailed",
  /**
   * The database record was newer than the specified changeStreamTime value.
   */
  OutdatedChangeStreamTime: "OutdatedChangeStreamTime",
} as const;

export type IMongoConfig = {
  defaultDatabase: string;
  privateEndpoint: string;
  clientOptions?: MongoClientOptions;
  logLevel?: "info" | "verbose";
  /** public endpoint for the prod database (for migration scripts) */
  standardEndpoint?: string;
};

export type IIndexCreate = {
  columns: IndexSpecification;
  options?: CreateIndexesOptions;
};

export type IViewCreate = {
  name: string;
  pipeline: Document[];
};

export type ICollectionCreate = {
  name: string;
  schema: CreateCollectionOptions;
  indexes?: IIndexCreate[];
  searchIndexes?: ISearchIndex[];
  views?: IViewCreate[];
};

export type IDatabaseCreate = {
  collections: ICollectionCreate[];
  name: string;
  options?: DbOptions;
};

export type ISearchIndex = {
  mappings: ISearchIndexMappings;
  name: string;
};

/**
 * @see https://www.mongodb.com/docs/atlas/atlas-search/create-index/
 */
export type ISearchIndexMappings = {
  dynamic: boolean;
  fields: object;
};

export type ISortParams = Record<string, 1 | -1>;

/**
 * Type that accepts deep keys of an object.
 * Unlike lodash or other tools that support deep paths,
 * handles arrays as single element, which is specific to MangoDB and GraphQL.
 *
 * E.g.:
 * type myFuncProps = MongoPaths<{a: { b: number, c: string}, d: { e: string }[], f: any }>
 * a | a.b | a.c | d | d.e | f
 */
export type MongoPaths<T> = T extends object
  ? {
      [K in keyof T & string]: `${K}${
        | ""
        | `.${T[K] extends (infer U)[] | undefined ? MongoPaths<U> : MongoPaths<T[K]>}`}`;
    }[keyof T & string]
  : never;
