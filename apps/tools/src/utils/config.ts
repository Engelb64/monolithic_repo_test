import { DynamoDB } from "aws-sdk";

import type { CenterLogger } from "@core/logger";

const dynamo = new DynamoDB.DocumentClient({
  service: new DynamoDB({
    apiVersion: "2012-08-10",
    region: "us-west-2",
    httpOptions: { timeout: 10000 },
  }),
  convertEmptyValues: true,
});

export const getConfig = async (env: string, name: string, logger: CenterLogger) => {
  const params = {
    TableName: `Config_${env}`,
    ExpressionAttributeNames: { "#k0": "name" },
    ExpressionAttributeValues: {
      ":v0": name,
    },
    KeyConditionExpression: "#k0 = :v0",
  } as DynamoDB.QueryInput;

  try {
    const response = await dynamo.query(params).promise();
    const data = response.Items?.[0]?.data.global;
    return data;
  } catch (error) {
    logger.error("Error getConfig", { error });
    throw error;
  }
};
