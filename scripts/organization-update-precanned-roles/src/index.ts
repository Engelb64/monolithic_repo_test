import { readFileSync } from "fs";
import path from "path";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, ScanCommand } from "@aws-sdk/lib-dynamodb";
import * as fileLogger from "@scripts/file-logger";
import * as _ from "lodash";

import { RoleCode } from "@core/common";

import { Invoker } from "../src/utils/invoker";

type EnvironmentInfo = {
  env: string;
  slot: string;
};

type OrganizationDataInfo = {
  ID: string;
};

export async function getAllOrganizations(params: EnvironmentInfo) {
  const orgInvoker = new Invoker("organizations", params.slot, params.env);

  const result: any = await orgInvoker.sendWithRetry({
    method: "GET",
    resourcePath: "/v3.0",
    params: {
      query: {
        limit: "-1",
      },
    },
  });

  const orgs = result.items || [];

  return orgs;
}

function getDynamoDbClient(): DynamoDBDocumentClient {
  const dbClient = new DynamoDBClient({
    region: "us-west-2",
  });
  return DynamoDBDocumentClient.from(dbClient);
}

async function getOrganizationsWithoutFMRole(
  allOrganizations: OrganizationDataInfo[],
  params: EnvironmentInfo,
): Promise<OrganizationDataInfo[]> {
  const docClient = getDynamoDbClient();
  const tableName = `entitlements-db_${params.env}`;

  fileLogger.logger(`Querying DynamoDB table: ${tableName} for organizations without FM role`);

  const scanParams = {
    TableName: tableName,
    FilterExpression: "roleID = :roleId",
    ExpressionAttributeValues: {
      ":roleId": RoleCode.FM,
    },
    ProjectionExpression: "orgID",
  };

  try {
    const orgsWithFMRole = new Set<string>();
    let lastEvaluatedKey: Record<string, any> | undefined;

    do {
      const scanCommand = new ScanCommand({
        ...scanParams,
        ExclusiveStartKey: lastEvaluatedKey,
      });

      const response = await docClient.send(scanCommand);

      response.Items?.forEach((item) => {
        if (item.orgID) {
          orgsWithFMRole.add(item.orgID);
        }
      });

      lastEvaluatedKey = response.LastEvaluatedKey;
    } while (lastEvaluatedKey);

    fileLogger.logger(`Found ${orgsWithFMRole.size} organizations with FM role`);

    const orgsWithoutFMRole = allOrganizations.filter((org) => !orgsWithFMRole.has(org.ID));

    fileLogger.logger(`Found ${orgsWithoutFMRole.length} organizations without FM role`);
    return orgsWithoutFMRole;
  } catch (error) {
    console.error("Error querying DynamoDB:", error);
    throw error;
  }
}

export async function addPredefinedRolesToOrganization(
  organization: OrganizationDataInfo,
  params: EnvironmentInfo,
  env: string,
) {
  if (!organization?.ID) {
    console.error("Invalid organization or missing ID:", JSON.stringify(organization));
    throw new Error("Organization missing required ID property");
  }

  const lambdaInvoker = new Invoker("entitlements", params.slot, env);

  try {
    const result = await lambdaInvoker.sendWithRetry({
      method: "POST",
      resourcePath: "/entitlements/v3.0/roles/predefined",
      params: {
        query: {
          orgid: organization.ID,
        },
      },
    });
    console.log("resultado da invokacao do lambda", result);
  } catch (error) {
    console.error("Detailed error for org", organization.ID, ":", error);
    throw error;
  }
}

export async function processOrganizationsInBatches(params: EnvironmentInfo, env: string) {
  try {
    fileLogger.logger("Starting verification and update process for predefined roles");

    const allOrganizations = await getAllOrganizations(params);
    fileLogger.logger("Total organizations found: " + allOrganizations.length);

    if (allOrganizations.length > 0) {
      fileLogger.logger("First organization structure:");
      fileLogger.logger(JSON.stringify(allOrganizations[0], null, 2));
    }

    const organizationsWithoutFMRole = await getOrganizationsWithoutFMRole(
      allOrganizations,
      params,
    );

    fileLogger.logger("Organizations without FM role: " + organizationsWithoutFMRole.length);

    const batches = _.chunk(organizationsWithoutFMRole, 5);
    fileLogger.logger("Total batches to process: " + batches.length);

    let successCount = 0;
    let errorCount = 0;

    for (let i = 0; i < batches.length; i++) {
      const batch = batches[i] as any[];
      fileLogger.logger("Processing batch " + (i + 1) + "/" + batches.length);

      const batchPromises = batch.map(async (org: OrganizationDataInfo) => {
        try {
          await addPredefinedRolesToOrganization(org, params, env);
          fileLogger.logger(
            "Predefined roles (including FM) successfully added for organization " + org.ID,
          );
          successCount++;
          return { success: true, orgId: org.ID };
        } catch (error) {
          console.error("Error adding predefined roles for organization " + org.ID + ":", error);
          errorCount++;
          return { success: false, orgId: org.ID, error };
        }
      });

      await Promise.all(batchPromises);

      if (i < batches.length - 1) {
        // Add a delay between batches to avoid overloading the API
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }

    fileLogger.logger("Process completed");
    fileLogger.logger("Total successful updates: " + successCount);
    fileLogger.logger("Total errors: " + errorCount);

    return {
      totalOrganizations: allOrganizations.length,
      organizationsWithoutFMRole: organizationsWithoutFMRole.length,
      successfulUpdates: successCount,
      failedUpdates: errorCount,
    };
  } catch (error) {
    console.error("Error during processing:", error);
    throw error;
  }
}

export async function updateOrganizationsWithPredefinedRoles(params: EnvironmentInfo, env: string) {
  try {
    const result = await processOrganizationsInBatches(params, env);
    return {
      success: true,
      ...result,
    };
  } catch (error) {
    const err = error as Error;
    console.error("Failed to update organizations with predefined roles:", error);
    return {
      success: false,
      error: err.message,
    };
  }
}

/* eslint-disable unicorn/prefer-top-level-await */
async function main(): Promise<void> {
  let input: { env: string; slot: string };
  try {
    input = JSON.parse(readFileSync(path.resolve(__dirname, "../input.json"), "utf8"));
  } catch (err) {
    console.error("Please provide input.json file with configuration.");
    throw err;
  }
  const { slot, env } = input;

  const params: EnvironmentInfo = {
    env,
    slot,
  };

  fileLogger.logger("Starting role update process for env: " + env + ", slot: " + slot);

  try {
    const result = await updateOrganizationsWithPredefinedRoles(params, env);
    fileLogger.logger("Process execution complete");
    fileLogger.logger("Results:", JSON.stringify(result, null, 2));
  } catch (error) {
    console.error("Error executing main function:", error);
  }
}

void main();
/* eslint-enable unicorn/prefer-top-level-await */
