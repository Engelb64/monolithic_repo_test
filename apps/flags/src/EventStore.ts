import type { IContext } from "@core/common";
import { EventStoreV1, type IDBEventItem } from "@core/dynamodb";

import { entityType } from "./consts";
import { FlagsProjector } from "./FlagsProjector";
import { type IFlag } from "./types/api/Flag";

export async function projectFlagEvent(
  snapshot: IFlag,
  events: IDBEventItem[],
  ctx: IContext,
): Promise<IFlag> {
  const flags = await new FlagsProjector(ctx).project([snapshot], events);
  return flags?.[0] ?? null;
}

class EventStore {
  public static createEventStore(ctx?: IContext) {
    return new EventStoreV1(entityType, "ID", "Flags", projectFlagEvent, ctx);
  }
}

export default EventStore;
