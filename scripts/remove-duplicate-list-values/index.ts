import { readFileSync } from "fs";
import path from "path";
import { Client } from "@opensearch-project/opensearch";
import * as fileLogger from "@scripts/file-logger";
import { getCtxMock } from "@scripts/mock";

import { RoleCode, Services } from "@core/common";
import { DefaultTransformer, MongoInstance, toMongoUUID } from "@core/mongo";

let migrationParams: any;
let mongoInstance: MongoInstance;
let elasticClient: Client;
let fieldID: string;
let orgID: string;
let dryRun = true;
let listValuesIndex: string;

// eslint-disable-next-line unicorn/prefer-spread
const union = (arr, ...args) => [...new Set(arr.concat(...args))];

const initElasticClient = (elastic) => {
  return new Client({
    node: elastic.url,
    auth: {
      username: elastic.user,
      password: elastic.pass,
    },
    ssl: { rejectUnauthorized: false },
    maxRetries: 10,
    compression: "gzip",
    suggestCompression: true,
  });
};

const updateListItemInES = async (item) => {
  fileLogger.logger("Updating list item in es");
  return await elasticClient.update({
    index: listValuesIndex,
    id: item.esIdToUpdate,
    body: {
      doc: {
        name: item.nameToUpdate,
        ruleIDs: item.ruleIDs,
      },
    },
  });
};

const deleteListItemInES = async (item) => {
  fileLogger.logger("Delete list item from es");
  return await elasticClient.delete_by_query({
    index: listValuesIndex,
    body: {
      query: {
        match: {
          ID: item.idToDelete,
        },
      },
    },
  });
};

const getMongo = (ctx): MongoInstance => {
  if (mongoInstance) {
    return mongoInstance;
  }
  mongoInstance = new MongoInstance(ctx, "Center");
  return mongoInstance;
};

const getExpenses = async (ctx, listItemID) => {
  ctx.user.orgID = orgID;
  const mongo = getMongo(ctx);
  const transformer = new DefaultTransformer(ctx, "ID", orgID);
  const wrapper = await mongo.getWrapper("Expense", transformer);
  const expenses = await wrapper.findArray({
    "splits.customFields.valueID": listItemID,
  });
  return expenses;
};

const updateExpensesCustomFields = async (ctx, item) => {
  const mongo = getMongo(ctx);
  const collection = await mongo.getCollection("Expense");
  await collection.updateMany(
    { "_id.orgID": toMongoUUID(orgID), "splits.customFields.valueID": item.idToDelete },
    {
      $set: {
        "splits.$[].customFields.$[xxx].valueID": item.idToUpdate,
        "splits.$[].customFields.$[xxx].value": item.nameToUpdate,
      },
    },
    { arrayFilters: [{ "xxx.valueID": item.idToDelete }] },
  );
};

const getListValues = async () => {
  return await elasticClient.search({
    index: listValuesIndex,
    body: {
      size: "2000",
      query: {
        bool: {
          must: [
            {
              term: {
                fieldID,
              },
            },
            {
              term: {
                orgID,
              },
            },
          ],
        },
      },
    },
  });
};

const findDuplicates = (arr) => {
  const seen = new Map(); // Map to store normalized names and their IDs
  const duplicateIds: any = [];

  arr.forEach((item) => {
    const { name, ID, ruleIDs, fieldID: inFieldId, externalID } = item._source;

    if (!externalID) return;

    if (seen.has(externalID)) {
      const firstListValue = seen.get(externalID);
      duplicateIds.push({
        firstListValue,
        secondListValue: { ID, ruleIDs, fieldID: inFieldId, name, esId: item._id },
      });
    } else {
      seen.set(externalID, { ID, ruleIDs, fieldID: inFieldId, name, esId: item._id });
    }
  });

  return duplicateIds;
};

const main = async function () {
  const filePath = path.resolve("input", "input.json");
  try {
    migrationParams = JSON.parse(readFileSync(filePath, "utf8"));
  } catch (err) {
    console.error("Please provide input/input.json file with configuration.");
    throw err;
  }
  fileLogger.setLoggerConfig({ isFileLogsAllowed: true });
  fileLogger.logger(migrationParams.env);

  process.env.TSID_ENVIRONMENT = migrationParams.env;
  elasticClient = initElasticClient(migrationParams.elastic);
  // eslint-disable-next-line prefer-destructuring
  fieldID = migrationParams.fieldID;
  orgID = migrationParams.orgid;
  // eslint-disable-next-line prefer-destructuring
  dryRun = migrationParams.dryRun;
  // eslint-disable-next-line prefer-destructuring
  listValuesIndex = migrationParams.listValuesIndex;

  const ctx = getCtxMock(true);
  ctx.env = migrationParams.env;
  ctx.user.roles = [RoleCode.CR];
  ctx.params = ctx.params || {};
  ctx.params.LambdaServiceRequest = Services.LambdaServiceRequest;
  ctx.params.MongoInstance = new MongoInstance(ctx, "Center");
  process.env.DB_ENV = migrationParams.env;

  const listValues = await getListValues();

  const duplicates = findDuplicates(listValues.body.hits.hits);

  const res: any = [];

  for (const item of duplicates) {
    const expenses1 = await getExpenses(ctx, item?.firstListValue?.ID);
    const expenses2 = await getExpenses(ctx, item?.secondListValue?.ID);
    const hasValue1 = !!item?.firstListValue?.ruleIDs?.length;
    const hasValue2 = !!item?.secondListValue?.ruleIDs?.length;
    res.push({
      firstListValue: {
        ...item.firstListValue,
        expenses: expenses1,
        isValueUsedInRule: hasValue1,
      },
      secondListValue: {
        ...item.secondListValue,
        expenses: expenses2,
        isValueUsedInRule: hasValue2,
      },
    });
  }

  const aggregatedData: any = [];

  for (const item of res) {
    const ruleIDs = union(item.firstListValue.ruleIDs, item.secondListValue.ruleIDs);
    const listItemToUpdate = item.firstListValue.isValueUsedInRule
      ? item.firstListValue
      : item.secondListValue;
    // eslint-disable-next-line unicorn/no-negated-condition
    const listItemToDelete = !item.firstListValue.isValueUsedInRule
      ? item.firstListValue
      : item.secondListValue;
    const obj = {
      idToUpdate: listItemToUpdate.ID,
      idToDelete: listItemToDelete.ID,
      esIdToUpdate: listItemToUpdate.esId,
      nameToUpdate: listItemToUpdate.name,
      ruleIDs,
      needToUpdateExpenses: !!listItemToDelete.expenses.length,
    };
    aggregatedData.push(obj);
  }

  const output: any = {
    successItems: [],
    failedItems: [],
  };

  fileLogger.logger(`List Items to update length: ${aggregatedData.length}`);
  fileLogger.logger(JSON.stringify(aggregatedData, null, 4));

  if (!dryRun) {
    for (const item of aggregatedData) {
      try {
        fileLogger.logger("Updating.....");
        //  update values in expenses
        if (item.needToUpdateExpenses) {
          await updateExpensesCustomFields(ctx, item);
        }
        // update ruleIds and name of current list item
        await updateListItemInES(item);
        // remove duplicate
        await deleteListItemInES(item);
        output.successItems.push(item);
      } catch (err) {
        // eslint-disable-next-line @typescript-eslint/restrict-template-expressions
        fileLogger.logger(`Error updating = ${err}`);
        output.failedItems.push(item);
      }
    }
  }

  fileLogger.logger("--------------------------");
  fileLogger.logger(`Output: ${JSON.stringify(output, null, 4)}`);

  return;
};

// eslint-disable-next-line @typescript-eslint/no-floating-promises
main();
