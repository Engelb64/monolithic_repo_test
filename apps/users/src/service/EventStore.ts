import type { IContext } from "@core/common";
import { EventStoreV1 } from "@core/dynamodb";

import { USERS_TABLE } from "./Types";

export class EventStore {
  static entityType = "user";
  static keyName = "ID";
  static tableName = USERS_TABLE;

  static project() {
    // This function is for writing "snapshots" but we handle that elsewhere so
    // it doesn't actually do anything besides exist to be passed to EventStoreV1.
    return;
  }

  public static createEventStore(ctx?: IContext) {
    // eslint-disable-next-line @typescript-eslint/unbound-method
    return new EventStoreV1(this.entityType, this.keyName, this.tableName, this.project, ctx);
  }
}
