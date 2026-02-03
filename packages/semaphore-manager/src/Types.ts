export enum EntityType {
  Expense = "expense",
}

export type Semaphore = {
  entityId: string;
  lockedByUserId: string;
};

export type SemaphoreEventData = {
  entityIds: string[];
  entityType: EntityType;
  isLocked: boolean;
  userId: string;
};

export type Snapshot = {
  dateTimestamp: string;
  lockedEntities: Semaphore[];
};
