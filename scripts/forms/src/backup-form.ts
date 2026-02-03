#!/usr/bin/env ts-node
import { readFileSync } from "fs";
import * as AWS from "aws-sdk";
import * as _ from "lodash";

import { Env } from "@core/common";

import { fileLogger, type FileLogger } from "./utils";

import path = require("path");

let tableName;

const scanTable = async (
  params: AWS.DynamoDB.DocumentClient.QueryInput,
): Promise<AWS.DynamoDB.DocumentClient.ItemList | undefined> => {
  const dc = new AWS.DynamoDB.DocumentClient();
  const { Items: items } = await dc.query(params).promise();
  return items;
};

const getFormsAndSections = async (
  orgID: string,
  forms: AWS.DynamoDB.DocumentClient.ItemList,
  params: AWS.DynamoDB.DocumentClient.QueryInput,
) => {
  const fileName = `array-backup--${orgID}`;
  const arrayLogger = fileLogger(fileName, "json");

  console.log("Getting sections and creating backup file:", fileName);
  params.ExpressionAttributeValues = {
    ":orgID": String(orgID),
    ":type": "Section",
  };
  const sections: AWS.DynamoDB.DocumentClient.ItemList | undefined = await scanTable(params);
  const result = [...forms];
  sections?.forEach((section) => result.push(section));
  arrayLogger.successLog(String(JSON.stringify(result, null, 2)));
};

const getForms = async (orgID: string, logger: FileLogger) => {
  const params: AWS.DynamoDB.DocumentClient.QueryInput = {
    TableName: tableName,
    IndexName: "orgID-index",
    KeyConditionExpression: "#orgID = :orgID",
    FilterExpression: "#type = :type",
    ExpressionAttributeValues: {
      ":orgID": String(orgID),
      ":type": "Form",
    },
    ExpressionAttributeNames: { "#orgID": "orgID", "#type": "type" },
  };

  logger.infoLog(`Start scanning ${orgID}`);

  const forms: AWS.DynamoDB.DocumentClient.ItemList | undefined = await scanTable(params);
  if (forms?.length) {
    for (const form of forms) {
      logger.successLog(
        `\n\n${_.get(
          form,
          ["formSelectionConditions", 0, "conditions", 0, "value"],
          "General",
        )} Form: ${JSON.stringify(form, null, 2)}`,
      );
    }
  } else {
    logger.infoLog(`OrgId = ${orgID} does not have any form fields`);
    logger.log("####################");
    return;
  }

  await getFormsAndSections(orgID, forms, params);
};

export const backupForm = async (migrationParams: Record<string, any>): Promise<boolean> => {
  let hadErrors = false;
  try {
    const env = Env[migrationParams.env];

    if (!env) {
      console.error("Please provide env property in input file.");
      process.exit(1);
    }

    if (!migrationParams.loggerFileName) {
      console.error("Please provide loggerFileName for better naming");
      process.exit(1);
    }
    console.log("Starting backup...");

    console.log(JSON.stringify(migrationParams, null, 4));

    tableName = `FormsFields_${env}`;

    console.log(`Table for fetching forms: ${tableName}`);

    AWS.config.region = migrationParams.region || "us-west-2";

    for (const orgID of migrationParams.orgIDs) {
      const fileName = `backup--${orgID}`;
      const logger = fileLogger(fileName);
      try {
        logger.infoLog("======= Start writing backup form =======");
        await getForms(orgID, logger);
        logger.infoLog("======= Finish writing backup form =======");
      } catch (err) {
        logger.errorLog(`Failed processing organization with id = ${orgID}`);
        console.error(`Failed processing organization with id = ${orgID}`, { error: err });
        hadErrors = true;
      }
    }
  } catch (err) {
    console.error("Backup failed:", { error: err });
    throw err;
  }
  console.log("===================");
  console.log("Backup finished!");
  return hadErrors;
};

const main = async () => {
  let migrationParams;
  const filePath = path.resolve("input.json");
  try {
    migrationParams = JSON.parse(readFileSync(filePath, "utf8"));
  } catch (err) {
    console.error("Please provide input.json file with configuration.");
    throw err;
  }
  await backupForm(migrationParams);
};

if (require.main === module) {
  void main();
}
