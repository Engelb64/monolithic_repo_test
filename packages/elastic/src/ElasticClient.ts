import { URL } from "url";
import {
  Client,
  Connection,
  type ClientOptions,
  type RequestParams,
} from "@opensearch-project/opensearch";
import type { agentFn, AgentOptions } from "@opensearch-project/opensearch/lib/Connection";
import _ from "lodash";
import NodeCache from "node-cache";

import { Utils, type IContext } from "@core/common";

import { formatElasticError, getErrorCode, getErrorType, logElasticError } from ".";
import {
  type IAliasDetails,
  type IApiResponse,
  type IBulkWriteParams,
  type IElasticClient,
  type IElasticConfig,
  type IESRequestBody,
  type IIndicesPutSettings,
  type ISaveItem,
} from "./types";

/**
 * This is a list of collection names that we know for certain are not aliases, and such
 * should bypass the alias lookup entirely (small performance boost, but mostly to keep
 * a bunch of noise out of Datadog logs).
 */
const CollectionNotAlias = new Set(["visibility-rules"]);

enum ElasticEnvType {
  dev = "dev",
  stage = "stage",
  prod = "prod",
}

// These only matter for in-memory cache, so don't need fixed values
enum IndexType {
  index,
  alias,
  notFound,
}

const elasticEnvMap: Record<string, ElasticEnvType> = {
  prod: ElasticEnvType.prod,
  beta: ElasticEnvType.prod,
  stage: ElasticEnvType.stage,
  dev: ElasticEnvType.dev,
};

const CLIENT_OPTIONS = {
  ignore: [404],
  maxRetries: 10,
};

class ElasticConnection extends Connection {
  close(callback?: () => unknown) {
    if (this._openRequests > 0) {
      setTimeout(() => this.close(callback), 10); // 10 ms instead of default 1000. Worry about performance, not about processor cycles.
    } else {
      if ((this as any).agent !== undefined) {
        (this as any).agent.destroy();
      }
      if (callback) {
        callback();
      }
    }
    return this;
  }
}

export class ElasticClient implements IElasticClient {
  // @ts-expect-error TS2564
  private ctx: IContext;
  // @ts-expect-error TS2564
  private env: ElasticEnvType;
  // @ts-expect-error TS2564
  private configFile: string;
  // @ts-expect-error TS2322
  private elasticConfig: IElasticConfig = null;
  // @ts-expect-error TS2322
  private _client: Client = null;
  // @ts-expect-error TS2322
  private _backupClient: Client = null;
  // @ts-expect-error TS2564
  private agent: AgentOptions | agentFn;

  // Cache used to keep track of information about indexes and aliases
  private _cache = new NodeCache({ stdTTL: 300, useClones: false });

  public constructor(configFileName?: string, ctx?: IContext) {
    if (configFileName) this.setConfig(configFileName);
    if (ctx) this.setCtx(ctx);
  }

  public setConfig(configFileName: string): void {
    this.configFile = configFileName;
    // @ts-expect-error TS2322
    this.elasticConfig = null;
  }

  /**
   * Sets the SOCKS proxy agent. See cloud/.../MongoDBify for example usage.
   * See https://www.elastic.co/guide/en/elasticsearch/client/javascript-api/master/client-connecting.html
   */
  public setSocksProxyAgent(agent: AgentOptions | agentFn): void {
    this.agent = agent;
  }

  public setCtx(ctx: IContext): void {
    this.ctx = ctx;
    // @ts-expect-error TS2322
    this.env = elasticEnvMap[ctx.env.toLowerCase()] || elasticEnvMap.dev;
  }

  public getCtx(): IContext {
    return this.ctx;
  }

  protected async getConfig(): Promise<IElasticConfig> {
    if (!this.elasticConfig) {
      const config = await this.getCtx().queryConfig<IElasticConfig>(this.configFile);
      if (!config) {
        // queryConfig returns undefined if the filename is blank
        throw new Error("Config file name is not provided.");
      }
      this.elasticConfig = config;
    }
    return this.elasticConfig;
  }

  // eslint-disable-next-line @typescript-eslint/require-await
  protected async createClientFromConfig(
    uriString: string,
    rejectUnauthorized: boolean,
  ): Promise<Client> {
    const uri = new URL(uriString);
    const options: ClientOptions = {
      node: uriString,
      ssl: { rejectUnauthorized },
      headers: {
        Host: uri.host,
      },
      Connection: ElasticConnection,
      requestTimeout: 5000,
    };
    if (this.agent) {
      options.agent = this.agent;
    }
    return new Client(options);
  }

  protected async getClient(elasticConfig?: IElasticConfig): Promise<Client> {
    const config = elasticConfig || (await this.getConfig());
    if (!this._client) {
      this._client = await this.createClientFromConfig(
        config.elasticClusterUri,
        config.rejectUnauthorized,
      );
    }
    return this._client;
  }

  protected async getBackupClient(elasticConfig?: IElasticConfig): Promise<Client> {
    const config = elasticConfig || (await this.getConfig());
    if (config.elasticBackupClusterUri && !this._backupClient) {
      this._backupClient = await this.createClientFromConfig(
        config.elasticBackupClusterUri,
        config.rejectUnauthorized,
      );
    }
    return this._backupClient;
  }

  public async closeConnection(): Promise<void> {
    if (this._client) {
      await this._client.close();
      // @ts-expect-error TS2322
      this._client = null;
    }

    if (this._backupClient) {
      await this._backupClient.close();
      // @ts-expect-error TS2322
      this._backupClient = null;
    }

    return;
  }

  public async EnsureIndexExists(indexName: string, mapping: IESRequestBody): Promise<void> {
    const checkIndex = await this.CheckIndex(indexName);
    if (!checkIndex.body) {
      await this.CreateIndex(indexName, mapping);
    }
  }

  public async CreateIndex(indexName: string, mapping: IESRequestBody): Promise<void> {
    const client = await this.getClient();
    const backupClient = await this.getBackupClient();

    const indexSettings: RequestParams.IndicesCreate = {
      index: indexName,
      // include_type_name: false, // Left over from elasticsearch; not in opensearch
      wait_for_active_shards: "1",
      timeout: "60s",
      master_timeout: "60s",
      body: mapping,
    };

    try {
      const promises = [client.indices.create(indexSettings, CLIENT_OPTIONS)];

      if (backupClient) {
        promises.push(backupClient.indices.create(indexSettings, CLIENT_OPTIONS));
      }

      await Promise.all(
        promises.map((p) =>
          // Intercept errors so we can identify non-blocking issues that should not stop the promise chain.
          p.catch((err) => {
            if (
              getErrorCode(err) === 400 &&
              getErrorType(err) === "resource_already_exists_exception"
            ) {
              return Promise.resolve();
            }
            return Promise.reject(err);
          }),
        ),
      );

      this._cache.set(`index-${indexName}`, IndexType.index);
    } catch (error) {
      logElasticError(this.getCtx(), "Error creating ES index.", error);
      throw formatElasticError(error);
    }

    // Let's wait for the index status to be `yellow` so we can work with it
    await this.WaitForReadyStatus(indexName);
  }

  public async WaitForReadyStatus(indexName: string): Promise<boolean> {
    const client = await this.getClient();
    const backupClient = await this.getBackupClient();

    let level: "cluster" | "indices" | "shards" = "cluster";
    if (indexName) {
      level = "indices";
    }
    const healthStatus: RequestParams.ClusterHealth = {
      wait_for_status: "yellow",
      index: indexName,
      timeout: "3s",
      level,
      local: true,
    };

    const promises = [client.cluster.health(healthStatus)];
    if (backupClient) promises.push(backupClient.cluster.health(healthStatus));
    await Promise.all(promises);
    return true;
  }

  public async DeleteIndex(indexName: string): Promise<void> {
    const client = await this.getClient();
    const backupClient = await this.getBackupClient();

    const indexSettings = {
      index: indexName,
      ignore_unavailable: false,
    };

    try {
      const promises = [client.indices.delete(indexSettings, CLIENT_OPTIONS)];
      if (backupClient) promises.push(backupClient.indices.delete(indexSettings, CLIENT_OPTIONS));
      await Promise.all(promises);
      this._cache.del(`index-${indexName}`);
    } catch (error) {
      logElasticError(this.getCtx(), "Error deleting ES index.", error);
      throw formatElasticError(error);
    }
  }

  public async CheckIndex(indexName: string): Promise<IApiResponse<boolean>> {
    const client = await this.getClient();
    const backupClient = await this.getBackupClient();

    const indexSettings = {
      index: indexName,
    };

    try {
      const promises: Promise<IApiResponse<boolean>>[] = [client.indices.exists(indexSettings)];
      if (backupClient) {
        promises.push(backupClient.indices.exists(indexSettings));
      }
      const results = await Promise.all(promises);

      // Prefer the first result, especially if the second is empty
      const response = results[1]?.body ? results[1] : results[0];
      // @ts-expect-error TS18048
      if (response.body) {
        this._cache.set(`index-${indexName}`, IndexType.index);
      } else {
        this._cache.del(`index-${indexName}`);
      }
      // @ts-expect-error TS2322
      return response;
    } catch (error) {
      logElasticError(this.getCtx(), "Error checking ES index.", error);
      throw formatElasticError(error);
    }
  }

  public async EnsureIndexTemplateExists(
    templateName: string,
    mapping: IESRequestBody,
  ): Promise<void> {
    const checkIndex = await this.CheckIndexTemplate(templateName);
    if (!checkIndex.body) {
      await this.CreateIndexTemplate(templateName, mapping);
    }
  }

  public async CheckIndexTemplate(templateName: string): Promise<IApiResponse<boolean>> {
    const client = await this.getClient();
    const backupClient = await this.getBackupClient();

    const indexSettings = {
      name: templateName,
    };

    try {
      const promises: Promise<IApiResponse<boolean>>[] = [
        client.indices.existsIndexTemplate(indexSettings),
      ];
      if (backupClient) {
        promises.push(backupClient.indices.existsIndexTemplate(indexSettings));
      }
      const results = await Promise.all(promises);

      // Prefer the first result, especially if the second is empty
      const response = results[1]?.body ? results[1] : results[0];
      // @ts-expect-error TS2322
      return response;
    } catch (error) {
      logElasticError(this.getCtx(), "Error checking ES index template.", error);
      throw formatElasticError(error);
    }
  }

  public async CreateIndexTemplate(templateName: string, mapping: IESRequestBody): Promise<void> {
    const client = await this.getClient();
    const backupClient = await this.getBackupClient();

    const indexSettings: RequestParams.IndicesPutIndexTemplate = {
      name: templateName,
      body: mapping,
    };

    try {
      const promises = [client.indices.putIndexTemplate(indexSettings, CLIENT_OPTIONS)];
      if (backupClient) {
        promises.push(backupClient.indices.putIndexTemplate(indexSettings, CLIENT_OPTIONS));
      }

      await Promise.all(
        promises.map((p) =>
          // Intercept errors so we can identify non-blocking issues that should not stop the promise chain.
          p.catch((err) => {
            if (
              getErrorCode(err) === 400 &&
              getErrorType(err) === "resource_already_exists_exception"
            ) {
              return Promise.resolve();
            }
            return Promise.reject(err);
          }),
        ),
      );
    } catch (error) {
      logElasticError(this.getCtx(), "Error creating ES index template.", error);
      throw formatElasticError(error);
    }
  }

  public async DeleteIndexTemplate(templateName: string): Promise<void> {
    const client = await this.getClient();
    const backupClient = await this.getBackupClient();

    const indexSettings: RequestParams.IndicesDeleteIndexTemplate = {
      name: templateName,
    };

    try {
      const promises = [client.indices.deleteIndexTemplate(indexSettings, CLIENT_OPTIONS)];
      if (backupClient)
        promises.push(backupClient.indices.deleteIndexTemplate(indexSettings, CLIENT_OPTIONS));
      await Promise.all(promises);
    } catch (error) {
      logElasticError(this.getCtx(), "Error deleting ES index template.", error);
      throw formatElasticError(error);
    }
  }

  public async UpdateSettingsOn(settings: IIndicesPutSettings): Promise<void> {
    const client = await this.getClient();
    const backupClient = await this.getBackupClient();

    try {
      const promises = [client.indices.putSettings(settings)];
      if (backupClient) promises.push(backupClient.indices.putSettings(settings));
      await Promise.all(promises);
    } catch (error) {
      logElasticError(this.getCtx(), "Error applying settings to ES index.", error);
      throw formatElasticError(error);
    }
  }

  public async GetAlias(name: string): Promise<IAliasDetails | null> {
    if (CollectionNotAlias.has(name)) {
      return null;
    }
    const idxType = this._cache.get<IndexType>(`index-${name}`);
    if (idxType && idxType != IndexType.alias) {
      // Bypass all of the lookups below if we already know this isn't an alias
      return null;
    }
    let details = this._cache.get<IAliasDetails>(`alias-${name}`);
    if (!details) {
      const client = await this.getClient();
      details = {
        read: [],
        write: null,
      };
      try {
        const results = await client.indices.getAlias({ name });
        this._cache.set(`index-${name}`, IndexType.alias);
        _.forIn(results.body, (value, key) => {
          const isWrite = _.get(value, `aliases.${name}.is_write_index`);
          if (isWrite) {
            // @ts-expect-error TS18048
            details.write = key;
          } else {
            // @ts-expect-error TS18048
            details.read.push(key);
          }
          // Make sure we keep track of this as a known index, too
          this._cache.set(`index-${key}`, IndexType.index);
        });
      } catch (error) {
        if (getErrorCode(error) === 404) {
          this._cache.set(`index-${name}`, IndexType.notFound);
          return null;
        }

        logElasticError(this.getCtx(), "Error getting alias info", error, { alias: name });
        throw formatElasticError(error);
      }
      this._cache.set(`alias-${name}`, details);
    }
    return details;
  }

  /**
   * Expands alias(es) or indexes into a list of indexes
   */
  public async ExpandAlias(aliasName: string | string[]): Promise<string[]> {
    const aliasNames: string[] = _.isString(aliasName)
      ? [aliasName as string]
      : (aliasName as string[]);
    const indexSet = new Set<string>();
    for (const index of aliasNames) {
      const alias = await this.GetAlias(index);
      if (alias) {
        if (alias?.read) {
          alias.read.forEach((item) => indexSet.add(item));
        }
        if (alias?.write) {
          indexSet.add(alias.write);
        }
      } else {
        // Not an alias; just add it to the list
        indexSet.add(index);
      }
    }
    return [...indexSet];
  }

  public async DeleteIndexAlias(indexName: string, aliasName: string): Promise<IAliasDetails> {
    const client = await this.getClient();
    const backupClient = await this.getBackupClient();

    const params: RequestParams.IndicesDeleteAlias = {
      name: aliasName,
      index: indexName,
    };

    const promises = [client.indices.deleteAlias(params)];
    if (backupClient) promises.push(backupClient.indices.deleteAlias(params));
    await Promise.all(promises);

    this._cache.del(`alias-${aliasName}`);
    // @ts-expect-error TS2322
    return this.GetAlias(aliasName);
  }

  public async AddIndexAlias(
    indexName: string,
    aliasName: string,
    isWriteIndex = false,
  ): Promise<IAliasDetails> {
    const client = await this.getClient();
    const backupClient = await this.getBackupClient();

    const params: RequestParams.IndicesUpdateAliases = {
      body: {
        actions: [
          {
            add: {
              alias: aliasName,
              index: indexName,
              is_write_index: isWriteIndex,
            },
          },
        ],
      },
    };
    // We can only have one write index, so if we're updating this value we will
    // need to tell ES to remove the flag from any existing write index
    if (isWriteIndex) {
      const alias = await this.GetAlias(aliasName);
      if (alias?.write && alias.write != indexName) {
        // need the <any> to work around a typescript misinterpretation
        (params.body as any).actions.push({
          add: { alias: aliasName, index: alias.write, is_write_index: false },
        });
      }
    }

    const promises = [client.indices.updateAliases(params)];
    if (backupClient) promises.push(backupClient.indices.updateAliases(params));
    await Promise.all(promises);

    this._cache.del(`alias-${aliasName}`);
    // @ts-expect-error TS2322
    return this.GetAlias(aliasName);
  }

  // @ts-expect-error TS2366
  public async DeleteItem(itemID: string, indexName?: string): Promise<IApiResponse> {
    const config: IElasticConfig = await this.getConfig();
    const client = await this.getClient(config);
    const backupClient = await this.getBackupClient();

    const deleteParams: RequestParams.Delete = {
      // @ts-expect-error TS2322
      index: null,
      id: itemID,
      refresh: "wait_for",
    };
    // Delete items from elastic cluster
    try {
      const promises: Promise<IApiResponse>[] = [];
      const indexes = await this.ExpandAlias(indexName || config.indexName);
      for (const index of indexes) {
        deleteParams.index = index;

        promises.push(client.delete(deleteParams, CLIENT_OPTIONS));
        if (backupClient) {
          promises.push(backupClient.delete(deleteParams, CLIENT_OPTIONS));
        }
      }
      const results = await Promise.all(promises);
      // @ts-expect-error TS2322
      return results?.[0];
    } catch (error) {
      logElasticError(this.getCtx(), "Error deleting item from elastic:", error, { deleteParams });
    }
  }

  public async DeleteAllIndexData(indexName: string): Promise<void> {
    try {
      const client = await this.getClient();
      const backupClient = await this.getBackupClient();
      const promises: Promise<IApiResponse>[] = [];
      const indexes = await this.ExpandAlias(indexName);
      for (const index of indexes) {
        const deleteQueryParams: RequestParams.DeleteByQuery = {
          index,
          refresh: true,
          body: { query: { match_all: {} } },
        };
        promises.push(client.deleteByQuery(deleteQueryParams, CLIENT_OPTIONS));
        if (backupClient) {
          promises.push(backupClient.deleteByQuery(deleteQueryParams, CLIENT_OPTIONS));
        }
      }
      await Promise.all(promises);
    } catch (err) {
      logElasticError(this.getCtx(), "Error deleting elastic for rule items", err);
      throw err;
    }
  }

  public async DeleteItemsByQuery(
    indexName: string,
    body: IESRequestBody,
    refresh = true,
  ): Promise<void> {
    try {
      const client = await this.getClient();
      const backupClient = await this.getBackupClient();
      const promises: Promise<IApiResponse>[] = [];
      const indexes = await this.ExpandAlias(indexName);
      for (const index of indexes) {
        const deleteQueryParams: RequestParams.DeleteByQuery = {
          index,
          refresh,
          body,
        };
        promises.push(client.deleteByQuery(deleteQueryParams, CLIENT_OPTIONS));
        if (backupClient) {
          promises.push(backupClient.deleteByQuery(deleteQueryParams, CLIENT_OPTIONS));
        }
      }

      await Promise.all(
        promises.map((p) =>
          // Intercept errors so we can identify non-blocking issues that should not stop the promise chain.
          p.catch((err) => {
            if (getErrorCode(err) === 409) {
              logElasticError(this.getCtx(), "Error deleting items by query", err);
              return Promise.resolve();
            }
            return Promise.reject(err);
          }),
        ),
      );
    } catch (err) {
      logElasticError(this.getCtx(), "Error deleting items by query", err);
      throw formatElasticError(err);
    }
  }

  public async UpdateItemsByQuery(
    indexName: string,
    body: IESRequestBody,
    refresh = true,
  ): Promise<IApiResponse> {
    try {
      const client = await this.getClient();
      const backupClient = await this.getBackupClient();
      const indexes = await this.ExpandAlias(indexName);
      const updateQueryParams: RequestParams.UpdateByQuery = {
        index: indexName,
        refresh,
        body,
      };
      let results;
      await Utils.retry(
        async () => {
          const promises: Promise<IApiResponse>[] = [];
          indexes.forEach(() => {
            promises.push(client.update_by_query(updateQueryParams, CLIENT_OPTIONS));
            if (backupClient) {
              promises.push(backupClient.update_by_query(updateQueryParams, CLIENT_OPTIONS));
            }
          });
          results = await Promise.all(promises);
        },
        (ex) => getErrorCode(ex) === 409 && (updateQueryParams.refresh = true),
        3,
      );
      if (results) {
        // Because we might be updating multiple indexes, do our
        // best to find a result that actually changed something.
        for (const result of results) {
          if (result?.body?.updated) {
            return result;
          }
        }
        // Otherwise, fall back to the first result.
        return results[0];
      }
      // @ts-expect-error TS2322
      return null;
    } catch (err) {
      logElasticError(this.getCtx(), "Error updating items by query", err);
      throw formatElasticError(err);
    }
  }

  public async handleRefresh(indexName?: string): Promise<void> {
    try {
      const config = await this.getConfig();
      const client = await this.getClient();
      const backupClient = await this.getBackupClient();
      this._cache.flushAll();

      const promises: Promise<IApiResponse>[] = [
        client.indices.refresh({ index: indexName || config.indexName }),
      ];

      if (backupClient) {
        promises.push(backupClient.indices.refresh({ index: indexName || config.indexName }));
      }

      await Promise.all(promises);
    } catch (error) {
      logElasticError(this.getCtx(), "Failed to refresh", error);
    }
  }

  /**
   *
   * @returns Wrapper around create - will fail if item exists
   */
  public async CreateItem<T extends ISaveItem>(
    indexName: string,
    body: T,
    version?: number,
  ): Promise<IApiResponse> {
    return this._SaveItem(indexName, body, "create", version);
  }

  /**
   *
   * @returns Wrapper around index (save) that also logs query metrics
   */
  public async SaveItem<T extends ISaveItem>(
    indexName: string,
    body: T,
    version?: number,
  ): Promise<IApiResponse> {
    return this._SaveItem(indexName, body, "index", version);
  }

  /**
   *
   * @returns Wrapper around index (save) that also logs query metrics
   */
  // eslint-disable-next-line max-params
  protected async _SaveItem<T extends ISaveItem>(
    indexName: string,
    body: T,
    op_type?: "index" | "create",
    version?: number,
  ): Promise<IApiResponse> {
    const client = await this.getClient();
    const backupClient = await this.getBackupClient();

    const params: RequestParams.Index<T> = {
      index: indexName,
      id: body.ID,
      op_type, // upsert (if create put fails on replace)
      refresh: "wait_for", // force update so immediately available for query
      body,
    };

    if (version) {
      params.version = version;
      params.version_type = "external";
    }

    const promises: Promise<IApiResponse>[] = [client.index(params, CLIENT_OPTIONS)];
    if (backupClient) {
      promises.push(backupClient.index(params, CLIENT_OPTIONS));
    }
    const results = await Promise.all(promises);
    const result = results?.[0];

    // Now we check if this was for an alias, and delete the item
    // from any older indexes that are not the primary
    const alias = await this.GetAlias(indexName);
    if (alias?.read) {
      try {
        const deletePromises: Promise<IApiResponse>[] = [];
        for (const index of alias?.read || []) {
          deletePromises.push(this.DeleteItem(index, body.ID));
        }
        await Promise.all(promises);
      } catch (error) {
        // DeleteItem probably already logged this, but let's add our own more
        // specific message as well. This also ensure we catch an exception if
        // that method is changed to throw one.
        logElasticError(this.getCtx(), "Failed to delete item from old index", error);
      }
    }

    // @ts-expect-error TS2322
    return result;
  }

  /**
   * Update document in index. Wrapper around REST update (always immediately consistent)
   * @param indexName - name of index
   * @param id - id of document to update
   * @param body - partial document to update or object with script to execution ({ script })
   * @param version - version of document update
   * @returns - IApiResponse
   */
  // eslint-disable-next-line max-params
  public async UpdateItem(
    indexName: string,
    id: string,
    body: any,
    version?: number,
  ): Promise<IApiResponse> {
    return this.internalUpdateItem(indexName, id, body, true, version);
  }

  /**
   * Update document in index. Wrapper around REST update (always eventually consistent)
   * @param indexName - name of index
   * @param id - id of document to update
   * @param body - partial document to update or object with script to execution ({ script })
   * @param version - version of document update
   * @returns - IApiResponse
   */
  // eslint-disable-next-line max-params
  public async UpdateItemEventual(
    indexName: string,
    id: string,
    body: any,
    version?: number,
  ): Promise<IApiResponse> {
    return this.internalUpdateItem(indexName, id, body, false, version);
  }

  /**
   * Update document in index. Wrapper around REST update.
   * @param indexName - name of index
   * @param id - id of document to update
   * @param body - partial document to update or object with script to execution ({ script })
   * @param immediate - true to force immediate consistency
   * @param version - version of document update
   * @returns - IApiResponse
   */
  // eslint-disable-next-line max-params
  protected async internalUpdateItem(
    indexName: string,
    id: string,
    body: any,
    immediate = true,
    version?: number,
  ): Promise<IApiResponse> {
    const client = await this.getClient();
    const backupClient = await this.getBackupClient();
    const promises: Promise<IApiResponse>[] = [];
    const indexes = await this.ExpandAlias(indexName);
    indexes.forEach(() => {
      const params: RequestParams.Update = {
        index: indexName,
        id,
        refresh: immediate ? "wait_for" : false, // wait_for = force update so immediately available for query
        retry_on_conflict: 3,
        body: {},
      };

      if (version) {
        params.body = {
          script: {
            source:
              "if ( ctx._version <= params.version ) { ctx._source = params.body; ctx._version = params.version; }",
            lang: "painless",
            params: {
              version,
              body,
            },
          },
        };
      } else {
        params.body = _.has(body, "script")
          ? // body looks like request to update item by executing script
            body
          : // update document partially, use 'doc' for it
            { doc: body };
      }

      promises.push(client.update(params));
      if (backupClient) {
        promises.push(backupClient.update(params));
      }
    });

    const results = await Promise.all(promises);
    if (results) {
      // Because we might be updating multiple indexes, do our
      // best to find a result that actually changed something.
      for (const result of results) {
        if (result?.body?.updated) {
          return result;
        }
      }
      // Otherwise, fall back to the first result.
      // @ts-expect-error TS2322
      return results[0];
    }
    // @ts-expect-error TS2322
    return null;
  }

  /**
   *
   * @returns Wrapper around bulk
   */
  public async BulkWrite(params: IBulkWriteParams): Promise<IApiResponse> {
    const client = await this.getClient();
    const backupClient = await this.getBackupClient();

    if (backupClient) {
      const promises: Promise<IApiResponse>[] = [
        client.bulk(params, CLIENT_OPTIONS),
        backupClient.bulk(params, CLIENT_OPTIONS),
      ];

      const results = await Promise.all(promises);

      // @ts-expect-error TS2322
      return results?.[0];
    }

    return client.bulk(params, CLIENT_OPTIONS);
  }

  public async GetIndicesBoost(
    index: string | string[],
    readBoost = 0.8,
    writeBoost = 1,
  ): Promise<null | Record<string, number>[]> {
    const indexes: string[] = _.isString(index) ? [index as string] : (index as string[]);
    const indexMap: Record<string, number> = {}; // start with a map to avoid duplicates

    for (const indexName of indexes) {
      const alias = await this.GetAlias(indexName);
      if (alias?.read?.length) {
        for (const idx of alias.read) {
          indexMap[idx] = readBoost;
        }
      }
      if (alias?.write) {
        indexMap[alias.write] = writeBoost;
      }
    }

    // And then convert/return the map in the appropriate array format
    const indicesBoost: Record<string, number>[] = [];
    _.forIn(indexMap, (value, key) => {
      indicesBoost.push({ [key]: value });
    });
    return indicesBoost || null;
  }

  public async Scroll(scrollParams: RequestParams.Scroll): Promise<IApiResponse> {
    const client = await this.getClient();

    const results = await client.scroll(scrollParams, CLIENT_OPTIONS);
    return results;
  }

  /**
   * Wrapper around search that also logs query metrics so we don't have to
   * duplicate this code in every query method.
   */
  public async Search(
    searchParams: RequestParams.Search,
    _logQuery?: boolean,
  ): Promise<IApiResponse> {
    const client = await this.getClient();

    // add boost for non-write indexes in the alias
    if (searchParams.index) {
      const indicesBoost = await this.GetIndicesBoost(searchParams.index);
      if (indicesBoost) {
        // @ts-expect-error TS18048
        searchParams.body["indices_boost"] = indicesBoost;
      }
    }

    try {
      return await client.search(searchParams, CLIENT_OPTIONS);
    } catch (err) {
      // TODO: submit metric about failed search?
      // We'll let the caller log about the error itself so it can provide a helpful context-aware message.
      throw formatElasticError(err);
    }
  }

  private getOffsetStringFromResultByIndex(results, index: number): string | undefined {
    if (results[index].sort.length === 1) {
      return results[index]?.sort[0]?.toString();
    } else if (results[index].sort.length) {
      return results[index]?.sort.join("|");
    }
  }
}

export { Client, RequestParams } from "@opensearch-project/opensearch";
export { type IElasticConfig, type IElasticClient, type IApiResponse } from "./types";
