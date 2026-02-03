export type IAttributeMap = Record<string, any>;

export type IWriteItem = {
  tableName: string;
  conditions?: IAttributeMap;
  itemToPut?: IAttributeMap;
  keyToDelete?: IAttributeMap;
};

export type IWriteTransactionBuilder = {
  delete(
    tableName: string,
    key: IAttributeMap,
    conditions?: IAttributeMap,
  ): IWriteTransactionBuilder;
  getItems(): IWriteItem[];
  put(tableName: string, item: IAttributeMap, conditions?: IAttributeMap): IWriteTransactionBuilder;
  write(): Promise<void>;
};

export enum SortDirection {
  ASC = "asc",
  DESC = "desc",
}

export type IDBReadOptions = {
  attributes?: string[];
  filter?: IAttributeMap;
  indexName?: string;
  key?: IAttributeMap;
  limit?: number;
  offset?: IAttributeMap;
  sortDirection?: SortDirection;
};

export type IDBClient = {
  // Use transcaction builder
  buildWriteTransaction(): IWriteTransactionBuilder;

  // Get specific items by key
  get<T>(tableName: string, key: IAttributeMap, attributes?: string[]): Promise<T>;

  // Read items by some search criteria
  read<T>(tableName: string, options?: IDBReadOptions, omitConstraints?: boolean): Promise<T[]>;

  // Write 1 or more items as a single transaction
  write(...items: IWriteItem[]): Promise<void>;
};
