import { CognitoIdentityServiceProvider, DynamoDB } from "aws-sdk";

import { Invoker } from "../utils/Invoker";

const env = process.env.TSID_ENVIRONMENT ?? "dev";
const cognito = new CognitoIdentityServiceProvider({ region: "us-west-2" });
const dbClient = new DynamoDB.DocumentClient({
  service: new DynamoDB({
    apiVersion: "2012-08-10",
    region: "us-west-2",
  }),
});
const userpool = {
  dev: "us-west-2_FGcrwUhB9",
  stage: "us-west-2_07CLtfkam",
};

async function dynamoMassDelete(table: string, keys: Record<string, string>[]) {
  while (keys.length) {
    const batch = keys.splice(-25);
    const params = {
      RequestItems: {
        [table]: batch.map((key) => ({ DeleteRequest: { Key: key } })),
      },
    };

    await dbClient.batchWrite(params).promise();
  }
}

async function getUsersForOrg(orgID: string, slot = "stable") {
  const invoker = new Invoker("users", slot, env);
  const results: any = await invoker.send("GET", "/v3.0/private", { query: { orgid: orgID } });

  return results.map((user) => ({ ID: user.ID, username: user.loginID }));
}

async function getExpensesForOrg(orgID: string, slot = "stable") {
  const invoker = new Invoker("expenses", slot, env);
  const results: any = await invoker.send("GET", "/v3.0", {
    query: { orgid: orgID, limit: -1, returnonlyids: "true" },
  });

  return results.map((expense) => expense.ID);
}

async function deleteUserFromCognito(username: string) {
  const usernameLowerCase = username.toLowerCase();
  const userPoolId = userpool[env];
  const payload = {
    UserPoolId: userPoolId,
    Username: usernameLowerCase,
  };

  await cognito.adminDisableUser(payload).promise();
  await cognito.adminDeleteUser(payload).promise();
}

async function deleteUsersFromDynamo(userIDs: string[]) {
  const table = `UsersMapping_${env}`;
  await dynamoMassDelete(
    table,
    userIDs.map((userID) => ({ key: userID })),
  );
}

async function removeUsers(orgID: string, slot?: string) {
  console.log(`Cleaning up users for org ${orgID}...`);
  const users = await getUsersForOrg(orgID, slot);
  const usernames = users.map((user) => user.username);
  const userIDs = users.map((user) => user.ID);

  while (usernames.length) {
    const username = usernames.pop();
    await deleteUserFromCognito(username);
  }

  await deleteUsersFromDynamo(userIDs);
  return;
}

async function getCardsForOrg(orgID: string, slot = "stable") {
  const invoker = new Invoker("cards", slot, env);
  const results: any = await invoker.send("GET", "/v3.0/private", {
    query: { orgid: orgID, limit: -1 },
  });
  return results.items.map((card) => card.cardReferenceID);
}

async function deleteCardsFromDynamo(cardIDs: string[]) {
  const table = `Cards_${env}`;
  await dynamoMassDelete(
    table,
    cardIDs.map((cardID) => ({ cardReferenceID: cardID })),
  );
}

async function removeCards(orgID: string, slot?: string) {
  console.log(`Cleaning up cards for org ${orgID}...`);
  const cardIDs = await getCardsForOrg(orgID, slot);
  await deleteCardsFromDynamo(cardIDs);
  return;
}

async function removeCostCenters(orgID: string, slot = "stable") {
  console.log(`Cleaning up costcenters for org ${orgID}...`);
  const invoker = new Invoker("costcenters", slot, env);
  const params = { path: { orgID }, query: { orgid: orgID } };
  await invoker.send("DELETE", "/v3.0/cleanUp/{orgID}/private", params);
  return;
}

async function removeExpenses(orgID: string, slot = "stable") {
  console.log(`Cleaning up expenses for org ${orgID}...`);
  const expenseIDs = await getExpensesForOrg(orgID, slot);

  const invoker = new Invoker("expenses", slot, env);
  const params = { path: { orgID }, query: { orgid: orgID } };

  // remove all expenses from elastic/mongodb
  await invoker.send("DELETE", "/v3.0/cleanUp/{orgID}/private", params);
  // remove all expenses from dynamodb
  await dynamoMassDelete(
    `Expenses_${env}`,
    expenseIDs.map((expenseID) => ({ ID: expenseID })),
  );
  return;
}

async function getEventTimestampsForOrg(orgID: string, events: any[] = [], nextToken: any = null) {
  let orgEvents = events;
  const table = `EventStore_${env}`;
  const params: any = {
    TableName: table,
    KeyConditionExpression: "#key = :orgID",
    ExpressionAttributeValues: {
      ":orgID": orgID,
    },
    ExpressionAttributeNames: {
      "#key": "key",
    },
  };

  if (nextToken) {
    params.ExclusiveStartKey = nextToken;
  }

  const data = await dbClient.query(params).promise();

  if (data.Items) {
    orgEvents = [...orgEvents, ...data.Items.map((event) => event.timeStamp)];
  }

  if (data.LastEvaluatedKey) {
    return getEventTimestampsForOrg(orgID, orgEvents, data.LastEvaluatedKey);
  }

  return orgEvents;
}

async function removeEvents(orgID: string) {
  console.log(`Cleaning up events for org ${orgID}...`);

  const table = `EventStore_${env}`;
  const timestamps = await getEventTimestampsForOrg(orgID);
  await dynamoMassDelete(
    table,
    timestamps.map((timeStamp) => ({ key: orgID, timeStamp })),
  );
  return;
}

async function removeOrg(orgID: string, slot = "stable") {
  console.log(`Removing org ${orgID}...`);
  const invoker = new Invoker("organizations", slot, env);
  const params = { path: { organizationID: orgID }, query: { orgid: orgID } };
  await invoker.send("DELETE", "/v3.0/{organizationID}", params);
  return;
}

export async function teardownTestOrg(orgID: string, slot?: string) {
  if (env === "prod") {
    throw new Error("Cannot run on prod");
  }

  await removeUsers(orgID, slot);
  await removeCards(orgID, slot);
  await removeCostCenters(orgID, slot);
  await removeExpenses(orgID, slot);
  await removeEvents(orgID);
  await removeOrg(orgID, slot);
}
