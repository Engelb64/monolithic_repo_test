import { DynamoDB } from "aws-sdk";
import { isEmpty, isEqual, omit } from "lodash";
import type { MongoClient } from "mongodb";
import { from as toUUID } from "uuid-mongodb";

import { getCtx } from "@core/common";
import type { CenterLogger } from "@core/logger";
import { fromMongoUUID, transformToMongoID } from "@core/mongo";

import MongoExpenseTransformer from "./MongoExpenseTransformer";

const dynamo = new DynamoDB.DocumentClient({
  service: new DynamoDB({
    apiVersion: "2012-08-10",
    region: "us-west-2",
    httpOptions: { timeout: 10000 },
  }),
  convertEmptyValues: true,
});

type QueryResponse = {
  Count: number;
  ScannedCount: number;
  Items?: DynamoDB.DocumentClient.ItemList;
  LastEvaluatedKey?: DynamoDB.DocumentClient.Key;
};

const flattenObj = (obj) => {
  const result = {};

  for (const item in obj) {
    if (typeof obj[item] === "object") {
      const temp = flattenObj(obj[item]);
      for (const j in temp) {
        result[item + "." + j] = temp[j];
      }
    } else {
      result[item] = obj[item];
    }
  }
  return result;
};

const compareObjects = (object1: any, object2: any, prop?: any) => {
  if (prop) {
    if (object1[prop] && object1[prop] !== object2[prop]) {
      return [prop];
    }
    return [];
  }
  const skipFields = [
    "_id",
    "_meta",
    "events",
    "isApproved",
    "customFields.distance",
    "customFields.distanceUnits",
    "customFields.distanceMode",
    "customFields.isRoundTrip",
    "userFullName",
    "userFirstName",
    "userLastName",
    "approvedBy.fullName",
    "customFields.route",
    "relatedTransactions.0.responseCode",
    "relatedTransactions.1.responseCode",
    "currentApprover",
    "fields.reimbursement",
    "costCenterName",
    "expenseTypeName",
    "hasTravelRelatedMerchant",
    "paymentType",
  ];

  if (object1?.splits?.length) {
    skipFields.push("formVersion", "policyID");
  }

  if (object1?.relatedTransactions?.length) {
    object1.relatedTransactions = object1?.relatedTransactions?.map((item) => {
      delete item?.responseCode;
      return item;
    });
  }

  if (object1?.attendees?.length) {
    object1.attendees = object1?.attendees?.map((item) => {
      delete item?.relationship;
      delete item?.fullName;
      return item;
    });
  }

  if (object1?.approvers?.length) {
    object1.approvers = object1?.approvers?.map((item) => {
      delete item?.userFullName;
      return item;
    });
  }

  const splitSkipFields = [
    ...skipFields,
    "orgID",
    "hasReceipts",
    "isTransactionSettled",
    "requiresAttention",
    "status",
  ];

  delete object1?.customFields?.level2Data;

  if (object1?.splits?.length) {
    delete object1.customFields;
    object1.splits = object1?.splits?.map((item) => {
      delete item?.merchant;
      delete item?.exportInfo;
      delete item?.flags;
      delete item?.customFields?.level2Data;
      return omit(item, splitSkipFields);
    });
  }
  const dynamoObj = omit(object1, skipFields);
  const mongoObj = omit(object2, skipFields);

  const flattenDynamoObj = flattenObj(dynamoObj);
  const flattenMongoObj = flattenObj(mongoObj);

  const diff: string[] = [];
  Object.keys(flattenDynamoObj).forEach((item) => {
    if (!isEqual(flattenDynamoObj[item], flattenMongoObj[item])) {
      diff.push(item);
    }
  });

  return diff;
};

const queryExpenses = async ({
  orgID,
  env,
  logger,
  exclusiveStartKey,
  select,
}: {
  env: string;
  logger: CenterLogger;
  orgID: string;
  exclusiveStartKey?: DynamoDB.DocumentClient.Key | null;
  select?: string;
}) => {
  const params = {
    TableName: `Expenses_${env}`,
    IndexName: "orgID-status-index",
    ExpressionAttributeNames: { "#k0": "orgID" },
    ExpressionAttributeValues: {
      ":v0": orgID,
    },
    KeyConditionExpression: "#k0 = :v0",
  } as DynamoDB.QueryInput;

  if (exclusiveStartKey) {
    params.ExclusiveStartKey = exclusiveStartKey;
  }

  if (select) {
    params.Select = select;
  }

  const output: QueryResponse = {
    Count: 0,
    ScannedCount: 0,
  };

  try {
    const response = await dynamo.query(params).promise();
    if (response.Count) output.Count += response.Count;
    if (response.ScannedCount) output.ScannedCount += response.ScannedCount;
    if (response.Items) {
      if (!output.Items) output.Items = [];
      output.Items = [...output.Items, ...response.Items];
    }
    if (response.LastEvaluatedKey) {
      output.LastEvaluatedKey = response.LastEvaluatedKey;
    }
  } catch (err) {
    logger.error("Error queryExpenses", { err });
    throw err;
  }

  return output;
};

export const compareCountInDBs = async ({
  mongo,
  orgID,
  env,
  logger,
}: {
  env: string;
  logger: CenterLogger;
  mongo: MongoClient;
  orgID: string;
}) => {
  let dynamoCount = 0;
  let exclusiveStartKey: DynamoDB.DocumentClient.Key | null = null;

  while (exclusiveStartKey !== null) {
    try {
      const response = await queryExpenses({
        orgID,
        env,
        logger,
        exclusiveStartKey,
        select: "COUNT",
      });
      dynamoCount += response.Count;
      exclusiveStartKey = response.LastEvaluatedKey ?? null;
    } catch (err) {
      logger.error("Error compareCountInDBs queryExpenses", { err });
      throw err;
    }
  }

  let mongoCount = 0;

  try {
    await mongo.connect();
    const collection = mongo.db("Center").collection("Expense");
    mongoCount = await collection.countDocuments({ "_id.orgID": toUUID(orgID) });
  } catch (err) {
    logger.error("Error compareCountInDBs countDocuments", { err });
    throw err;
  } finally {
    await mongo.close();
  }

  return { dynamoCount, mongoCount };
};

export const findMissingIDsInMongo = async ({
  mongo,
  orgID,
  env,
  logger,
  mongoFirst,
  withDeleted,
}: {
  env: string;
  logger: CenterLogger;
  mongo: MongoClient;
  mongoFirst: boolean;
  orgID: string;
  withDeleted: boolean;
}) => {
  await mongo.connect();

  const collection = mongo.db("Center").collection("Expense");
  let results: any[] = [];
  let exclusiveStartKey: DynamoDB.DocumentClient.Key | null = null;

  if (mongoFirst) {
    const ctx = getCtx();
    ctx.user.orgID = orgID;

    const dynamoItemIds: string[] = [];
    try {
      const mongoDocs = await collection.find({ "_id.orgID": transformToMongoID(orgID) }).toArray();
      const transformedMongoIds = mongoDocs.map((item: any) => ({
        ID: fromMongoUUID(item._id.ID),
        _deleted: item._deleted,
      }));
      do {
        const dynamoResponse = await queryExpenses({ orgID, env, logger, exclusiveStartKey });
        if (dynamoResponse.Items) {
          dynamoItemIds.push(...dynamoResponse.Items.map((item) => item.ID));
        }

        exclusiveStartKey = dynamoResponse.LastEvaluatedKey ?? null;
      } while (exclusiveStartKey !== null);

      if (withDeleted) {
        transformedMongoIds.forEach((mItem) => {
          if (!dynamoItemIds.includes(mItem.ID)) {
            results.push(mItem);
          }
        });
      } else {
        transformedMongoIds
          .filter((item) => !item._deleted)
          .forEach((mItem) => {
            if (!dynamoItemIds.includes(mItem.ID)) {
              results.push(mItem);
            }
          });
      }
    } catch (err) {
      logger.error("Error findMissingIDsInMongo with mongoFirst flag", { err });
      throw err;
    }
  } else {
    while (exclusiveStartKey !== null) {
      try {
        const dynamoResponse = await queryExpenses({ orgID, env, logger, exclusiveStartKey });
        const dynamoItems = dynamoResponse.Items;
        const dynamoIDs = dynamoItems?.map((e) => e.ID);
        const mongoDocs = await collection
          .aggregate([
            {
              $match: {
                "_id.ID": {
                  $in: dynamoIDs?.map((e) => toUUID(e)),
                },
              },
            },
          ])
          .toArray();

        if (dynamoIDs && dynamoIDs.length > mongoDocs.length) {
          const mongoIDs = new Set(mongoDocs.map((e) => toUUID(e._id.ID).toString()));
          const missingIDs = dynamoIDs.filter((e) => !mongoIDs.has(e));
          results = [...results, ...missingIDs];
        }

        exclusiveStartKey = dynamoResponse.LastEvaluatedKey ?? null;
      } catch (err) {
        logger.error("Error findMissingIDsInMongo", { err });
        throw err;
      }
    }
  }

  await mongo.close();

  return results;
};

export const deepCompareDBs = async ({
  mongo,
  orgID,
  env,
  logger,
  prop,
}: {
  env: string;
  logger: CenterLogger;
  mongo: MongoClient;
  orgID: string;
  prop?: any;
}) => {
  await mongo.connect();

  const collection = mongo.db("Center").collection("Expense");
  const results: { ID: string; difference: unknown }[] = [];
  let exclusiveStartKey: DynamoDB.DocumentClient.Key | null = null;
  const ctx = getCtx();
  ctx.user.orgID = orgID;
  const transformer = new MongoExpenseTransformer(ctx);

  while (exclusiveStartKey !== null) {
    try {
      const dynamoResponse = await queryExpenses({ orgID, env, logger, exclusiveStartKey });
      const dynamoItems = dynamoResponse.Items;
      const dynamoIDs = dynamoItems?.map((e) => e.ID);
      const mongoDocs = await collection
        .aggregate([
          {
            $match: {
              "_id.ID": {
                $in: dynamoIDs?.map((e) => toUUID(e)),
              },
            },
          },
        ])
        .toArray();

      mongoDocs.forEach((mongoDoc) => {
        const transformedMongoDoc = transformer.fromMongoDoc(mongoDoc);

        const dynamoItem = dynamoItems?.find((e) => e.ID === transformedMongoDoc.ID);
        delete dynamoItem?.events;

        const difference = compareObjects(dynamoItem, transformedMongoDoc, prop);
        const data = {
          ID: dynamoItem?.ID,
          difference,
        };
        if (!isEmpty(difference)) {
          results.push(data);
        }
      });

      // Do not proceed more if there are already some differences
      if (results.length > 10) {
        logger.info("Returning only 10 max expenses differences");
        break;
      }

      exclusiveStartKey = dynamoResponse.LastEvaluatedKey ?? null;
    } catch (err) {
      logger.error("Error deepCompareDBs", { err });
      throw err;
    }
  }

  await mongo.close();

  return results;
};
