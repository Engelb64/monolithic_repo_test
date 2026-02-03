import type * as aws from "aws-sdk";
import { DynamoDB } from "aws-sdk";
import type { DocumentClient } from "aws-sdk/lib/dynamodb/document_client";

import type { DefaultApprover, DefaultApproverStatus } from "@core/center-sdk";
import { DateTime, Utils } from "@core/common";
import {
  SortDirection,
  type IDBClient,
  type IDBReadOptions,
  type IWriteItem,
  type IWriteTransactionBuilder,
} from "@core/dynamodb";
import type { ILogger } from "@core/logger";

import { getEnvVar } from "../../../cmd/common";
import type { IRepository } from "../../../ports/repository";
import type { DynamoRecord, DynamoRecordGSI1 } from "../types/base";
import {
  DEFAULT_APPROVER_EFFECTIVE_DATE_KEY_CONST,
  DEFAULT_APPROVER_ENTITY_TYPE,
  DEFAULT_APPROVER_ID_KEY_CONST,
  DEFAULT_APPROVER_STATUS_KEY_CONST,
  DEFAULT_APPROVER_UPDATED_AT_KEY_CONST,
  DEFAULT_APPROVER_USERID_KEY_CONST,
  type DefaultApproverRecord,
} from "../types/defaultApprover";

/**
 * Dependencies required for DynamoDBRepository
 *
 * @property {DocumentClient.DocumentClientOptions & DynamoDB.Types.ClientConfiguration} options - The optional configuration for the AWS DynamoDB client.
 * @property {string} tableName - The name for the DynamoDB table.
 */
export type DynamoDBRepoDependencies = {
  coreDbClient: IDBClient;
  logger: ILogger;
  tableName: string;
  options?: DocumentClient.DocumentClientOptions & DynamoDB.Types.ClientConfiguration;
};

type GetKeysFromEffective = GetKeysBaseInput & {
  effectiveDate: string;
};

type GetKeysBaseInput = {
  id: string;
  orgId: string;
  status: string;
  updatedAt: string;
  userId: string;
};

export type GetDefaultApproverInput = {
  orgID: string;
  userID: string;
};

export type GetDefaultApproverAfterInput = GetDefaultApproverInput & {
  updatedAfter?: string;
};

/**
 * `DynamoDBRepository` implements the `IRepository` interface to provide a concrete repository
 * that interacts with AWS DynamoDB for persisting and retrieving default approvers.
 */
export class DynamoDBRepository implements IRepository {
  /**
   * Represents the AWS DynamoDB client to communicate with the AWS DynamoDB service.
   */
  client: DynamoDB.DocumentClient;

  coreDbClient: IDBClient;

  transactionBuilder: IWriteTransactionBuilder;

  /**
   * Stores the base name for the DynamoDB table to which actions will be forwarded to.
   * For use with coreDbClient (center wrapper for dynamo) when ctx is available
   */
  baseTableName: string;

  /**
   * Stores the table name with appended environment for the DynamoDB table to which actions will be forwarded to.
   * For use with base dynamo client
   */
  tableNameWithEnv: string;

  /**
   * Provides logger.
   */
  logger: ILogger;

  itemsToWrite: boolean;

  constructor(deps: DynamoDBRepoDependencies) {
    const { options, tableName, logger, coreDbClient } = deps;

    this.client = new DynamoDB.DocumentClient(options);
    this.baseTableName = tableName;
    this.tableNameWithEnv = `${tableName}_${getEnvVar("ENV")}`;
    this.logger = logger;
    this.coreDbClient = coreDbClient;
    this.transactionBuilder = this.coreDbClient.buildWriteTransaction();
    this.itemsToWrite = false;
  }

  transactionPut = (defaultApprover: DefaultApprover) => {
    const defaultApproverRecord = this.generateDefaultApproverRecord(defaultApprover);

    this.transactionBuilder.put(this.baseTableName, defaultApproverRecord);
    return defaultApproverRecord as DefaultApprover;
  };

  transactionDelete = (defaultApprover: DefaultApprover) => {
    const defaultApproverRecord = this.generateDefaultApproverRecord(defaultApprover);

    this.transactionBuilder.delete(this.baseTableName, defaultApproverRecord);
    return defaultApproverRecord as DefaultApprover;
  };

  transactionWrite = async () => {
    const items = this.transactionBuilder.getItems();

    this.logger.info("transaction write items: ", items);

    if (items.length) {
      try {
        await this.transactionBuilder.write();
      } catch (err) {
        this.logger.error(
          "failed to write default approver transaction: ",
          err,
          "items that failed: ",
          items,
        );
        throw err;
      }
    } else {
      this.logger.verbose("No items to write in transaction");
    }

    return;
  };

  transactionGetItems = () => {
    const approvers: DefaultApprover[] = this.transactionBuilder
      .getItems()
      .map((item) => item.itemToPut as DefaultApprover);
    return approvers;
  };

  /**
   * Retrieves a DefaultApprover record from the database.
   * @param {string} orgId - org id of the default approver record to retrieve.
   * @param {string} userId - user id of the default approver record to retrieve.
   * @param {string} id - id of the default approver record to retrieve.
   * @returns {Promise<[DefaultApprover, Error | undefined]>} - A promise that resolves to a tuple containing the DefaultApprover record and an optional error.
   */
  getCurrentDefaultApproverRecord = async ({
    orgID,
    userID,
  }: GetDefaultApproverInput): Promise<DefaultApprover | null> => {
    try {
      const manualRecord = await this.getCurrentManualDefaultApproverRecord({ orgID, userID });

      const latestScheduledRecord = await this.getLatestProcessedScheduleDefaultApproverRecord({
        orgID,
        userID,
        updatedAfter: manualRecord?.updatedAt,
      });

      // select current default approver between effective schedule and
      // manual (or scheduled without effective data) default approver
      // Effective schedule if returned is guaranteed to be not obsolete,
      // because we passed creation time of most recently created "baseline" schedule into createdAfter
      const defaultApprover = latestScheduledRecord ?? manualRecord;

      if (!defaultApprover) {
        this.logger.info("No current default approver record found");
        return null;
      }

      return defaultApprover as DefaultApprover;
    } catch (err) {
      this.logger.error("getCurrentDefaultApproverRecord: get DefaultApprover record error", err);
      throw err;
    }
  };

  /**
   * Retrieves a DefaultApprover record from the database.
   * @param {string} orgId - org id of the default approver record to retrieve.
   * @param {string} userId - user id of the default approver record to retrieve.
   * @param {string} id - id of the default approver record to retrieve.
   * @returns {Promise<[DefaultApprover, Error | undefined]>} - A promise that resolves to a tuple containing the DefaultApprover record and an optional error.
   */
  getCurrentManualDefaultApproverRecord = async ({
    orgID,
    userID,
  }: GetDefaultApproverInput): Promise<DefaultApprover | null> => {
    try {
      const keys = this.getBeginsWithDefaultApproverGSI1Key(orgID, userID, "PROCESSED");

      const options: IDBReadOptions = {
        indexName: "GSI1",
        sortDirection: SortDirection.DESC,
        key: {
          "GSI1-PK": keys["GSI1-PK"],
          "GSI1-SK": {
            begins_with: keys["GSI1-SK"],
          },
        },
      };

      const data = await this.coreDbClient.read<DefaultApproverRecord>(this.baseTableName, options);

      if (!data.length) {
        this.logger.verbose("getCurrentDefaultApproverRecord: get record entries not found");
        return null;
      }

      return data[0] as DefaultApprover;
    } catch (err) {
      this.logger.error("getCurrentDefaultApproverRecord: get DefaultApprover record error", err);
      throw err;
    }
  };

  /**
   * Retrieves latest processed Schedule DefaultApprover records from the database.
   * @param {string} orgID - relevant organization id.
   * @param {string} userID - The ID of the User record to retrieve.
   * @param {string} updatedAfter - only retrieve records after date. intended to be the dateTime of the last manual record
   * @returns {Promise<DefaultApprover | null>} - A promise that resolves to a tuple containing the DefaultApprover record and an optional error.
   */
  getLatestProcessedScheduleDefaultApproverRecord = async ({
    orgID,
    userID,
    updatedAfter,
  }: GetDefaultApproverAfterInput): Promise<DefaultApprover | null> => {
    try {
      const keys = this.getBeginsWithDefaultApproverGSI1KeyFromEffectiveDate(
        orgID,
        userID,
        "PROCESSED",
      );

      const options: IDBReadOptions = {
        indexName: "GSI1",
        sortDirection: SortDirection.DESC,
        key: {
          "GSI1-PK": keys["GSI1-PK"],
          "GSI1-SK": {
            begins_with: keys["GSI1-SK"],
          },
        },
        // if updatedAfter is passed, we want to get only records
        // that were updated after that date and time (or at least at the same time)
        // limit does not work together with filter - DynamoDB applies limit before filter!
        ...(updatedAfter ? { filter: { updatedAt: { ">=": updatedAfter } } } : { limit: 1 }),
      };

      const data = await this.coreDbClient.read<DefaultApproverRecord>(this.baseTableName, options);

      if (!data.length) {
        this.logger.verbose("getCurrentDefaultApproverRecord: get record entries not found");
        return null;
      }

      return data[0] as DefaultApprover;
    } catch (error) {
      this.logger.error(
        "getPendingScheduleDefaultApproverRecords: get DefaultApprover Pending Schedule records error",
        error,
      );
      throw error;
    }
  };

  /**
   * Retrieves all Pending Schedule DefaultApprover records from the database.
   * @param {string} orgID - relevant organization id.
   * @param {string} defaultApproverID - The ID of the DefaultApprover User record to retrieve.
   * @returns {Promise<[DefaultApprover, Error | undefined]>} - A promise that resolves to a tuple containing the DefaultApprover record and an optional error.
   */
  getPendingScheduleDefaultApproverRecords = async ({
    orgID,
    userID,
  }: GetDefaultApproverInput): Promise<DefaultApprover[]> => {
    try {
      const keys = this.getBeginsWithDefaultApproverGSI1KeyStatus(orgID, userID, "PENDING");

      const options: IDBReadOptions = {
        indexName: "GSI1",
        sortDirection: SortDirection.DESC,
        key: {
          "GSI1-PK": keys["GSI1-PK"],
          "GSI1-SK": {
            begins_with: keys["GSI1-SK"],
          },
        },
      };

      const data = await this.coreDbClient.read<DefaultApproverRecord>(this.baseTableName, options);

      return data.map((record) => record as DefaultApprover);
    } catch (error) {
      this.logger.error(
        "getPendingScheduleDefaultApproverRecords: get DefaultApprover Pending Schedule records error",
        error,
      );
      throw error;
    }
  };

  /**
   * Retrieves a DefaultApprover record from the database.
   * @param {string} orgID - relevant organization id
   * @param {string} defaultApproverID - The ID of the DefaultApprover User record to retrieve.
   * @returns {Promise<[DefaultApprover, Error | undefined]>} - A promise that resolves to a tuple containing the DefaultApprover record and an optional error.
   */
  getDefaultApproverRecord = async ({
    orgID,
    userID,
  }: GetDefaultApproverInput): Promise<DefaultApprover> => {
    try {
      const data = await this.coreDbClient.read<DefaultApproverRecord>(this.baseTableName, {
        key: this.getDefaultApproverPrimaryKey(orgID, userID),
      });

      if (!data.length) {
        const error = new Error("getDefaultApproverRecord:  DefaultApprover entry not found");
        this.logger.error(error.message);
        throw error;
      }

      return data[0] as DefaultApprover;
    } catch (error) {
      this.logger.error("getDefaultApproverRecord: get DefaultApprover record  error", error);
      throw error;
    }
  };

  /**
   * Updates a default record in DynamoDB.
   * @param defaultApproverRecord - The default approver record to be created.
   * @returns A Promise that resolves to the created default approver record.
   */
  updateDefaultApprover = async (defaultApprover: DefaultApprover) => {
    const defaultApproverRecord = this.generateDefaultApproverRecord(defaultApprover);

    try {
      await this.client
        .put({
          TableName: this.baseTableName,
          Item: defaultApproverRecord,
        })
        .promise();

      return defaultApprover;
    } catch (error) {
      if (isConditionalException(error)) {
        throw new Error(
          `DefaultApprover record failed to update or already existed, ${error.message}`,
        );
      }
      throw error;
    }
  };

  /**
   * Updates a default record in DynamoDB.
   * @param defaultApproverRecord - The default approver record to be created.
   * @returns A Promise that resolves to the created default approver record.
   */
  updateDefaultApproverStatusToProcessed = async (defaultApprover: DefaultApprover) => {
    // set to processed before generating record so that indexes get correct status as well
    defaultApprover.status = "PROCESSED";
    const defaultApproverRecord = this.generateDefaultApproverRecord(defaultApprover);

    const item: IWriteItem = {
      tableName: this.baseTableName,
      itemToPut: defaultApproverRecord,
      conditions: {
        status: "PENDING",
      },
    };

    try {
      await this.coreDbClient.write(item);

      return defaultApprover;
    } catch (error) {
      if (isConditionalException(error)) {
        // if record already set to PROCESSED then we don't need to update
        // we don't want to throw error as the event bridge scheduler will retry in case of failure.
        this.logger.info(
          `DefaultApprover record failed to update or already existed, ${error.message}`,
        );

        return defaultApprover;
      }

      throw error;
    }
  };

  /**
   * Creates a new default record in DynamoDB.
   * @param defaultApprover - The default approver to be created.
   * @returns A Promise that resolves to the created default approver.
   */
  createDefaultApprover = async (defaultApprover: DefaultApprover) => {
    const defaultApproverRecord = this.generateDefaultApproverRecord(defaultApprover);

    try {
      await this.client
        .put({
          TableName: this.tableNameWithEnv,
          Item: defaultApproverRecord,
        })
        .promise();

      return defaultApproverRecord as DefaultApprover;
    } catch (error) {
      if (isConditionalException(error)) {
        throw new Error(
          `DefaultApprover record failed to create or already existed, ${error.message}`,
        );
      }
      throw error;
    }
  };

  getDefaultApproverPrimaryKey = (orgID: string, userID: string, id?: string): DynamoRecord => {
    // remove id section if id is not provided
    return {
      PK: `ORG#${orgID}`,
      SK: `${DEFAULT_APPROVER_USERID_KEY_CONST}#${userID}#${
        id ? `${DEFAULT_APPROVER_ID_KEY_CONST}#${id}` : ""
      }`,
    };
  };

  gsi1KeyShared = (userID: string, status: string): `USERID#${string}#STATUS#${string}` =>
    `${DEFAULT_APPROVER_USERID_KEY_CONST}#${userID}#${DEFAULT_APPROVER_STATUS_KEY_CONST}#${status}`;

  getBeginsWithDefaultApproverGSI1Key = (
    orgID: string,
    userID: string,
    status: DefaultApproverStatus,
  ): DynamoRecordGSI1 => {
    return {
      "GSI1-PK": `ORG#${orgID}`,
      "GSI1-SK": `${this.gsi1KeyShared(userID, status)}#${DEFAULT_APPROVER_UPDATED_AT_KEY_CONST}#`,
    };
  };

  getBeginsWithDefaultApproverGSI1KeyFromEffectiveDate = (
    orgId: string,
    userId: string,
    status: string,
  ): DynamoRecordGSI1 => {
    return {
      "GSI1-PK": `ORG#${orgId}`,
      "GSI1-SK": `${this.gsi1KeyShared(
        userId,
        status,
      )}#${DEFAULT_APPROVER_EFFECTIVE_DATE_KEY_CONST}#`,
    };
  };

  getBeginsWithDefaultApproverGSI1KeyStatus = (
    orgID: string,
    userID: string,
    status: string,
  ): DynamoRecordGSI1 => {
    return {
      "GSI1-PK": `ORG#${orgID}`,
      "GSI1-SK": `${this.gsi1KeyShared(userID, status)}#`,
    };
  };

  getDefaultApproverGSI1Key = ({
    orgId,
    userId,
    status,
    updatedAt,
    id,
  }: GetKeysBaseInput): DynamoRecordGSI1 => {
    return {
      "GSI1-PK": `ORG#${orgId}`,
      "GSI1-SK": `${this.gsi1KeyShared(
        userId,
        status,
      )}#${DEFAULT_APPROVER_UPDATED_AT_KEY_CONST}#${updatedAt}#${DEFAULT_APPROVER_ID_KEY_CONST}#${id}`,
    };
  };

  getDefaultApproverGSI1KeyFromEffectiveDate = ({
    orgId,
    userId,
    status,
    effectiveDate,
    updatedAt,
    id,
  }: GetKeysFromEffective): DynamoRecordGSI1 => {
    return {
      "GSI1-PK": `ORG#${orgId}`,
      "GSI1-SK": `${this.gsi1KeyShared(
        userId,
        status,
      )}#${DEFAULT_APPROVER_EFFECTIVE_DATE_KEY_CONST}#${effectiveDate}#${DEFAULT_APPROVER_UPDATED_AT_KEY_CONST}#${updatedAt}#${DEFAULT_APPROVER_ID_KEY_CONST}#${id}`,
    };
  };

  /**
   * Generates a new DefaultApproverRecord object based on the provided input.
   * @param defaultApprover - The default approver object containing the necessary data to generate the DefaultApproverRecord.
   * @returns A new DefaultApproverRecord object.
   */
  generateDefaultApproverRecord = (defaultApprover: DefaultApprover): DefaultApproverRecord => {
    const newId = Utils.newID();
    const {
      orgId,
      status = "PENDING",
      userId,
      approverId,
      effectiveDate,
      fromEffectiveDate,
      type,
      id: existingId,
    } = defaultApprover;

    const id = existingId || newId;

    const primaryKey = this.getDefaultApproverPrimaryKey(orgId, userId, id);

    const currentTime = DateTime.now().toUTC().toString();

    const createdAt = defaultApprover.createdAt ?? currentTime;

    let gsi1Key: DynamoRecordGSI1;

    if (fromEffectiveDate) {
      if (!effectiveDate) throw "effectiveDate must be provided when fromEffectiveDate is provided";
      gsi1Key = this.getDefaultApproverGSI1KeyFromEffectiveDate({
        orgId,
        userId,
        status,
        effectiveDate,
        updatedAt: currentTime,
        id,
      });
    } else {
      gsi1Key = this.getDefaultApproverGSI1Key({
        orgId,
        userId,
        status,
        updatedAt: currentTime,
        id,
      });
    }

    const defaultApproverRecord = {
      PK: primaryKey.PK,
      SK: primaryKey.SK,
      "GSI1-PK": gsi1Key["GSI1-PK"],
      "GSI1-SK": gsi1Key["GSI1-SK"],
      approverId,
      fromEffectiveDate,
      effectiveDate,
      entityType: DEFAULT_APPROVER_ENTITY_TYPE,
      createdAt,
      updatedAt: currentTime,
      status,
      orgId,
      userId,
      id,
      type,
    };

    return defaultApproverRecord;
  };
}

const isConditionalException = (error): error is aws.AWSError => {
  const CONDITIONAL_CHECK_FAILED_EXCEPTION_TYPE = "ConditionalCheckFailedException";

  return error.code == CONDITIONAL_CHECK_FAILED_EXCEPTION_TYPE;
};
