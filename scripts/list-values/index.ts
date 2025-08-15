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
let ruleID: string;
let orgID: string;
let allMappingRules: any;
let dryRun = true;
let listValuesIndex: string;
let mappingRulesIndex: string;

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

const getAllMappingRules = async () => {
  const result = await elasticClient.search({
    index: mappingRulesIndex,
    body: {
      size: 1000,
      query: {
        bool: {
          must: [
            {
              term: {
                ruleID,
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

  return result;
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

const isValueUsedInRule = (listID) => {
  return !!allMappingRules.some((rule) =>
    rule.conditions.find((condition) => {
      return condition.value.includes(listID);
    }),
  );
};

const findDuplicates = (arr) => {
  const seen = new Map(); // Map to store normalized names and their IDs
  const duplicateIds: any = [];

  arr.forEach((item) => {
    const { name, ID, ruleIDs, isWhiteSpaced, fieldID: inFieldId } = item._source;

    if (seen.has(name)) {
      const firstListValue = seen.get(name);
      duplicateIds.push({
        firstListValue,
        secondListValue: { ID, ruleIDs, isWhiteSpaced, fieldID: inFieldId, name, esId: item._id },
      });
    } else {
      seen.set(name, { ID, ruleIDs, isWhiteSpaced, fieldID: inFieldId, name, esId: item._id });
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
  // eslint-disable-next-line prefer-destructuring
  ruleID = migrationParams.ruleID;
  orgID = migrationParams.orgid;
  // eslint-disable-next-line prefer-destructuring
  dryRun = migrationParams.dryRun;
  // eslint-disable-next-line prefer-destructuring
  listValuesIndex = migrationParams.listValuesIndex;
  // eslint-disable-next-line prefer-destructuring
  mappingRulesIndex = migrationParams.mappingRulesIndex;

  const ctx = getCtxMock(true);
  ctx.env = migrationParams.env;
  ctx.user.roles = [RoleCode.CR];
  ctx.params = ctx.params || {};
  ctx.params.LambdaServiceRequest = Services.LambdaServiceRequest;
  ctx.params.MongoInstance = new MongoInstance(ctx, "Center");
  process.env.DB_ENV = migrationParams.env;

  const listValues = await getListValues();

  const normalizedData = listValues.body.hits.hits.map((item) => ({
    ...item,
    _source: {
      ...item._source,
      name: item._source.name.trim(),
      isWhiteSpaced: item._source.name.trim() !== item._source.name,
    },
  }));

  const duplicates = findDuplicates(normalizedData);

  const mappingRulesResponse = await getAllMappingRules();
  allMappingRules = mappingRulesResponse.body.hits.hits.map((item) => item._source);

  const res: any = [];

  for (const item of duplicates) {
    const expenses1 = await getExpenses(ctx, item?.firstListValue?.ID);
    const expenses2 = await getExpenses(ctx, item?.secondListValue?.ID);
    const hasValue1 = isValueUsedInRule(item?.firstListValue?.ID);
    const hasValue2 = isValueUsedInRule(item?.secondListValue?.ID);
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
