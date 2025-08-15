import {
  QueryCommand,
  ScanCommand,
  type DynamoDBDocumentClient,
  type QueryCommandOutput,
  type ScanCommandOutput,
} from "@aws-sdk/lib-dynamodb";

import type { IContext } from "@core/common";

import { UserRecordSchema } from "./schemas";
import type { ScriptInput, UserRecord } from "./types";
import { getUsersTableName } from "./utils";

const PROJECTION_EXPRESSION =
  "#ID, #roles, orgID, firstName, lastName, avatarBackgroundColor, archived";

const EXPRESSION_ATTRIBUTE_NAMES = {
  "#ID": "key",
  "#roles": "roles",
} as const;

export const getUsersToProcess = async function* (
  scriptInput: ScriptInput,
  ctx: IContext,
  docClient: DynamoDBDocumentClient,
) {
  if (scriptInput.orgIDs === "all") {
    for await (const usersBatch of getAllUsers(ctx, docClient)) {
      yield filterUsersByRoles(scriptInput, usersBatch);
    }

    return;
  }

  for (const orgID of scriptInput.orgIDs) {
    for await (const usersBatch of getAllOrgUsers(ctx, docClient, orgID)) {
      yield filterUsersByRoles(scriptInput, usersBatch);
    }
  }
};

const getAllUsers = async function* (ctx: IContext, docClient: DynamoDBDocumentClient) {
  let lastEvaluatedKey: ScanCommandOutput["LastEvaluatedKey"];
  do {
    const results = await docClient.send(
      new ScanCommand({
        TableName: getUsersTableName(ctx.env),
        ProjectionExpression: PROJECTION_EXPRESSION,
        ExpressionAttributeNames: EXPRESSION_ATTRIBUTE_NAMES,
        ExclusiveStartKey: lastEvaluatedKey,
      }),
    );

    yield results.Items?.map((user) => UserRecordSchema.parse(user)) ?? [];

    lastEvaluatedKey = results.LastEvaluatedKey;
  } while (lastEvaluatedKey);
};

const getAllOrgUsers = async function* (
  ctx: IContext,
  docClient: DynamoDBDocumentClient,
  orgID: string,
) {
  let lastEvaluatedKey: QueryCommandOutput["LastEvaluatedKey"];

  do {
    const results = await docClient.send(
      new QueryCommand({
        TableName: getUsersTableName(ctx.env),
        IndexName: "orgID-index",
        KeyConditionExpression: "orgID = :orgID",
        ProjectionExpression: PROJECTION_EXPRESSION,
        ExpressionAttributeNames: EXPRESSION_ATTRIBUTE_NAMES,
        ExpressionAttributeValues: {
          ":orgID": orgID,
        },
        ExclusiveStartKey: lastEvaluatedKey,
      }),
    );

    yield results.Items?.map((user) => UserRecordSchema.parse(user)) ?? [];

    lastEvaluatedKey = results.LastEvaluatedKey;
  } while (lastEvaluatedKey);
};

const filterUsersByRoles = (scriptInput: ScriptInput, users: UserRecord[]) => {
  if (scriptInput.roleIDs === "all") {
    return users;
  }

  const roleIDs = new Set<string>(scriptInput.roleIDs);

  return users.filter((user) => user.roles.some((roleID) => roleIDs.has(roleID)));
};
