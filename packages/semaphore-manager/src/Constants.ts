export const ENV_TTL = "CID_SEMAPHORE_TTL";

export const ENTITY_TYPE = "semaphore";
export const EVENT_TYPE = "update";
export const KEY_NAME = "key";

export const KB = 1024;
export const MAX_DYNAMO_RECORD_LENGTH = 400 * KB;
export const MAX_DYNAMO_STREAM_EVENT_LENGTH = 256 * KB;

export const MINUTE_IN_MILLIS = 60000;
export const HOUR_IN_MILLIS = 60 * MINUTE_IN_MILLIS;
export const MAX_LOCK_DURATION_IN_MILLIS = 2 * HOUR_IN_MILLIS;
export const MAX_LOCK_DURATION_IN_MINUTES = 120;
export const MIN_LOCK_DURATION_IN_MINUTES = 1;

export const MAX_ENTITY_IDS_PER_LOCK_EVENT = 500;
export const MIN_ENTITY_IDS_PER_LOCK_EVENT = 1;
