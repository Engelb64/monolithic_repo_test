import type { ApiResponse, RequestParams } from "@opensearch-project/opensearch";

import type { IContext } from "@core/common";

export type IElasticConfig = {
  elasticClusterUri: string;
  indexName: string;
  rejectUnauthorized: boolean;
  elasticBackupClusterUri?: string;
  excludeFields?: string[];
};

export type IApiResponse<TBody = Record<string, any>> = {} & ApiResponse<TBody>;

export type IIndicesPutSettings = {} & RequestParams.IndicesPutSettings;

/** This interface ensures that anything passed to IElasticClient.SaveItem has an ID property */
export type ISaveItem = {
  ID: string;
};

export type IAliasDetails = {
  read: string[]; // List of read-indexes under this alias
  write: string | null; // The write index for this alias, if it has one
};

export type IESRequestBody = Record<string, any>;

export type IESPagedQuery<TBody = Record<string, any>> = {
  from: number;
  isReversed: boolean;
  rawQuery: TBody;
  size: number;
};

export type IESPagedResponse<T> = {
  items: T[];
  // Back offset should not exist on first page or when number of items is less then limit
  backOffset?: string;
  // Offset, can be called forward offset too, should not exist on last page or when number of items is less then limit
  offset?: string;
  totalCount?: number;
};

export type IBulkWriteParams = {} & RequestParams.Bulk;

export type IElasticClient = {
  BulkWrite(params: IBulkWriteParams): Promise<IApiResponse>;

  CheckIndex(indexName: string): Promise<IApiResponse<boolean>>;

  CreateIndex(indexName: string, mapping: any): Promise<void>;

  CreateItem<T extends ISaveItem>(
    indexName: string,
    body: T,
    version?: number,
  ): Promise<IApiResponse>;

  DeleteAllIndexData(indexName: string): Promise<void>;

  DeleteIndex(indexName: string): Promise<void>;

  DeleteItem(itemID: string, indexName?: string): Promise<IApiResponse>;

  DeleteItemsByQuery(indexName: string, body: any, refresh?: boolean): Promise<void>;

  EnsureIndexExists(indexName: string, mapping: any): Promise<void>;

  SaveItem<T extends ISaveItem>(
    indexName: string,
    body: T,
    version?: number,
  ): Promise<IApiResponse>;

  Search(searchParams: RequestParams.Search, logQuery?: boolean): Promise<IApiResponse>;

  // always immediately consistent
  UpdateItem(indexName: string, id: string, body: any, version?: number): Promise<IApiResponse>;

  // don't force immediate consistency
  UpdateItemEventual(
    indexName: string,
    id: string,
    body: any,
    version?: number,
  ): Promise<IApiResponse>;

  UpdateItemsByQuery(indexName: string, body: any, refresh?: boolean): Promise<IApiResponse>;

  UpdateSettingsOn(settings: IIndicesPutSettings): Promise<void>;

  WaitForReadyStatus(indexName: string): Promise<boolean>;

  getCtx(): IContext;

  handleRefresh(): Promise<void>;

  setConfig(config: string): void;

  setCtx(ctx: IContext): void;
};
