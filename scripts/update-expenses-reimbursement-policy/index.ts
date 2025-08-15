import { readFileSync } from "fs";
import path from "path";
import * as fileLogger from "@scripts/file-logger";
import { getCtxMock } from "@scripts/mock";

import { Expenses } from "@core/center-sdk";
import { RoleCode, Services, type IContext } from "@core/common";
import { DefaultTransformer, MongoInstance, toMongoUUID } from "@core/mongo";

type MigrationParams = {
  dryRun: boolean;
  env: string;
  expenseIds: string[];
  newIsOrgDirectPolicyValue: boolean;
  orgID: string;
  scheduledPaymentDateTime?: string;
};

let mongoInstance: MongoInstance;

const getMongo = (ctx: IContext): MongoInstance => {
  if (mongoInstance) return mongoInstance;

  mongoInstance = new MongoInstance(ctx, "Center");
  return mongoInstance;
};

type GetExpensesParams = {
  ctx: IContext;
  expenseIds: string[];
  orgID: string;
};

const getExpenses = async ({ ctx, orgID, expenseIds }: GetExpensesParams) => {
  ctx.user.orgID = orgID;
  const mongo = getMongo(ctx);
  const transformer = new DefaultTransformer(ctx, "ID", orgID);
  const wrapper = await mongo.getWrapper("Expense", transformer);
  return wrapper.findArray({
    "_id.ID": { $in: expenseIds.map(toMongoUUID) },
  });
};

type UpdateExpenseParams = {
  ctx: IContext;
  dryRun: boolean;
  expense;
  newIsOrgDirectPolicyValue: boolean;
  wrapper;
  scheduledPaymentDateTime?: string;
};

const updateExpense = async ({
  ctx,
  wrapper,
  expense,
  dryRun,
  newIsOrgDirectPolicyValue,
  scheduledPaymentDateTime,
}: UpdateExpenseParams): Promise<void> => {
  fileLogger.logger(`Updating expense = ${expense.ID}`);

  if (scheduledPaymentDateTime) {
    const isoFormat = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

    if (!isoFormat.test(scheduledPaymentDateTime)) {
      throw new Error("scheduledPaymentDateTime must be in ISO format: YYYY-MM-DDTHH:mm:ss.sssZ");
    }
    const data = {
      $set: {
        "fields.reimbursement.scheduledPaymentDateTime": scheduledPaymentDateTime,
      },
    };

    if (!dryRun) {
      try {
        ctx.alias = "migration";
        await wrapper.updateByID(expense.ID, data, undefined, true);
      } catch (err) {
        fileLogger.logger(
          `Failed to update scheduledPaymentDateTime for expense with id = ${
            expense.ID
          }, error message = ${String(err)}`,
        );
      }
    }
  } else if (expense.fields?.reimbursement?.isOrgDirectPolicy === !newIsOrgDirectPolicyValue) {
    const data = {
      $set: {
        "fields.reimbursement.isOrgDirectPolicy": newIsOrgDirectPolicyValue,
      },
    };

    fileLogger.logger(JSON.stringify(data, null, 4));
    if (!dryRun) {
      try {
        ctx.alias = "migration";
        await wrapper.updateByID(expense.ID, data, undefined, true);
        ctx.alias = "stable";
        await Expenses.runExpensePolicy(ctx, expense.ID);
      } catch (err) {
        fileLogger.logger(
          `Failed to update expense with id = ${expense.ID}, error message = ${String(err)}`,
        );
      }
    }
  } else {
    fileLogger.logger(`Expense with id = ${expense.ID} has different policy.`);
  }
};

const main = async (): Promise<void> => {
  const filePath = path.resolve("input", "input.json");

  let rawInput: string;
  try {
    rawInput = readFileSync(filePath, "utf8");
  } catch (err) {
    console.error("Please provide input/input.json file with configuration.");
    throw err;
  }

  const {
    dryRun,
    env,
    expenseIds,
    newIsOrgDirectPolicyValue,
    orgID,
    scheduledPaymentDateTime,
  }: MigrationParams = JSON.parse(rawInput);

  fileLogger.setLoggerConfig({ isFileLogsAllowed: true });
  fileLogger.logger(env);

  process.env.TSID_ENVIRONMENT = env;
  process.env.DB_ENV = env;

  const ctx = getCtxMock(true);
  ctx.env = env;
  ctx.user.roles = [RoleCode.CR];
  ctx.user.orgID = orgID;
  ctx.params = {
    LambdaServiceRequest: Services.LambdaServiceRequest,
    MongoInstance: new MongoInstance(ctx, "Center"),
  };
  ctx.alias = "migration";

  const mongoExpenses = await getExpenses({ ctx, orgID, expenseIds });

  fileLogger.logger(`Requested expense count: ${expenseIds.length}`);
  fileLogger.logger(`Fetched from DB: ${mongoExpenses.length}`);

  const mongo = getMongo(ctx);
  const transformer = new DefaultTransformer(ctx, "ID", orgID);
  const wrapper = await mongo.getWrapper("Expense", transformer);

  for (const expense of mongoExpenses) {
    await updateExpense({
      ctx,
      wrapper,
      expense,
      dryRun,
      newIsOrgDirectPolicyValue,
      scheduledPaymentDateTime,
    });
  }

  fileLogger.logger("Migration finished");
};

void main();
