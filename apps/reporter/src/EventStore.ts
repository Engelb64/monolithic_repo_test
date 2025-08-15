import type { IContext } from "@core/common";
import { EventStoreV1 } from "@core/dynamodb";

export class EventStore {
  static project() {
    // This function is for writing "snapshots" but we handle that elsewhere so
    // it doesn't actually do anything besides exist to be passed to EventStoreV1.
    return;
  }

  public static createEventStore(ctx?: IContext) {
    return new EventStoreV1("reporter", "orgID", "EventStore", this.project.bind(this), ctx);
  }
}
