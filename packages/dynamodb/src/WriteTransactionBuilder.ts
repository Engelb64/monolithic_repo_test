import type { IAttributeMap, IDBClient, IWriteItem, IWriteTransactionBuilder } from "./types";

export class WriteTransactionBuilder implements IWriteTransactionBuilder {
  private client: IDBClient;
  private items: IWriteItem[] = [];

  constructor(client: IDBClient) {
    this.client = client;
  }

  public getItems() {
    return this.items;
  }

  public delete(
    tableName: string,
    key: IAttributeMap,
    conditions?: IAttributeMap,
  ): IWriteTransactionBuilder {
    this.items.push({
      tableName,
      keyToDelete: key,
      conditions,
    });

    return this;
  }

  public put(
    tableName: string,
    item: IAttributeMap,
    conditions?: IAttributeMap,
  ): IWriteTransactionBuilder {
    this.items.push({
      tableName,
      itemToPut: item,
      conditions,
    });

    return this;
  }

  public write() {
    return this.client.write(...this.items);
  }
}
