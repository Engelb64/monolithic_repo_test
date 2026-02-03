import {
  MongoClient,
  ReadConcernLevel,
  ReadPreferenceMode,
  type ClientSession,
  type Collection,
  type CollectionInfo,
  type Db,
  type DbOptions,
  type Document,
  type ListDatabasesResult,
  type MongoClientOptions,
  type RunCommandOptions,
  type TransactionOptions,
  type WithTransactionCallback,
} from "mongodb";

import { CIDError, Utils, type IContext } from "@core/common";

import type { IMongoTransformer } from "./transform";
import type { ICollectionCreate, IDatabaseCreate, IMongoConfig, IViewCreate } from "./types";
import { MongoWrapper } from "./wrapper";

/**
 * The **MongoInstance** class is a class to cache mongo client and
 * can be used next to perform mongodb operations.
 *
 * @public
 *
 * @example
 * ```js
 * import { MongoInstance } from '@core/mongo';
 * // Collection name. Examples: "expenses", "organizations"
 * const collectionName = 'fruits';
 * // Data field that will be translated to mongo "_id" field. Examples: "ID", "userID"
 * const primaryKey = 'ID';
 * // Wrapper to perform db operations
 * const instance = new MongoInstance(ctx);
 * const wrapper = await instance.getWrapper(collectionName, primaryKey);
 * // Data to save
 * const data = {
 *   ID: "778dd58d-8155-4eec-80e4-9fe55c116cbb",
 *   name: "Apple"
 * }
 * // Save data to fruits collection
 * await wrapper.insert(data);
 * ```
 */
export class MongoInstance {
  private _preferPrimary: boolean;
  private dbOptions?: DbOptions;

  constructor(
    private ctx?: IContext,
    private dbName?: string,
    {
      dbOptions,
      /** See documentation for preferPrimary(). */
      preferPrimary = false,
    }: { dbOptions?: DbOptions; preferPrimary?: boolean } = {},
  ) {
    this.dbOptions = dbOptions;
    this._preferPrimary = Boolean(preferPrimary);
  }

  /**
   * Cache instances of MongoClient and its connection.
   * If not explicitly closed, it will be reused between lambda invocations.
   */
  private static cachedPrimaryClient: MongoClient | undefined = undefined;
  private static cachedSecondaryClient: MongoClient | undefined = undefined;

  /**
   * Deployed instances should use config.privateEndpoint for connections, but MongoDBify
   * will need to use config.standardEndpoint in order to connect to the public IP address
   * for data migrations.
   */
  private static _useStandardEndpoint = false;

  /**
   * Required for this to be an IDependency
   */
  public setCtx = (ctx: IContext): void => {
    this.ctx = ctx;
  };

  public static get useStandardEndpoint() {
    return MongoInstance._useStandardEndpoint;
  }

  /**
   * Enable/disable use of config.standardEndpoint for accessing prod data using MongoDBify.
   */
  public static set useStandardEndpoint(value) {
    if (MongoInstance.cachedSecondaryClient || MongoInstance.cachedPrimaryClient) {
      throw new Error("Can't call useStandardEndpoint once the client has been connected");
    }
    MongoInstance._useStandardEndpoint = value;
  }

  /**
   * Adds logging of MongoClient events
   * @param ctx - Context
   * @param client - MongoClient
   * @param logLevel - logLevel for events logging
   */
  private static addEventLogging(
    ctx: IContext,
    client: MongoClient,
    logLevel?: "info" | "verbose",
  ) {
    if (logLevel && typeof ctx.logger[logLevel] === "function") {
      client.on("open", (event) => ctx.logger[logLevel]("MONGODB: Opening connection", { event }));
      client.on("close", (event) => ctx.logger[logLevel]("MONGODB: Closing connection", { event }));
      client.on("connectionCreated", (event) =>
        ctx.logger[logLevel]("MONGODB: Connection CREATED", { event }),
      );
      client.on("connectionReady", (event) =>
        ctx.logger[logLevel]("MONGODB: Connection READY", { event }),
      );
      client.on("connectionClosed", (event) =>
        ctx.logger[logLevel]("MONGODB: Connection CLOSED", { event }),
      );
      client.on("commandStarted", (event) =>
        ctx.logger[logLevel]("MONGODB: Command STARTED", { event }),
      );
      client.on("commandSucceeded", (event) =>
        ctx.logger[logLevel]("MONGODB: Command SUCCEEDED", { event }),
      );
      client.on("commandFailed", (event) =>
        ctx.logger[logLevel]("MONGODB: Command FAILED", { event }),
      );
    }
  }

  /**
   * By default, we connect to a secondary replica set using the write/read
   * preference of `majority`. This (slightly) reduces load on the primary while
   * still ensuring causal consistency for the session.
   *
   * In the very rare case that millisecond-consistency is needed, calling
   * preferPrimary() will ensure that reads and writes happen on the primary.
   *
   * This method is intentionally "one way"; allowing a way to return to
   * preferring the secondary would introduce unnecessary database connection
   * load.
   */
  public preferPrimary(): this {
    this._preferPrimary = true;
    return this;
  }

  /**
   * Read-only access to the value of _preferPrimary so wrapper classes can stay in
   * sync with their associated instance if it was switched to preferPrimary via
   * another wrapper.
   */
  public isPrimaryPreferred(): boolean {
    return this._preferPrimary;
  }

  /**
   * Returns the shared **MongoClient** instance, creating it if necessary.
   */
  public static async getClient(
    ctx: IContext,
    { preferPrimary = false }: { preferPrimary?: boolean } = {},
  ): Promise<MongoClient> {
    let cachedClient = preferPrimary
      ? MongoInstance.cachedPrimaryClient
      : MongoInstance.cachedSecondaryClient;
    if (!cachedClient) {
      const config = await MongoInstance.getConfig(ctx);
      const endpoint = MongoInstance.useStandardEndpoint
        ? config.standardEndpoint
        : config.privateEndpoint;
      const clientOptions: MongoClientOptions = config.clientOptions || {};
      cachedClient = new MongoClient(endpoint!, {
        ...clientOptions,
        // Don't allow clientOptions to override the following settings:
        retryWrites: true,
        readPreference: preferPrimary
          ? ReadPreferenceMode.primary
          : ReadPreferenceMode.secondaryPreferred,
        // Setting read/write concern to `majority` will ensure causal
        // consistency for any writes from this session.
        readConcernLevel: ReadConcernLevel.majority,
        writeConcern: { w: "majority" },
      });

      MongoInstance.addEventLogging(ctx, cachedClient, config.logLevel);
      // MongoDB puts responsibility of retrying initial connection on application developer:
      // https://jira.mongodb.org/browse/NODE-834?focusedCommentId=1412582&page=com.atlassian.jira.plugin.system.issuetabpanels%3Acomment-tabpanel#comment-1412582
      try {
        await Utils.retry(
          // @ts-expect-error TS18048 we expect this to maybe throw, so it will be caught and retried
          () => cachedClient.connect(),
          (error: { message?: string }) =>
            error.message?.includes("connection timed out") ||
            error.message?.includes("read ECONNRESET"),
          1,
        );
      } catch (error) {
        ctx.logger.error("MongoDB connection error", {
          error: CIDError.exposeErrorProperties(error),
        });
        throw error;
      }

      if (preferPrimary) {
        MongoInstance.cachedPrimaryClient = cachedClient;
      } else {
        MongoInstance.cachedSecondaryClient = cachedClient;
      }
    }
    return cachedClient;
  }

  /**
   * Returns true if the client is still connected
   * @param client
   */
  public static async ping(client: MongoClient): Promise<boolean> {
    try {
      const data = await client.db().command({ ping: 1 });
      return data?.ok === 1;
    } catch {
      return false;
    }
  }

  /**
   * Returns config data with endpoint to connect.
   *
   * @param ctx - Context.
   */
  public static async getConfig(ctx: IContext): Promise<IMongoConfig> {
    return await ctx.queryConfig("mongodb.json");
  }

  /**
   * Returns list of databases available to the client.
   *
   * @param ctx - Context.
   * @param filter - Optional filter.
   */
  public static async listDatabases(
    ctx: IContext,
    filter?: Document,
  ): Promise<ListDatabasesResult> {
    const client = await MongoInstance.getClient(ctx, { preferPrimary: true });
    return await client.db().admin().listDatabases({ filter });
  }

  /**
   * Returns true if the requested database exists.
   *
   * @param ctx - Context.
   * @param dbName - Name of database to check.
   */
  public static async databaseExists(ctx: IContext, dbName: string): Promise<boolean> {
    const info = await this.listDatabases(ctx, { name: dbName });
    return info?.databases?.[0]?.name === dbName;
  }

  /**
   * Deletes a database.
   * @param ctx - Context.
   * @param dbName - Name of database to drop.
   */
  public static async dropDatabase(ctx: IContext, dbName: string): Promise<boolean> {
    if (dbName === "admin") {
      // Just in case...
      throw new Error("Cannot drop admin database");
    }
    const client = await MongoInstance.getClient(ctx, { preferPrimary: true });
    return await client.db(dbName).dropDatabase();
  }

  /**
   * Creates a new database
   *
   * @param ctx - Context.
   * @param params - Parameters for database creation.
   * @param force - Overwrite the database if one with the same name already exists.
   */
  public static async createDatabase(
    ctx: IContext,
    params: IDatabaseCreate,
    force = false,
  ): Promise<Db> {
    const dbName = params.name;
    if (await this.databaseExists(ctx, params.name)) {
      if (force) {
        ctx.logger.warn(`Database ${dbName} already exists. Dropping...`);
        await this.dropDatabase(ctx, dbName);
      } else {
        throw new Error(`Database ${dbName} already exists`);
      }
    }

    // MongoDB needs at least one collection in order to create a database.
    if (params.collections?.length < 1) {
      throw new Error(`No collections specified to create database ${dbName}`);
    }

    const instance = new MongoInstance(ctx, dbName, {
      dbOptions: params.options,
      preferPrimary: true,
    });

    for (const collectionSchema of params.collections) {
      await instance.createCollection(collectionSchema, force);
    }

    return instance.getDb();
  }

  /**
   * Close current client connection
   */
  public static async close(forced = true): Promise<void> {
    if (MongoInstance.cachedPrimaryClient) {
      await MongoInstance.cachedPrimaryClient.close(forced);
      MongoInstance.cachedPrimaryClient = undefined;
    }
    if (MongoInstance.cachedSecondaryClient) {
      await MongoInstance.cachedSecondaryClient.close(forced);
      MongoInstance.cachedSecondaryClient = undefined;
    }
  }

  /**
   * Instance version of getClient.
   */
  public getClient = async (): Promise<MongoClient> => {
    if (!this.ctx) {
      throw new Error("ctx must be set before trying to get a mongodb client");
    }
    return MongoInstance.getClient(this.ctx, { preferPrimary: this._preferPrimary });
  };

  /**
   * Shorthand to start a MongoDB transaction.
   * @See https://www.mongodb.com/docs/manual/core/transactions/
   */
  public startSession = async (): Promise<ClientSession> => {
    const client = await this.getClient();
    return client.startSession();
  };

  /**
   * Wrapper around MongoDB session.withTransaction so you don't have to remember to
   * call endSession.
   *
   * Warning: Most (all?) of our existing code uses this incorrectly and does not get new
   * session-scoped instances of each wrapper inside of the wrapped transaction callback.
   * Because of this, most of our transactions so not actually work as atomic events.
   *
   * @See https://www.mongodb.com/docs/manual/core/transactions/
   */
  public withTransaction = async <T = any>(
    fn: WithTransactionCallback<T>,
    options?: TransactionOptions,
  ): Promise<T> => {
    const session = await this.startSession();
    try {
      return await session.withTransaction(fn, options);
    } finally {
      await session.endSession();
    }
  };

  /**
   * Shorthand to get a copy of the raw mongo Db instance
   *
   * @param dbName Override this.dbName
   * @param options Override this.dbOptions
   */
  public getDb = async (dbName?: string, options?: DbOptions): Promise<Db> => {
    const client = await this.getClient();
    let name = dbName;
    if (!name) name = this.dbName;
    if (!name) name = "Center";
    return client.db(name, options || this.dbOptions);
  };

  /**
   * Returns **MongoCollection** instance.
   *
   * @param ctx - Context.
   * @param name - Collection name.
   * @param dbName - Optional database name to override the default.
   */
  public getCollection = async <T extends Document>(name: string): Promise<Collection<T>> => {
    const db = await this.getDb();
    return db.collection<T>(name);
  };

  /**
   * Returns list of **CollectionInfo** instances.
   *
   * @param ctx - Context.
   * @param filter - Optional filter.
   * @param dbName - Optional database name to override the default.
   */
  public listCollections = async (
    filter?: Document,
    nameOnly = false,
  ): Promise<CollectionInfo[]> => {
    const db = await this.getDb();
    return await db.listCollections(filter, { nameOnly }).toArray();
  };

  /**
   * Returns true if the specified collection exists.
   *
   * @param ctx - Context.
   * @param filter - Optional filter.
   * @param dbName - Optional database name to override the default.
   */
  public collectionExists = async (collectionName: string): Promise<boolean> => {
    const collections = await this.listCollections({ name: collectionName }, true);
    return collections[0]?.name === collectionName ? true : false;
  };

  /**
   * Returns true if the specified collection exists and is a collection.
   *
   * @param ctx - Context.
   * @param filter - Optional filter.
   * @param dbName - Optional database name to override the default.
   */
  public isCollection = async (collectionName: string): Promise<boolean> => {
    const collections = await this.listCollections(
      { name: collectionName, type: "collection" },
      true,
    );
    return collections[0]?.name === collectionName;
  };

  /**
   * Returns true if the specified collection exists and is a view.
   *
   * @param ctx - Context.
   * @param filter - Optional filter.
   * @param dbName - Optional database name to override the default.
   */
  public isView = async (viewName: string): Promise<boolean> => {
    const collections = await this.listCollections({ name: viewName, type: "view" }, true);
    return collections[0]?.name === viewName;
  };

  /**
   * Alias for collectionExists (because views are collections).
   */
  public viewExists = this.collectionExists;

  /**
   * Drops the specified collection.
   *
   * @param collectionName - Collection name.
   */
  public dropCollection = async (collectionName: string): Promise<void> => {
    try {
      const db = await this.getDb();
      await db.dropCollection(collectionName);
    } catch (error) {
      this.ctx?.logger.error(`Failed to drop collection ${collectionName}`, {
        error,
      });
      throw error;
    }
    this.ctx?.logger.info(`Dropped collection ${collectionName}`);
  };

  /**
   * Create a new view on a particular collection.
   *
   * @param ctx - Context.
   * @param collectionName - Collection name to attach this view to.
   * @param params - View parameters.
   * @param force - If true, will overwrite an existing view with the same name.
   * @param dbName - Optional database name to override the default.
   */
  public createView = async (
    collectionName: string,
    params: IViewCreate,
    force = false,
  ): Promise<Collection> => {
    const exists = await this.viewExists(params.name);
    if (exists) {
      if (!force) {
        throw new Error(`View/Collection ${params.name} already exists`);
      }
      await this.dropCollection(params.name);
    }

    const db = await this.getDb();
    try {
      // TODO: replace with db.createView() when upstream mongodb libary supports it
      const view = await db.createCollection(params.name, {
        viewOn: collectionName,
        pipeline: params.pipeline,
      });
      this.ctx?.logger.info(`Created view ${params.name}`, {
        collectionName,
        dbName: this.dbName,
      });
      return view;
    } catch (error) {
      this.ctx?.logger.error(`Failed to create view ${params.name}`, {
        error,
        collectionName,
        dbName: this.dbName,
      });
      throw error;
    }
  };

  /**
   * Create a collection, along with any related indexes and views.
   *
   * @param ctx - Context.
   * @param params - Parameters for Collection creation.
   * @param force - Overwrite the collection if one with the same name already exists.
   * @param dbName - Optional database name to override the default.
   */
  public createCollection = async (
    params: ICollectionCreate,
    force = false,
  ): Promise<Collection> => {
    const db = await this.getDb();

    const exists = await this.collectionExists(params.name);
    if (exists) {
      if (!force) {
        throw new Error(`Collection ${params.name} already exists`);
      }
      await this.dropCollection(params.name);
    }

    const collection = await db.createCollection(params.name, params.schema);

    if (params.indexes) {
      for (const indexSpec of params.indexes) {
        await collection.createIndex(indexSpec.columns, indexSpec.options);
      }
    }

    if (params.views) {
      for (const viewSpec of params.views) {
        await this.createView(params.name, viewSpec, force);
      }
    }

    return collection;
  };

  /**
   * Returns instance of collection wrapper to perform db operations.
   *
   * @param collectionName - Collection name.
   * @param transform - Transformer class. Instance of DefaultTransformer can be used here.
   */
  public getWrapper = async <T>(
    collectionName: string,
    transform: IMongoTransformer<T>,
  ): Promise<MongoWrapper<T>> => {
    return new MongoWrapper<T>(this.ctx!, this, collectionName, transform);
  };

  public command = async (command: Document, options?: RunCommandOptions) => {
    const db = await this.getDb();
    return db.command(command, options);
  };
}
