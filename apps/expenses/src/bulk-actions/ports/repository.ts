import type { BulkActionInfoUpdateRequest } from "../controllers/bulkActionInfoUpdate";
import type { BulkActionInfo } from "../types";

/**
 * `IRepository` provides an abstraction over a data repository,
 * offering methods to update information related to bulk actions.
 */
export type IRepository = {
  /**
   * Updates bulk action information in the repository.
   *
   * @param BulkActionInfoUpdateRequest - The request for updating bulk action info record.
   * @returns A promise that resolves to the updated `BulkActionInfo` object.
   */
  updateBulkActionInfo: (request: BulkActionInfoUpdateRequest) => Promise<BulkActionInfo>;
};
