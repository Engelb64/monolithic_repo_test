import { DynamoDB } from "aws-sdk";
import type { DocumentClient } from "aws-sdk/lib/dynamodb/document_client";

import { BULK_ACTION_INFO_ENTITY_TYPE } from "../../../consts";
import type { BulkActionInfoUpdateRequest } from "../../../controllers/bulkActionInfoUpdate";
import type { IRepository } from "../../../ports/repository";
import type { BulkActionInfo } from "../../../types";
import { updateBulkActionInfoFunc } from "./updateBulkActionInfo";

export const CONDITIONAL_CHECK_FAILED_ERROR_TYPE = "ConditionalCheckFailedException";

/**
 * Dependencies required for DynamoDBRepository
 *
 * @property {DocumentClient.DocumentClientOptions & DynamoDB.Types.ClientConfiguration} options - The optional configuration for the AWS DynamoDB client.
 * @property {string} tableName - The name for the DynamoDB table.
 */
export type DynamoDBRepoDependencies = {
  tableName: string;
  options?: DocumentClient.DocumentClientOptions & DynamoDB.Types.ClientConfiguration;
};

/**
 * `DynamoDBRepository` implements the `IRepository` interface to provide a concrete repository
 * that interacts with AWS DynamoDB for persisting and retrieving bulk action information.
 */
export class DynamoDBRepository implements IRepository {
  /**
   * Represents the AWS DynamoDB client to communicate with the AWS DynamoDB service.
   */
  client: DynamoDB.DocumentClient;

  /**
   * Stores the name for the DynamoDB table to which actions will be forwarded to.
   */
  tableName: string;

  constructor(deps: DynamoDBRepoDependencies) {
    const { options, tableName } = deps;

    this.client = new DynamoDB.DocumentClient(options);
    this.tableName = tableName;

    this.updateBulkActionInfo = updateBulkActionInfoFunc(this);
  }

  /**
   * Updates bulk action information in the repository.
   *
   * @param BulkActionInfoUpdateRequest - The request for updating bulk action info record.
   * @returns A promise that resolves to the updated `BulkActionInfo` object.
   */
  updateBulkActionInfo: (request: BulkActionInfoUpdateRequest) => Promise<BulkActionInfo>;
}

export const getBulkActionInfoPrimaryKey = (
  orgID: string,
  bulkActionsInfoID: string,
): DynamoDB.DocumentClient.Key => {
  return {
    PK: `ORGANIZATION#${orgID}`,
    SK: `${BULK_ACTION_INFO_ENTITY_TYPE}#${bulkActionsInfoID}`,
  };
};

/**
 * Enum defining possible return values for update operations on a record in DynamoDB.
 * This enumeration maps to the `ReturnValues` parameter options when using the update method.
 *
 * @enum {string}
 *
 * @property NONE - Indicates that no return values are to be returned.
 * @property ALL_OLD - Returns all of the attributes of the item before the update.
 * @property UPDATED_OLD - Returns only the updated attributes before they were updated.
 * @property ALL_NEW - Returns all of the attributes of the item after the update.
 * @property UPDATED_NEW - Returns only the attributes that were updated, after the update.
 */
export enum UpdateRecordReturnValue {
  NONE = "NONE",
  ALL_OLD = "ALL_OLD",
  UPDATED_OLD = "UPDATED_OLD",
  ALL_NEW = "ALL_NEW",
  UPDATED_NEW = "UPDATED_NEW",
}
