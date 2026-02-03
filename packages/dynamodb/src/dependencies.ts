import type { IContext } from "@core/common";

import type { EventProjector, EventStoreBase, IDBClient, IDBEventItem } from ".";

// @ts-expect-error TS18048
export const getDBClient = (ctx: IContext) => ctx.params.dbClient as IDBClient;
export const getEventStore = <T>(ctx: IContext) =>
  // @ts-expect-error TS18048
  (ctx.params.eventStore ?? ctx.params.eventStoreClient) as EventStoreBase<T>;
export const getEventProjector = <T>(ctx: IContext) =>
  // @ts-expect-error TS18048
  ctx.params.eventProjector as EventProjector<T>;

export const project = <T>(snapshot: T, events: IDBEventItem[], ctx: IContext): Promise<T> =>
  getEventProjector<T>(ctx).project(snapshot, events);
