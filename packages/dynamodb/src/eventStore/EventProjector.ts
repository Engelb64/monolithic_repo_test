import type { IContext } from "@core/common";

import type { IDBEventItem } from "./types";

type TProjectionFunctionMap = Record<
  string,
  Record<
    string,
    {
      handler: Function;
    }
  >
>;

export class EventProjector<T> {
  // @ts-expect-error TS2322
  ctx: IContext = null;
  // @ts-expect-error TS2322
  projection: T = null;
  projectionFunctions: TProjectionFunctionMap = {};

  constructor(ctx?: IContext) {
    if (ctx) this.setCtx(ctx);
  }

  setCtx(ctx: IContext): void {
    this.ctx = ctx;
  }

  on(entityType: string, eventType: string, handler: Function): void {
    /*
		 The shape of the projectionFunctions map is:
		 {
			"flags": { "upsert": { "handler": handler } },
		 }
		 */

    //Entity and event types are always stored in lower case.
    entityType = entityType.toLowerCase();
    eventType = eventType.toLowerCase();

    if (!this.projectionFunctions[entityType]) this.projectionFunctions[entityType] = {};

    // @ts-expect-error TS2532
    this.projectionFunctions[entityType][eventType] = { handler };
  }

  next(event: IDBEventItem) {
    //Entity and event types are always stored in lower case.
    const entityType = (event?.entityType ?? "").toLowerCase();
    const eventType = (event?.eventType ?? "").toLowerCase();

    // gracefully handle older data that is not projector-aware
    if (!entityType || !eventType) {
      this.ctx?.logger?.warn(
        "Safely ignoring legacy projection event. Update data to ensure integrity.",
        { event },
      );
      return;
    }
    const handler = this.projectionFunctions?.[entityType]?.[eventType]?.handler;

    return handler?.call(this, event.data);
  }

  async project(snapshot: T, events: IDBEventItem[]) {
    if (snapshot) this.projection = snapshot;

    for (const event of events) {
      await this.next(event);
    }
    return this.projection;
  }
}
