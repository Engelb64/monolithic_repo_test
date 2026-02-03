import type { IContext } from "@core/common";

export type IDBEventItem<T = any> = {
  data: T;
  eventType: string;
  key: string;
  timeStamp: string;
  alias?: string;
  /** Note added to soft-delete metadata */
  deleteNote?: string;
  entityIDTimeStamp?: string;
  entityType?: string;
  entityTypeTimeStamp?: string;
  immediate?: string | boolean;
  /** @deprecated */
  orgID?: string;
  skip?: boolean;
};

export type ProjectEventType<T, EventDataType = any> = (
  snapshot: T,
  events: IDBEventItem<EventDataType>[],
  ctx: IContext,
) => T | Promise<T>;

export const isDBEventItem = (event: unknown): event is IDBEventItem => {
  return Boolean((event as IDBEventItem)?.eventType && (event as IDBEventItem)?.entityType);
};
