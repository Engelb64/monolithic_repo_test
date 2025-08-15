import type { ERR_TYPE } from "./ERR_TYPE";

export type DimensionMeta = Record<string, string>;

export type IExternalField = {
  key: string; // a unique filed identifier (e.g. internal ID) for the field
  meta?: any; // provides any etxra required information for using external field
};

export type IUpdateSourceTypes = {
  error?: string | null;
  errorType?: string | null;
  forceSync?: boolean;
  lastSyncCheck?: string;
  paginationMeta?: Record<string, string> | null;
  pagingStartedAt?: string | null;
  syncDateTime?: string;
  syncEnabled?: boolean;
  synced?: boolean;
};

export type ISourceType = {
  /** Time when sync was successfully completed */
  dateTime: string;
  description: string;
  label: string;
  sourceType: string;
  synced: boolean;
  categorization?: string;
  error?: string | null;
  errorType?: ERR_TYPE | null;
  /** This property is used to force sync process once */
  forceSync?: boolean;
  internalID?: string;
  isNameField?: boolean;
  /**
   * Time when last sync happened without an error. We have to guarantee that any items in a customers
   * ERP system that were modified before this timestamp have been synced into Center. This timestamp
   * should never be updated to a point in time where we cannot make that guarantee.
   *
   * When paging, it should be updated when the last page successfully finishes with the time that the
   * sync started (the time that the first page started syncing).
   *
   * It is also used to detect if pagination froze, for which it might be better to store time of the last
   * request to ERP.
   */
  lastSyncCheck?: string;
  mappingField?: IExternalField;
  mappingName?: string;
  name?: string;
  paginationMeta?: DimensionMeta;
  /**
   * If the dimension is paging, this is the time when the FIRST page was retrieved. It is used to hold
   * the time that a paging sync began so that lastSyncCheck can be updated when a sync finishes
   * successfully with the time that that sync began.
   */
  pagingStartedAt?: string | null;
  prependID?: boolean;
  scriptID?: string;
  sourceField?: IExternalField;
  /** Time when sync was completed, either with success or with an error */
  syncDateTime?: string;
  syncEnabled?: boolean;
  /** Time when autosync was enabled */
  syncEnabledOn?: string | null;
  syncInternalID?: string;
  syncIntervalInMinutes?: number;
  type?: string;
};
