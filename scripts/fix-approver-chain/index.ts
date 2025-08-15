import { readFileSync } from "fs";
import path from "path";
import * as fileLogger from "@scripts/file-logger";
import { getCtxMock } from "@scripts/mock";

import { RoleCode, Services } from "@core/common";
import { DefaultTransformer, MongoInstance, toMongoUUID } from "@core/mongo";

let migrationParams: any;
let mongoInstance: MongoInstance;
let orgID = "";
let expenseIds = [];
let dryRun = true;

const getMongo = (ctx): MongoInstance => {
  if (mongoInstance) {
    return mongoInstance;
  }
  mongoInstance = new MongoInstance(ctx, "Center");

  return mongoInstance;
};

const getExpenses = async (ctx) => {
  ctx.user.orgID = orgID;
  const mongo = getMongo(ctx);
  const transformer = new DefaultTransformer(ctx, "ID", orgID);
  const wrapper = await mongo.getWrapper("Expense", transformer);
  const expenses = await wrapper.findArray({
    "_id.ID": { $in: expenseIds.map((item) => toMongoUUID(item)) },
  });
  return expenses;
};

const updateExpense = async (ctx, wrapper, expense) => {
  fileLogger.logger(`Updating expense = ${expense.ID}`);
  ctx.user.orgID = orgID;
  ctx.alias = "migration";
  if (expense.approvers?.length) {
    const isPendingExist = expense.approvers.find((item) => item.status === "pending");
    const allApproved = expense.approvers.every((item) => item.status === "approved");
    if (!isPendingExist && !allApproved) {
      let firstApproverWasModified = false;
      const approvers = expense.approvers.map((item) => {
        if (!firstApproverWasModified && item.status === "conditional") {
          item.status = "pending";
          firstApproverWasModified = true;
        }
        return item;
      });

      const data = {
        $set: {
          approvers,
        },
      };

      fileLogger.logger(JSON.stringify(data, null, 4));
      if (!dryRun) {
        try {
          await wrapper.updateByID(expense.ID, data, undefined, true);
        } catch (err) {
          fileLogger.logger(
            JSON.stringify(
              // eslint-disable-next-line @typescript-eslint/restrict-template-expressions
              `Failed to update expense with id = ${expense.ID}, error message = ${err}`,
              null,
              4,
            ),
          );
        }
      }
    }
  } else {
    fileLogger.logger(`Empty apprrovers for expense = ${expense.ID}`);
  }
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
  // eslint-disable-next-line prefer-destructuring
  dryRun = migrationParams.dryRun;
  // eslint-disable-next-line prefer-destructuring
  orgID = migrationParams.orgID;
  // eslint-disable-next-line prefer-destructuring
  expenseIds = migrationParams.expenseIds;

  const ctx = getCtxMock(true);
  ctx.env = migrationParams.env;
  ctx.user.roles = [RoleCode.CR];
  ctx.params = ctx.params || {};
  ctx.params.LambdaServiceRequest = Services.LambdaServiceRequest;
  ctx.params.MongoInstance = new MongoInstance(ctx, "Center");
  process.env.DB_ENV = migrationParams.env;

  const mongoExpenses = await getExpenses(ctx);

  fileLogger.logger(JSON.stringify(expenseIds.length, null, 4));

  fileLogger.logger(JSON.stringify(mongoExpenses.length, null, 4));

  const mongo = getMongo(ctx);
  const transformer = new DefaultTransformer(ctx, "ID", orgID);
  const wrapper = await mongo.getWrapper("Expense", transformer);

  for (const expense of mongoExpenses) {
    await updateExpense(ctx, wrapper, expense);
  }

  fileLogger.logger("Migration finished");

  return;
};

// eslint-disable-next-line @typescript-eslint/no-floating-promises
main();
