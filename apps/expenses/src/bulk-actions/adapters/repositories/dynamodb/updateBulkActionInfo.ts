import type { DocumentClient } from "aws-sdk/lib/dynamodb/document_client";

import type { BulkActionInfoUpdateRequest } from "../../../controllers/bulkActionInfoUpdate";
import { BulkActionsInfoStatus, type BulkActionInfo } from "../../../types";
import {
  CONDITIONAL_CHECK_FAILED_ERROR_TYPE,
  getBulkActionInfoPrimaryKey,
  UpdateRecordReturnValue,
  type DynamoDBRepository,
} from "./base";

const BULK_ACTION_INFO_UPDATE_EXPRESSION =
  "set userID = :userID, #bulkActionStatus = :status, entities = :entities, completedAtUnix = :completedAtUnix";
const BULK_ACTION_INFO_UPDATE_CONDITION_EXPRESSION =
  "attribute_exists(PK) and attribute_exists(SK) and #bulkActionStatus = :statusStarted";

/**
 * Factory function to create a handler for updating Bulk Action Info records.
 *
 * @param repository - An instance of `DynamoDBRepository` that will be used to interact with the DynamoDB service.
 * @returns A function that takes a `BulkActionInfoUpdateRequest` as a parameter and returns a promise resolving with the updated `BulkActionInfo`.
 *
 * @throws Throws an error if there's an issue updating the record in the repository.
 */
export const updateBulkActionInfoFunc =
  (repository: DynamoDBRepository) =>
  async (request: BulkActionInfoUpdateRequest): Promise<BulkActionInfo> => {
    const updateInput = getBulkActionInfoUpdateInput(request, repository.tableName);

    try {
      const { Attributes } = await repository.client.update(updateInput).promise();
      return Attributes as BulkActionInfo;
    } catch (error) {
      // @ts-expect-error TS18046
      if (error.code === CONDITIONAL_CHECK_FAILED_ERROR_TYPE) {
        throw new Error(
          // @ts-expect-error TS18046
          `BulkActionInfo record doesn't exist or is already completed(cancelled), ${error.message}`,
        );
      }
      throw error;
    }
  };

/**
 * Constructs the input object required by DynamoDB's update operation to update a bulk action info item.
 *
 * @param {BulkActionInfoUpdateRequest} request - The update request containing the new values for the item.
 * @param {string} tableName - The name of the DynamoDB table where the item is stored.
 * @returns {DocumentClient.UpdateItemInput} - The constructed input for the DynamoDB update operation.
 */
export const getBulkActionInfoUpdateInput = (
  request: BulkActionInfoUpdateRequest,
  tableName: string,
): DocumentClient.UpdateItemInput => {
  const { ID, userID, orgID, status, entities } = request;

  const primaryKey = getBulkActionInfoPrimaryKey(orgID, ID);

  const expressionAttributeNames = {
    "#bulkActionStatus": "status",
  };

  const expressionAttributeValues = {
    ":userID": userID,
    ":status": status,
    ":entities": entities,
    ":statusStarted": BulkActionsInfoStatus.STARTED,
    ":completedAtUnix": Date.now(),
  };

  return {
    TableName: tableName,
    Key: primaryKey,
    UpdateExpression: BULK_ACTION_INFO_UPDATE_EXPRESSION,
    ExpressionAttributeNames: expressionAttributeNames,
    ExpressionAttributeValues: expressionAttributeValues,
    ConditionExpression: BULK_ACTION_INFO_UPDATE_CONDITION_EXPRESSION,
    ReturnValues: UpdateRecordReturnValue.ALL_NEW,
  };
};
