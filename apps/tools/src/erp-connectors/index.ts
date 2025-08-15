import {
  getCtx,
  Services,
  Utils,
  type IApiResponse,
  type IContext,
  type IDependencies,
} from "@core/common";
import type { CenterLogger } from "@core/logger";

export type DimensionMeta = Record<string, string>;

// Copied from apps/erp-connectors/src/lib/connectors/base/ISourceType.ts
export type ISourceType = {
  /** Time when sync was successfully completed */
  dateTime: string;
  description: string;
  label: string;
  sourceType: string;
  synced: boolean;
  categorization?: string;
  error?: string;
  errorType?: string;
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
  mappingName?: string;
  name?: string;
  paginationMeta?: DimensionMeta;
  /**
   * If the dimension is paging, this is the time when the FIRST page was retrieved. It is used to hold
   * the time that a paging sync began so that lastSyncCheck can be updated when a sync finishes
   * successfully with the time that that sync began.
   */
  pagingStartedAt?: string;
  prependID?: boolean;
  scriptID?: string;
  /** Time when sync was completed, either with success or with an error */
  syncDateTime?: string;
  syncEnabled?: boolean;
  /** Time when autosync was enabled */
  syncEnabledOn?: string | null;
  syncInternalID?: string;
  syncIntervalInMinutes?: number;
  type?: string;
};

const callSyncErpDimension = async ({
  ctx,
  dimensionName,
  reset,
}: {
  ctx: IContext;
  dimensionName: string;
  reset: boolean;
}): Promise<boolean> => {
  const request = Utils.getLambdaServiceRequest(
    "erpconnectors",
    3,
    0,
    "POST",
    "/v3.0/dimensions/{dimensionType}",
    ctx,
  );
  request.checkOrg = true;
  request.headers = {
    "X-LogLevel": "verbose",
  };

  request.pathParams = {
    dimensionType: dimensionName,
  };
  request.queryParams = {
    reset,
  };

  const response: { complete: boolean } | undefined = await request.send();
  return response?.complete ?? true; // When something went wrong, don't stay in infinite loop, return complete = true
};

const callGetDimension = async ({
  ctx,
  dimensionName,
}: {
  ctx: IContext;
  dimensionName: string;
}): Promise<ISourceType | null> => {
  const request = Utils.getLambdaServiceRequest(
    "erpconnectors",
    3,
    0,
    "GET",
    "/v3.0/sourcetypes",
    ctx,
  );
  request.checkOrg = true;
  request.headers = {
    "X-LogLevel": "verbose",
  };

  const result: ISourceType[] | null = await request.send();
  return result?.find(({ sourceType }) => sourceType === dimensionName) ?? null;
};

const callPatchDimension = async ({
  ctx,
  dimensionName,
  changes,
}: {
  changes: {
    forceSync: boolean;
    syncEnabled: boolean;
    synced?: boolean;
  };
  ctx: IContext;
  dimensionName: string;
}): Promise<void> => {
  const request = Utils.getLambdaServiceRequest(
    "erpconnectors",
    3,
    0,
    "PATCH",
    "/v3.0/sourcetypes/{sourceType}",
    ctx,
  );
  request.checkOrg = true;
  request.headers = {
    "X-LogLevel": "verbose",
  };

  request.pathParams = {
    sourceType: dimensionName,
  };
  request.body = changes;

  return request.send();
};

export const syncErpDimension = async ({
  dimensionName,
  logger,
  orgID,
  updateJobStatus,
}: {
  dimensionName: string;
  logger: CenterLogger;
  orgID: string;
  updateJobStatus: (status: string) => void;
}) => {
  const dependencies: IDependencies = {
    LambdaServiceRequest: Services.LambdaServiceRequest,
  };
  const ctx = getCtx(undefined, logger, undefined, dependencies);
  ctx.user.orgID = orgID;

  const dimension = await callGetDimension({ ctx, dimensionName });

  logger.info("Existing dimension", dimension);

  if (!dimension) {
    throw new Error(`Dimension ${dimensionName} is not found in org ${orgID}`);
  }

  updateJobStatus("Disabling auto-sync");
  // Make sure auto sync is not running while we are doing manual sync
  await callPatchDimension({
    ctx,
    dimensionName,
    changes: { forceSync: false, synced: dimension?.synced, syncEnabled: false },
  });

  // if there is a pagination metadata,
  // then auto sync is currently in progress for this dimension
  // we need to complete it and only then start over
  let previousSyncComplete = !dimension.paginationMeta;
  let callCount = 0;
  while (!previousSyncComplete) {
    updateJobStatus(`Finishing previous auto-sync. Making ${++callCount}-th call`);
    previousSyncComplete = await callSyncErpDimension({ ctx, dimensionName, reset: false });
  }

  let complete = false;
  callCount = 0;
  while (!complete) {
    updateJobStatus(`Processing full manual sync. Making ${++callCount}-th call`);
    complete = await callSyncErpDimension({ ctx, dimensionName, reset: true });
  }

  updateJobStatus("Restoring auto-sync settings");
  // Restore initial or default auto sync settings
  await callPatchDimension({
    ctx,
    dimensionName,
    changes: {
      forceSync: dimension.forceSync ?? false,
      syncEnabled: dimension.syncEnabled ?? true,
    },
  });

  return "All Done!";
};
