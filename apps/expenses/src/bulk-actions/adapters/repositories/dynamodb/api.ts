import type { DocumentClient } from "aws-sdk/lib/dynamodb/document_client";
import xid from "xid-js";

import type { IContext } from "@core/common";
import { getDBClient } from "@core/dynamodb";
import { EntityType } from "@core/semaphore-manager";

import { BULK_ACTION_INFO_ENTITY_TYPE, EXPENSE_BULK_ACTION_TABLE } from "../../../consts";
import {
  BulkActionsEntityState,
  BulkActionsInfoStatus,
  type BulkActionInfo,
  type BulkActionInfoRecord,
  type GenerateBulkActionInfoRecordInput,
} from "../../../types";
import { getBulkActionInfoPrimaryKey } from "./base";

const BULK_ENTITY_TYPE = EntityType.Expense.toUpperCase();

/**
 * Creates a new bulk action info record in DynamoDB.
 * @param ctx - The context object containing the dbClient and logger.
 * @param bulkActionInfoRecord - The bulk action info record to be created.
 * @returns A Promise that resolves to the created bulk action info record.
 */
export const createBulkActionInfoRecord = async (
  ctx: IContext,
  bulkActionInfoRecord: BulkActionInfoRecord,
) => {
  // @ts-expect-error TS2339
  const { dbClient } = ctx.params;
  ctx.logger.verbose("createBulkActions: creating bulkActionInfo record", { bulkActionInfoRecord });
  return await dbClient.write({
    tableName: EXPENSE_BULK_ACTION_TABLE,
    itemToPut: bulkActionInfoRecord,
  });
};

/**
 * Retrieves a BulkActionInfo record from the database.
 * @param {IContext} ctx - The context object.
 * @param {string} bulkActionInfoID - The ID of the BulkActionInfo record to retrieve.
 * @returns {Promise<[BulkActionInfo, Error | undefined]>} - A promise that resolves to a tuple containing the BulkActionInfo record and an optional error.
 */
export const getBulkActionInfoRecord = async (
  ctx: IContext,
  bulkActionInfoID: string,
): Promise<BulkActionInfo> => {
  // Get Record from DB
  try {
    const data = await getDBClient(ctx).read(EXPENSE_BULK_ACTION_TABLE, {
      key: getBulkActionInfoPrimaryKey(ctx.user.orgID, bulkActionInfoID),
    });

    if (!data.length) {
      const error = new Error(
        `getBulkActionInfoRecord:  BulkActionInfo entry with ID: ${bulkActionInfoID} not found`,
      );
      ctx.logger.error(error.message);
      throw error;
    }
    return data[0] as BulkActionInfo;
  } catch (error) {
    ctx.logger.error("getBulkActionInfoRecord: get BulkActionInfo record  error", { error });
    throw error;
  }
};

/**
 * Updates a BulkActionInfo record in DynamoDB.
 * @param {IContext} ctx - The context object.
 * @param {string} bulkActionsInfoID - The ID of the BulkActionInfo record to update.
 * @param {DocumentClient.UpdateItemInput} [updateItemInput] - Optional UpdateItemInput object to specify additional update parameters.
 * @returns {Promise<[BulkActionInfo, Error | undefined]>} - A Promise that resolves to a tuple containing the updated BulkActionInfo record and an error (if any).
 */
export const updateBulkActionInfoRecord = async (
  ctx: IContext,
  bulkActionsInfoID: string,
  updateItemInput?: DocumentClient.UpdateItemInput,
): Promise<BulkActionInfo> => {
  // @ts-expect-error TS2339
  const { DocumentClientFactory } = ctx.params;
  const dbClient = DocumentClientFactory(ctx);

  const bulkActionParams = {
    TableName: `${EXPENSE_BULK_ACTION_TABLE}_${ctx.env}`,
    Key: {
      PK: `ORGANIZATION#${ctx.user.orgID}`,
      SK: `${BULK_ACTION_INFO_ENTITY_TYPE}#${bulkActionsInfoID}`,
    },
    UpdateExpression: "set completedAtUnix = :completedAtUnix, #s = :status",
    ExpressionAttributeNames: {
      "#s": "status",
    },
    ExpressionAttributeValues: {
      ":completedAtUnix": Date.now(),
      ":status": BulkActionsInfoStatus.CANCELLED,
    },
    ReturnValues: "ALL_NEW",
    ...updateItemInput,
  };

  ctx.logger.verbose("updateBulkActionInfoRecord: updateItemInput", { bulkActionParams });

  try {
    const data = await dbClient.update(bulkActionParams).promise();
    return data.Attributes as BulkActionInfo;
  } catch (error) {
    ctx.logger.error("updateBulkActionInfoRecord: Unable to update BulkActionInfo record ", {
      error,
    });
    throw error;
  }
};

/**
 * Generates a new BulkActionInfoRecord object based on the provided input.
 * @param input - The input object containing the necessary data to generate the BulkActionInfoRecord.
 * @returns A new BulkActionInfoRecord object.
 */
export const generateBulkActionInfoRecord = (
  input: GenerateBulkActionInfoRecordInput,
): BulkActionInfoRecord => {
  const bulkActionInfoID = xid.next();
  const {
    ctx,
    executionID,
    entities,
    action,
    alias,
    status = BulkActionsInfoStatus.STARTED,
  } = input;
  const { ID, orgID } = ctx.user;

  return {
    PK: `ORGANIZATION#${orgID}`,
    SK: `${BULK_ACTION_INFO_ENTITY_TYPE}#${bulkActionInfoID}`,
    ID: bulkActionInfoID,
    entityType: BULK_ACTION_INFO_ENTITY_TYPE,
    startedAtUnix: Date.now(),
    bulkEntityType: BULK_ENTITY_TYPE,
    entities: generateBulkActionInfoEntities(entities, status),
    status,
    userID: ID,
    orgID,
    executionID,
    action,
    alias,
  };
};

export const generateBulkActionInfoEntities = (
  entities: string[],
  status: BulkActionsInfoStatus,
): Record<string, BulkActionsEntityState> =>
  entities.reduce((acc, curr) => {
    acc[curr] =
      status === BulkActionsInfoStatus.STARTED
        ? BulkActionsEntityState.PROCESSING
        : BulkActionsEntityState.CANCELLED;
    return acc;
  }, {});
