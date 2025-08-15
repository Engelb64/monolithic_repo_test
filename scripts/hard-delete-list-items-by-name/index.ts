import { readFileSync } from "fs";
import path from "path";
import { Client } from "@opensearch-project/opensearch";
import * as fileLogger from "@scripts/file-logger";
import { getCtxMock } from "@scripts/mock";

import { RoleCode } from "@core/common";

type MigrationParams = {
  dryRun: boolean;
  elastic: {
    pass: string;
    url: string;
    user: string;
  };
  env: "prod" | "stage";
  fieldID: string;
  listValuesIndex: string;
  namesList: string[];
  orgid: string;
  listItemIDs?: string[];
};

let migrationParams: MigrationParams;
let elasticClient: Client;
let orgID: string;
let fieldID: string;
let dryRun = true;
let listValuesIndex: string;
let namesList: string[] = [];
let listItemIDs: string[] = [];

const initElasticClient = ({ url, user, pass }: MigrationParams["elastic"]): Client | null => {
  try {
    return new Client({
      node: url,
      auth: { username: user, password: pass },
      ssl: { rejectUnauthorized: false },
      maxRetries: 10,
      compression: "gzip",
      suggestCompression: true,
    });
  } catch (error) {
    fileLogger.logger("❌ Error initializing OpenSearch client:", String(error));
    return null;
  }
};

const deleteListItemInES = async (ID: string) => {
  try {
    fileLogger.logger(
      `🔄 Deleting list item with ID: ${ID} and orgID: ${orgID} from OpenSearch...`,
    );

    const response = await elasticClient.deleteByQuery({
      index: listValuesIndex,
      body: {
        query: {
          bool: {
            must: [
              { term: { ID } },
              { term: { orgID } },
              { term: { isDeleted: true } },
              { term: { fieldID } },
            ],
          },
        },
      },
    });

    fileLogger.logger(`✅ Deletion successful: ${JSON.stringify(response.body)}`);
  } catch (error) {
    fileLogger.logger(
      `❌ Error deleting item ID: ${ID}, orgID: ${orgID} in OpenSearch:`,
      String(error),
    );
  }
};

const getListValueById = async (id: string) => {
  try {
    const { body } = await elasticClient.search({
      index: listValuesIndex,
      body: {
        size: 2000,
        query: {
          bool: {
            must: [
              { term: { ID: id } },
              { term: { orgID } },
              { term: { isDeleted: true } },
              { term: { fieldID } },
            ],
          },
        },
      },
    });

    return body.hits.hits.map((item) => item._source);
  } catch (error) {
    fileLogger.logger(`❌ Error fetching list value for name '${id}':`, String(error));
    return [];
  }
};

const getListValueByName = async (name: string) => {
  try {
    const { body } = await elasticClient.search({
      index: listValuesIndex,
      body: {
        size: 2000,
        query: {
          bool: {
            must: [
              { term: { "name.keyword": name } },
              { term: { orgID } },
              { term: { isDeleted: true } },
              { term: { fieldID } },
            ],
          },
        },
      },
    });

    return body.hits.hits.map((item) => item._source);
  } catch (error) {
    fileLogger.logger(`❌ Error fetching list value for name '${name}':`, String(error));
    return [];
  }
};

const processListItems = async (
  items: string[],
  fetchFunction: (input: string) => Promise<any[]>,
  type: "name" | "id",
) => {
  for (const item of items) {
    try {
      const listItems = await fetchFunction(item);

      if (listItems.length === 1) {
        fileLogger.logger(
          `✅ Found 1 list item (ID: ${listItems[0].ID}) for ${type} '${item}'. Proceeding with deletion.`,
        );
        fileLogger.logger(
          `Full document object for recovery: ${JSON.stringify(listItems[0], null, 4)}`,
        );
        if (!dryRun) await deleteListItemInES(listItems[0].ID);
      } else if (listItems.length > 1) {
        fileLogger.logger(`⚠️ Multiple list items found for '${item}'. Manual review required.`);
      } else {
        fileLogger.logger(`❌ No list items found for '${item}'.`);
      }
    } catch (error) {
      fileLogger.logger(`❌ Error processing item '${item}':`, String(error));
    }
  }
};

const main = async () => {
  const filePath = path.resolve("input", "input.json");

  try {
    migrationParams = JSON.parse(readFileSync(filePath, "utf8"));
  } catch (error) {
    console.error(
      "❌ Error: Please provide a valid input.json file in the 'input' directory.",
      error,
    );
    throw new Error("Invalid input file");
  }

  fileLogger.setLoggerConfig({ isFileLogsAllowed: true });
  fileLogger.logger(`🚀 Starting migration for environment: ${migrationParams.env}`);

  process.env.TSID_ENVIRONMENT = migrationParams.env;
  process.env.DB_ENV = migrationParams.env;

  ({
    namesList,
    listItemIDs = [],
    fieldID,
    orgid: orgID,
    dryRun,
    listValuesIndex,
  } = migrationParams);

  elasticClient = initElasticClient(migrationParams.elastic)!;

  if (!elasticClient) {
    throw new Error("Failed to initialize OpenSearch client");
  }

  const ctx = getCtxMock(true);
  ctx.env = migrationParams.env;
  ctx.user.roles = [RoleCode.CR];
  ctx.params = ctx.params || {};

  await processListItems(namesList, getListValueByName, "name");

  await processListItems(listItemIDs, getListValueById, "id");

  fileLogger.logger("🎉 Migration completed successfully!");
};

void main();
