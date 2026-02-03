import _ from "lodash";
import type {
  AggregateOptions,
  AggregationCursor,
  ClientSession,
  Collection,
  CountDocumentsOptions,
  DeleteResult,
  Document,
  Filter,
  FindCursor,
  FindOptions,
  OptionalId,
  TransactionOptions,
  UpdateFilter,
  UpdateOptions,
  UpdateResult,
  WithTransactionCallback,
} from "mongodb";

import { CIDError, type IContext } from "@core/common";

import type { MongoInstance } from "./instance";
import { addMetaObject } from "./meta";
import type { ComplexMUUID, IMongoTransformer } from "./transform";
import {
  MongoErrorCodes,
  ProtectedFields,
  type TProtectedFields,
  type TSoftDeleteProps,
} from "./types";

/**
 * Unified location for checking update results and throwing our standard error messages.
 */
function checkForUpdateErrors(
  response: UpdateResult,
  { changeStreamTime, useSequence }: { changeStreamTime?: number; useSequence?: boolean } = {},
) {
  if (!response.acknowledged) {
    throw new CIDError(MongoErrorCodes.UpdateNotAcknowledged);
  }
  // No errors if we got any matches/updates
  if (response.matchedCount || response.modifiedCount || response.upsertedCount) {
    return;
  }
  if (useSequence) {
    throw new CIDError(MongoErrorCodes.ConditionalUpdateFailed);
  }
  if (changeStreamTime) {
    throw new CIDError(MongoErrorCodes.OutdatedChangeStreamTime);
  }
}

export class MongoWrapper<DT = Document> {
  /**
   * Used to keep track of the expected preferPrimary value so we can re-connect
   * to the collection if the instance has switched to preferPrimary.
   */
  private _preferPrimary: boolean;

  private _collection: Collection | undefined = undefined;

  // eslint-disable-next-line max-params
  constructor(
    protected ctx: IContext,
    protected instance: MongoInstance,
    // allow direct access to the collection and transformer for more advanced find(), update(), etc.
    private collectionName: string,
    public transform: IMongoTransformer<DT>,
  ) {
    this._preferPrimary = instance.isPrimaryPreferred();
  }

  /** Lazy loader for the collection that optionally switches to preferPrimary=true */
  public async getCollection({ preferPrimary }: { preferPrimary?: true } = {}) {
    // Ensures this wrapper is switched to prefer the primary instance
    // if requested or its instance was changed via another wrapper.
    // This ensures consistency in queries that share an instance.
    if (!this._preferPrimary && (preferPrimary || this.instance.isPrimaryPreferred())) {
      this.preferPrimary();
    }
    if (!this._collection) {
      this._collection = await this.instance.getCollection(this.collectionName);
    }
    return this._collection;
  }

  /**
   * Switches the connection to preferPrimary if it was previously not set, or if the instance
   * itself is not set.
   *
   * Be careful using this. Causal consistency is ensured through other means, so there are
   * very few reasons why you would actually need to force a connection to the primary node.
   */
  public preferPrimary(): this {
    if (!this._preferPrimary || !this.instance.isPrimaryPreferred()) {
      this.instance.preferPrimary();
      this._preferPrimary = true;
      // Un-cache the collection so will be reloaded on the primary instance if we need it again.
      this._collection = undefined;
    }
    return this;
  }

  /**
   * Start a MongoDB transaction.
   * @See https://www.mongodb.com/docs/manual/core/transactions/
   */
  public async startSession(): Promise<ClientSession> {
    return await this.instance.startSession();
  }

  /**
   * Wrapper around MongoDB session.withTransaction so you don't have to remember to
   * call endSession.
   * @See https://www.mongodb.com/docs/manual/core/transactions/
   */
  public async withTransaction<T = any>(
    fn: WithTransactionCallback<T>,
    options?: TransactionOptions,
  ): Promise<T> {
    return await this.instance.withTransaction<T>(fn, options);
  }

  /**
   * Returns a cursor with access to documents based on filter and options.
   *
   * @param filter - The filter predicate. If unspecified, then all documents in the collection will match the predicate.
   * @param options - Optional settings for the command.
   * @param includeDeleted - Also include soft-deleted records
   *
   * @example
   * ```js
   * // Get all documents
   * const allDocs = (await wrapper.find)({}).toArray();
   * // Get 5 document after 10 first documents with status "active"
   * const activeDocuments = await (wrapper.find({ status: 'active' }, { skip: 10, limit: 5 })).toArray();
   * // Get all documents with name containing word "Apple".
   * // $search operations requires text index.
   * const appleCursor = await wrapper.find({ $text: { $search: "Apple" } });
   * ```
   */
  public async find(
    filter: Filter<Document>,
    options?: FindOptions<Document>,
    { includeDeleted = false }: { includeDeleted?: boolean } = {},
  ): Promise<FindCursor<DT>> {
    this.transform.addDefaultFilters(filter, includeDeleted);

    const findOptions = MongoWrapper.excludeProtectedFields(
      options,
      includeDeleted ? [ProtectedFields.DELETED] : [],
    );

    const collection = await this.getCollection();
    // eslint-disable-next-line unicorn/no-array-method-this-argument
    const cursor = collection.find<Document>(filter, findOptions);
    const mappedCursor = cursor.map((doc: Document): DT => {
      const transformed = this.transform.fromMongoDoc(doc);
      return transformed!;
    });

    return mappedCursor;
  }

  /**
   * Wrapper around find() that converts results to an array before returning.
   *
   * @param filter - The filter predicate. If unspecified, then all documents in the collection will match the predicate.
   * @param options - Optional settings for the command.
   * @param includeDeleted - Also include soft-deleted records
   *
   * @example
   * ```js
   * // Get all documents
   * const allDocs = await wrapper.findArray({});
   * // Get 5 document after 10 first documents with status "active"
   * const activeDocuments = await wrapper.findArray({ status: 'active' }, { skip: 10, limit: 5 });
   * // Get all documents with name containing word "Apple".
   * // $search operations requires text index.
   * const apples = await wrapper.findArray({ $text: { $search: "Apple" } });
   * ```
   */
  public async findArray(
    filter: Filter<Document>,
    options?: FindOptions<Document>,
    { includeDeleted = false }: { includeDeleted?: boolean } = {},
  ): Promise<DT[]> {
    const cursor = await this.find(filter, options, { includeDeleted });
    return cursor.toArray();
  }

  /**
   * Returns one document that satisfies the specified query criteria.
   * If multiple documents satisfy the query, this method returns the first document according to the natural order which reflects the order of documents on the disk.
   * In capped collections, natural order is the same as insertion order. If no document satisfies the query, the method returns null.
   *
   * @param filter - The filter predicate. If unspecified, then all documents in the collection will match the predicate.
   * @param options - Optional settings for the command.
   * @param includeDeleted - Also include soft-deleted records
   */
  public async findOne(
    filter: Filter<Document>,
    options?: FindOptions<Document>,
    { includeDeleted = false }: { includeDeleted?: boolean } = {},
  ): Promise<DT | null> {
    this.transform.addDefaultFilters(filter, includeDeleted);

    const findOptions = MongoWrapper.excludeProtectedFields(
      options,
      includeDeleted ? [ProtectedFields.DELETED] : [],
    );
    const collection = await this.getCollection();
    const doc = await collection.findOne<Document>(filter, findOptions);
    const item = this.transform.fromMongoDoc(doc);
    return item;
  }

  /**
   * Returns the document that matches specific ID.
   *
   * @param ID - Document ID.
   * @param options - Optional settings for the command.
   * @param includeDeleted - Also include soft-deleted records
   */
  public async findByID(
    id: string,
    options?: FindOptions<Document>,
    { includeDeleted = false }: { includeDeleted?: boolean } = {},
  ): Promise<DT | null> {
    let mongoID: ComplexMUUID;
    try {
      mongoID = this.transform.getMongoID(id);
    } catch (err) {
      // Treat badly-formatted UUIDs as not-found.
      if (String(err).includes("Invalid UUID")) {
        return null;
      }
      throw err;
    }

    return await this.findOne({ _id: mongoID }, options, { includeDeleted });
  }

  /**
   * Inserts a single document into MongoDB and returns the document updated with
   * any fields automatically created/updated by the transformer (e.g. `ID`).
   *
   * @param obj - The document to insert.
   * @param skipEvent - Optional param, will check if we need to skip events that mongodb generate
   */
  public async insert(obj: DT, { skipEvent }: { skipEvent?: boolean } = {}): Promise<DT> {
    const doc = this.transform.toMongoDoc(obj) as OptionalId<Document>;
    addMetaObject(this.ctx, doc, { skipEvent });

    const collection = await this.getCollection();
    await collection.insertOne(doc);

    MongoWrapper.removeExcludedObjects(doc);
    // @ts-expect-error TS2322
    return this.transform.fromMongoDoc(doc);
  }

  /**
   * Upserts a single document into MongoDB, overwriting any existing document
   * that matches the provided filterKeys, and returns the document updated with any
   * fields automatically created/updated by the transformer (e.g. `ID`).
   *
   * @param obj - The document to upsert.
   * @param changeStreamTime - Optional param, will check if last modified time is less than changeStreamTime
   * @param skipEvent - Optional param, will check if we need to skip events that mongodb generate
   * @param filterKeys - List of keys from `doc` to use as a filter (useful if )
   */
  public async upsert(
    obj: DT,
    {
      changeStreamTime,
      skipEvent,
      filterKeys = ["_id"],
      unsetFields = [],
    }: {
      changeStreamTime?: number;
      filterKeys?: string[];
      skipEvent?: boolean;
      unsetFields?: string[];
    } = {},
  ): Promise<DT> {
    const doc = this.transform.toMongoDoc(obj) as OptionalId<Document>;
    addMetaObject(this.ctx, doc, { changeStreamTime, skipEvent });
    const filter = {};
    for (const k of filterKeys) {
      filter[k] = doc[k] as unknown;
    }

    const collection = await this.getCollection();
    const update: Record<string, any> = { $set: doc };
    if (unsetFields?.length > 0) {
      const unset: Record<string, string> = {};
      for (const field of unsetFields) {
        unset[field] = "";
      }
      update.$unset = unset;
    }

    await collection.updateOne(filter, update, { upsert: true });

    MongoWrapper.removeExcludedObjects(doc);
    // @ts-expect-error TS2322
    return this.transform.fromMongoDoc(doc);
  }

  /**
   * Wrapper around update() intended to simplify calls by automatically
   * transposing a document's string `ID` to the ComplexMUUID `_id` filter.
   * Note that for documents containing an orgID, this assumes the expected
   * value will match the one provided to the transformer. If this is not the
   * case, the update will fail to find a matching document.
   *
   * @param id - Document ID. Make sure transform.orgID matches the document.
   * @param update - Update request (see https://www.mongodb.com/docs/v4.0/reference/operator/update/)
   * @param changeStreamTime - Optional param, will check if last modified time is less than changeStreamTime
   * @param skipEvent - Optional param, will check if we need to skip events that mongodb generate
   */
  public async updateByID(
    id: string,
    update: UpdateFilter<Document>,
    {
      changeStreamTime,
      skipEvent,
      useSequence,
    }: {
      changeStreamTime?: number;
      skipEvent?: boolean;
      useSequence?: boolean;
    } = {},
  ): Promise<UpdateResult> {
    const mongoID = this.transform.getMongoID(id);
    const query: Record<string, any> = { _id: mongoID };
    if (
      useSequence &&
      update?.$set &&
      Object.prototype.hasOwnProperty.call(update?.$set, "_sequence")
    ) {
      query._sequence = update.$set._sequence;
      (update.$set as any)._sequence += 1;
    }
    const response: UpdateResult = await this.update(query, update, {
      changeStreamTime,
      skipEvent,
    });

    checkForUpdateErrors(response, { useSequence, changeStreamTime });

    return response;
  }

  /**
   * Updates document data by the provided filter.
   *
   * @param filter - Document ID, pre-converted to ComplexMUUID.
   * @param update - Update request (see https://www.mongodb.com/docs/v4.0/reference/operator/update/)
   * @param changeStreamTime - Optional param, will check if last modified time is less than changeStreamTime
   * @param skipEvent - Optional param, will check if we need to skip events that mongodb generate
   * @param options - Optional param, options to pass to mongodb, e.g. `{upsert:true}`
   */
  public async update(
    filter: Filter<Document>,
    update: UpdateFilter<Document>,
    {
      changeStreamTime,
      skipEvent,
      options,
    }: {
      changeStreamTime?: number;
      options?: UpdateOptions;
      skipEvent?: boolean;
    } = {},
  ): Promise<UpdateResult> {
    // Don't allow updating any part of the _id field
    if (Object.keys(update).some((k) => k === "_id" || k.startsWith("_id."))) {
      throw new Error("Cannot update a document's _id field");
    }

    if (changeStreamTime) {
      filter[`${ProtectedFields.META}.lastModified`] = { $lte: changeStreamTime };
    }

    // _meta is updated via $set, so make sure the key exists
    if (!update["$set"]) {
      update["$set"] = {} as Document;
    }
    addMetaObject(this.ctx, update["$set"], { changeStreamTime, skipEvent });

    const collection = await this.getCollection();
    const response = await collection.updateOne(filter, update, options);

    checkForUpdateErrors(response, { changeStreamTime });

    return response;
  }

  /**
   * Updates multiple documents data by the provided filter.
   *
   * @param filter - Document ID, pre-converted to ComplexMUUID.
   * @param update - Update request (see https://www.mongodb.com/docs/v4.0/reference/operator/update/)
   * @param changeStreamTime - Optional param, will check if last modified time is less than changeStreamTime
   * @param skipEvent - Optional param, will check if we need to skip events that mongodb generate
   */
  public async updateMany(
    filter: Filter<Document>,
    update: UpdateFilter<Document>,
    {
      changeStreamTime,
      skipEvent,
      arrayFilters,
    }: {
      arrayFilters?: Document[];
      changeStreamTime?: number;
      skipEvent?: boolean;
    } = {},
  ): Promise<UpdateResult> {
    // Don't allow updating any part of the _id field
    if (Object.keys(update).some((k) => k === "_id" || k.startsWith("_id."))) {
      throw new Error("Cannot update a document's _id field");
    }

    if (changeStreamTime) {
      filter["_meta.lastModified"] = { $lte: changeStreamTime };
    }

    // _meta is updated via $set, so make sure the key exists
    if (!update["$set"]) {
      update["$set"] = {} as Document;
    }
    addMetaObject(this.ctx, update["$set"], { changeStreamTime, skipEvent });

    const options: UpdateOptions = {
      ...(arrayFilters && { arrayFilters }),
    };

    const collection = await this.getCollection();
    const response = await collection.updateMany(filter, update, options);

    checkForUpdateErrors(response, { changeStreamTime });

    return response;
  }

  /**
   * Un-delete a record by removing its soft-delete marker.
   */
  public async unDeleteByID(
    id: string | ComplexMUUID,
    {
      changeStreamTime,
      skipEvent,
      options,
    }: {
      changeStreamTime?: number;
      options?: UpdateOptions;
      skipEvent?: boolean;
    } = {},
  ): Promise<UpdateResult> {
    return await this.update(
      { _id: this.transform.getMongoID(id) },
      { $unset: { [ProtectedFields.DELETED]: 1 } },
      { changeStreamTime, skipEvent, options },
    );
  }

  /**
   * Marks a document with matching id as deleted.
   *
   * @param id - Document ID
   * @param note - Optional note to include in the _deleted property, for logging
   * @param changeStreamTime - Optional param, will check if last modified time is less than changeStreamTime
   * @param skipEvent - Optional param, will check if we need to skip events that mongodb generate
   */
  public async deleteByID(
    id: string | ComplexMUUID,
    {
      note,
      changeStreamTime,
      skipEvent,
      options,
    }: {
      changeStreamTime?: number;
      note?: string;
      options?: UpdateOptions;
      skipEvent?: boolean;
    } = {},
  ): Promise<UpdateResult> {
    return await this.deleteMany(
      { _id: this.transform.getMongoID(id) },
      { note, changeStreamTime, skipEvent, options },
    );
  }

  /**
   * Marks documents matching the provided filter as deleted.
   *
   * @param filter - The filter predicate. If unspecified or empty object, then will throw an error for safety.
   * @param note - Optional note to include in the _deleted property, for logging
   * @param options - MongoDB options to control the behavior of the update
   * @param changeStreamTime - Optional param, will check if last modified time is less than changeStreamTime
   * @param skipEvent - Optional param, will check if we need to skip events that mongodb generate
   */
  public async deleteMany(
    filter: Filter<Document>,
    {
      note,
      changeStreamTime,
      skipEvent,
      options,
    }: {
      changeStreamTime?: number;
      note?: TSoftDeleteProps["note"];
      options?: UpdateOptions;
      skipEvent?: boolean;
    } = {},
  ): Promise<UpdateResult> {
    if (!filter || !_.isPlainObject(filter) || _.isEmpty(filter)) {
      throw new Error("Invalid filter");
    }
    const deleted: TSoftDeleteProps = {
      dateTime: new Date(),
      note: `${note ?? ""}\nuserID:${this.ctx.user.ID}; requestID:${this.ctx.requestID}`.trim(),
    };
    return await this.update(
      filter,
      { $set: { [ProtectedFields.DELETED]: deleted } },
      { changeStreamTime, skipEvent, options },
    );
  }

  /**
   * Deletes document by ID.
   *
   * @param id - Document ID
   */
  public async hardDeleteByID(id: string | ComplexMUUID): Promise<DeleteResult> {
    const collection = await this.getCollection();
    const result = await collection.deleteOne({ _id: this.transform.getMongoID(id) });
    return result;
  }

  /**
   * Deletes document data by the provided filter.
   *
   * USE CAREFULLY!
   *
   * @param filter - The filter predicate. If unspecified or empty object, then will throw an error for safety.
   */
  public async hardDeleteMany(filter: Filter<Document>): Promise<DeleteResult> {
    if (!filter || !_.isPlainObject(filter) || _.isEmpty(filter)) {
      throw new Error("Invalid filter");
    }

    const collection = await this.getCollection();
    const result = await collection.deleteMany(filter);

    return result;
  }

  /**
   * Deletes all documents. Please don't let this be run outside of local dev environment.
   */
  public async hardDeleteAll(): Promise<DeleteResult> {
    const collection = await this.getCollection();
    return await collection.deleteMany({});
  }

  /**
   * Inserts a single document into nested array of document.
   *
   * @param id - Document ID.
   * @param arrayName - Array name.
   * @param item - The item (Document, string, etc) to insert into nested array
   */
  public async insertToNestedArray<T = any>(
    id: string | ComplexMUUID,
    arrayName: string,
    item: T,
  ): Promise<UpdateResult> {
    const collection = await this.getCollection();
    const result = await collection.updateOne(
      { _id: this.transform.getMongoID(id) },
      {
        // @ts-expect-error TS2322
        $push: { [arrayName]: item },
      },
    );

    return result;
  }

  /**
   * Update a single document into nested array of document.
   *
   * @param ID - Document ID.
   * @param arrayName - Array name.
   * @param filter - Search params by nested field.
   * @param item - The item to update into nested array
   */
  public async updateItemInNestedArray<T = Record<string, unknown>>({
    id,
    arrayName,
    filter,
    item,
  }: {
    arrayName: string;
    filter: Filter<Document>;
    id: string | ComplexMUUID;
    item: T;
  }): Promise<UpdateResult> {
    const filterByNestedFields = {};
    const updates = {};
    // @ts-expect-error TS2769
    Object.keys(item).forEach((key) => {
      updates[`${arrayName}.$.${key}`] = item[key];
    });
    Object.keys(filter).forEach((key) => {
      filterByNestedFields[`${arrayName}.${key}`] = filter[key];
    });
    const collection = await this.getCollection();
    const result = await collection.updateOne(
      { _id: this.transform.getMongoID(id), ...filterByNestedFields },
      {
        $set: updates,
      },
    );

    return result;
  }

  /**
   * Deletes a single document from nested array of parent document.
   *
   * @param id - Document ID.
   * @param arrayName - Array name.
   * @param item - The item to remove from nested array
   */
  public async deleteFromNestedArray<T = Record<string, unknown>>({
    id,
    arrayName,
    item,
  }: {
    arrayName: string;
    id: string | ComplexMUUID;
    item: T;
  }): Promise<UpdateResult> {
    const collection = await this.getCollection();
    const result = await collection.updateOne(
      { _id: this.transform.getMongoID(id) },
      {
        // @ts-expect-error TS2322
        $pull: { [arrayName]: item },
      },
    );

    return result;
  }

  /**
   * Returns the number of documents matching the filter.
   *
   * @param filter - The filter for the count
   * @param options - Optional settings for the command
   *
   */
  public async countDocuments(
    filter: Filter<Document>,
    options?: CountDocumentsOptions,
  ): Promise<number> {
    this.transform.addDefaultFilters(filter);
    const collection = await this.getCollection();
    return await collection.countDocuments(filter, options);
  }

  /**
   * Receive aggregation cursor for pipeline.
   * Note: without toArray, forEach, next or similar call on cursor
   * aggregation will not be executed.
   * Even in cases when no result is expected or wanted
   * like when using $merge stage
   *
   * @param pipeline - An array of aggregation stages to execute
   * @param options - Optional settings for the command
   */
  public async getAggregationCursor<T extends Document>(
    pipeline: Document[],
    options?: AggregateOptions,
  ): Promise<AggregationCursor<T>> {
    const collection = await this.getCollection();
    return collection.aggregate<T>(pipeline, options);
  }

  /**
   * Execute aggregation pipeline and return results as an array.
   *
   * @param pipeline - An array of aggregation stages to execute
   * @param options - Optional settings for the command
   *
   */
  public async aggregateArray<T extends Document>(
    pipeline: Document[],
    options?: AggregateOptions,
  ): Promise<T[]> {
    const cursor = await this.getAggregationCursor<T>(pipeline, options);
    return cursor.toArray();
  }

  public async aggregateArrayWithTransform(
    pipeline: Document[],
    itemsProp?: string,
    options?: AggregateOptions,
  ): Promise<Document[] | Document> {
    const result = await this.aggregateArray(pipeline, options);
    if (itemsProp) {
      return {
        ...result[0],
        // @ts-expect-error TS2532
        [itemsProp]: result[0][itemsProp]?.map((doc: Document): DT => {
          const transformed = this.transform.fromMongoDoc(doc);
          // @ts-expect-error TS2322
          return transformed;
        }),
      };
    }
    return result.map((doc: Document): DT => {
      const transformed = this.transform.fromMongoDoc(doc);
      // @ts-expect-error TS2322
      return transformed;
    });
  }

  private static excludeProtectedFields(
    /** Existing query options, to be updated to exclude certain properties  */
    options?: FindOptions<Document>,
    /** List of protected fields that we DO want to include */
    fieldsToKeep: TProtectedFields[] = [],
  ): FindOptions<Document> {
    const findOptions = options || {};

    // There is no need to exclude properties if the existing projection is "include"
    const isIncludeProjection = _.find(findOptions.projection, (v) => v > 0) > 0;

    if (!isIncludeProjection) {
      for (const fieldName of Object.values(ProtectedFields)) {
        if (fieldsToKeep.includes(fieldName)) {
          continue;
        }
        if (!_.has(findOptions, `projection.${fieldName}`)) {
          _.set(findOptions, `projection.${fieldName}`, 0);
        }
      }
    }

    return findOptions;
  }

  private static removeExcludedObjects = (doc: Document | null) => {
    if (!doc) {
      return;
    }
    for (const fieldName of Object.values(ProtectedFields)) {
      delete doc[fieldName];
    }
  };

  public async addFieldToCollection({
    fieldName,
    defaultValue = null,
    validator,
  }: {
    defaultValue: any;
    fieldName: string;
    validator?: Record<string, any>;
  }) {
    const collection = await this.getCollection();
    await collection.updateMany({}, { $set: { [fieldName]: defaultValue } });

    if (validator) await this.updateCollectionValidator(validator);
  }

  public async updateCollectionValidator(validator: Record<string, any>) {
    await this.instance.preferPrimary().command({
      collMod: this.collectionName,
      validator,
    });
  }
}
