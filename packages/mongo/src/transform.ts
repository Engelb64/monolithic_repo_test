import _ from "lodash";
import type { Binary, Document, Filter } from "mongodb";
import { from as toMUUID, type MUUID as MongoUUID } from "uuid-mongodb";

import type { IContext } from "@core/common";

import { ProtectedFields } from "./types";

export const NO_ORG_KEY = "_collection does not use ComplexMUUID with orgID";

/**
 * A type to represent our complex primary key types (ID, ID+orgID, or even more complex variants).
 */
export type ComplexMUUID = MongoUUID | { [key: string]: MongoUUID | string | ComplexMUUID };

/**
 * Convert binary MongoUUID back into a string (so we don't have to include uuid-mongodb in services)
 */
export function fromMongoUUID(id: string | Binary): string {
  return toMUUID(id).toString();
}

/**
 * Convert a string uuid into a binary MongoUUID.
 *
 * Wraps MUUID.from in a function for better stack traces.
 */
export function toMongoUUID(id: string | Binary): MongoUUID {
  try {
    return toMUUID(id);
  } catch (err) {
    // This error happens a lot during debugging and it's really
    // helpful to know *which* UUID is invalid.
    if (err instanceof Error && err.message.includes("Invalid UUID")) {
      err.message = `Invalid UUID: ${String(id)}`;
    }
    throw err;
  }
}

/** Convert a date/string/number into a date for mongodb */
export function toDate(date: Date | string | number | undefined): Date | undefined | null {
  return date ? new Date(date) : date === undefined ? undefined : null;
}

/** Convert a Date from mongodb back into an ISO string */
export function fromDate(date: Date | undefined): string | undefined | null {
  return date ? new Date(date).toISOString() : date === undefined ? undefined : null;
}

/** Helper function to generate a ComplexMUUID from id and optional orgID  */
export function transformToMongoID(id: string, orgID?: string): ComplexMUUID {
  return orgID ? { ID: toMongoUUID(id), orgID: toMongoUUID(orgID) } : toMongoUUID(id);
}

/** Helper function to revert a ComplexMUUID back into ID and optional orgID */
export function revertToStringID(id: Binary | object): [string, string | undefined] {
  return [
    // @ts-expect-error this should check the type
    id?.ID ? fromMongoUUID(id.ID) : fromMongoUUID(id as Binary),
    // @ts-expect-error this should check the type
    id?.orgID ? fromMongoUUID(id.orgID) : undefined,
  ];
}

/**
 * FIXME: We'll need a way to figure out whether we're dealing with a
 * 	  	  ComplexMUUID or a string ID, specifically for `find()` type
 *        calls, but also updates, etc.
 */
export type IMongoTransformer<T> = {
  /**
   * Injects default filters (e.g. `_id.orgID`) into a query filter.
   */
  addDefaultFilters: (filter: Filter<Document>, includeDeleted?: boolean) => void;

  /**
   * Callback signature used to convert a document loaded from mongodb into
   * the format that will be returned to the caller.
   */
  fromMongoDoc(doc: Document | null): T | null;

  /**
   * Return a mongodb _id property for a given id (if orgID is needed, the
   * transformer will handle it internally). This is also used for operations
   * where we may not have a complete document for `toMongoDoc` (or for
   * findByID where we only have the ID).
   */
  getMongoID(id: string | ComplexMUUID): ComplexMUUID;

  /**
   * Property name of the primary key (usually 'ID')
   */
  primaryKey: string;

  /**
   * Callback signature used to convert an incoming document to the format
   * that will be stored in mongodb.
   */
  toMongoDoc(obj: Partial<T>): Document;

  /**
   * Default orgID of the transformer, if it has one
   */
  orgID?: string;
};

export class DefaultTransformer<T extends Document = Document> implements IMongoTransformer<T> {
  constructor(
    protected ctx: IContext,
    /** string name of the primary key, usually 'ID' */
    public primaryKey = "ID",
    /**
     * orgID used to generate ComplexMUUID keys (if not available ctx.user.orgID)
     * If collection uses a simple id, pass NO_ORG_KEY or use `NoOrgDefaultTransformer`
     */
    public orgID?: string,
  ) {
    if (!primaryKey) {
      throw new Error("primaryKey must be provided");
    }
    if (orgID === NO_ORG_KEY) {
      this.orgID = undefined;
    } else if (orgID) {
      // Don't allow mismatched context orgIDs
      if (!!ctx.user?.orgID && ctx.user?.orgID !== orgID) {
        throw new Error(`provided orgID ${orgID} does not match context orgID ${ctx.user?.orgID}`);
      }
    } else if (ctx.user?.orgID) {
      this.orgID = ctx.user?.orgID;
    }
  }

  public addDefaultFilters(filter: Filter<Document>, includeDeleted = false): void {
    if (this.orgID) {
      const orgID = toMongoUUID(this.orgID);
      if (!!filter["_id.orgID"] && filter["_id.orgID"] !== orgID) {
        throw new Error(
          `conflicting filter on _id.orgID, ${fromMongoUUID(
            filter["_id.orgID"],
          )} != ${fromMongoUUID(orgID)}`,
        );
      }
      filter["_id.orgID"] = orgID;
    }
    // This isn't a comprehensive way to do this (we might still miss things
    // embedded in $and, $or, etc) but is enough for most use cases. Callers
    // who want to ensure this doesn't interfere with complex queries can just
    // pass in includeDeleted=true.
    if (
      !includeDeleted &&
      !_.has(filter, ProtectedFields.DELETED) &&
      !_.has(filter, `${ProtectedFields.DELETED}.dateTime`)
    ) {
      filter[ProtectedFields.DELETED] = null;
    }
  }

  public getMongoID(id: string | ComplexMUUID): ComplexMUUID {
    if (typeof id !== "string") {
      // no-op
      return id;
    }
    // Transform the data for storage
    return transformToMongoID(id, this.orgID);
  }

  public toMongoDoc(obj: Partial<T>): Document {
    if (!obj[this.primaryKey]) {
      throw new Error(`missing primary key ${this.primaryKey} in document`);
    }

    // Don't allow mismatched orgIDs
    if (!!this.orgID && !!obj.orgID && this.orgID !== obj.orgID) {
      throw new Error(`transformer orgID ${this.orgID} does not match document orgID ${obj.orgID}`);
    }

    // Transform the data for storage.
    const doc: Document = {
      ...obj,
      _id: this.getMongoID(obj[this.primaryKey]!),
    };
    delete doc[this.primaryKey];
    if (this.orgID !== NO_ORG_KEY) {
      delete doc.orgID;
    }

    return doc;
  }

  public fromMongoDoc(doc: Document | null): T | null {
    if (_.isEmpty(doc)) {
      // just return null if mongo gave us an empty document (e.g. not found)
      return null;
    }

    const [pkey, orgID] = revertToStringID(doc._id);
    const obj: Document = { ...doc, [this.primaryKey]: pkey };
    delete obj._id;

    if (orgID) {
      if (!!this.orgID && this.orgID !== orgID) {
        throw new Error(`transformer orgID ${this.orgID} does not match document orgID ${orgID}`);
      }
      obj.orgID = orgID;
    }

    return obj as T;
  }
}

/**
 * Wrapper around DefaultTransformer for collections that use a simple MongoUUID
 * for ID values instead of ComplexMUUID.
 */
export class NoOrgDefaultTransformer<T extends Document = Document> extends DefaultTransformer<T> {
  constructor(ctx: IContext, primaryKey = "ID") {
    super(ctx, primaryKey, NO_ORG_KEY);
  }
}

/**
 * A transformer that doesn't transform. This should only be used for data migrations.
 */
export class NullTransformer implements IMongoTransformer<Document> {
  constructor(
    private ctx: IContext,
    public primaryKey = "_id",
    public orgID?: string,
  ) {
    this.orgID = undefined;
  }

  // eslint-disable-next-line @typescript-eslint/no-empty-function
  public addDefaultFilters(_filter: Filter<Document>, _includeDeleted?: boolean): void {}

  public getMongoID(id: string | ComplexMUUID): ComplexMUUID {
    // Force this to ComplexMUUID because this null transformer should never
    // be given a string as an id. Or if it is, we expect that same value
    // to be written right back.
    return id as ComplexMUUID;
  }

  public toMongoDoc(obj: Partial<Document>): Document {
    return obj;
  }

  public fromMongoDoc(doc: Document | null): Document | null {
    return doc;
  }
}

export { type MUUID as MongoUUID } from "uuid-mongodb";
