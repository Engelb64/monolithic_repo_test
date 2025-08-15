import type { IContext } from "@core/common";
import { EventStoreV1, type IDBEventItem } from "@core/dynamodb";

import { JobProjector } from "./projector";
import type { IJobRecord } from "./types";

export class EventStore {
  static async project(
    snapshot: IJobRecord,
    events: IDBEventItem[],
    ctx: IContext,
  ): Promise<IJobRecord> {
    const jobs = await new JobProjector(ctx).project([snapshot], events);
    return jobs?.[0] ?? null;
  }

  public static createEventStore(ctx?: IContext) {
    return new EventStoreV1("job", "ID", "Jobs", this.project.bind(EventStore), ctx);
  }
}
