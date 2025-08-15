import { readFileSync } from "fs";
import path from "path";
import * as fileLogger from "@scripts/file-logger";
import { getCtxMock } from "@scripts/mock";

import { Organizations, type IOrganization } from "@core/center-sdk";
import { RoleCode, Services, type IContext } from "@core/common";
import { DefaultTransformer, MongoInstance, revertToStringID, toMongoUUID } from "@core/mongo";

const BATCH_SIZE = 1000;
let mongoInstance: MongoInstance;

enum SortRank {
  Highest = 0,
  High,
  Medium,
  Low,
  Lowest,
}

const getRankValue = (hasValue: boolean, hasMultipleValues: boolean) => {
  if (hasMultipleValues) return SortRank.Medium;
  return hasValue ? SortRank.High : SortRank.Low;
};

const getAllOrganizations = async (ctx: IContext): Promise<IOrganization[]> => {
  const organizations = await Organizations.getOrganizationsPrivate(ctx);
  return organizations as IOrganization[];
};

const processExpensesForOrg = async (
  org: IOrganization,
  ctx: IContext,
  dryRun: boolean,
): Promise<void> => {
  fileLogger.logger(`Processing expenses for org ${org.name} = ${org.ID}. Dry run: ${dryRun}`);

  ctx.user.orgID = org.ID;

  const mongo = getMongo(ctx);
  const transformer = new DefaultTransformer(ctx, "ID", org.ID);

  const expenseWrapper = await mongo.getWrapper("Expense", transformer);
  const expenseCollection = await mongo.getCollection("Expense");

  // The correct behavior was introduced in FS-483 together with cc rank and et rank properties
  // If rank properties exists, it means that the expense was already processed and we don't need to update it
  const query = {
    "splits.0": { $exists: true },
    $or: [{ expenseTypeRank: { $exists: false } }, { costCenterRank: { $exists: false } }],
  };

  const projection = {
    _id: 1,
    splits: 1,
  };

  const totalExpensesToUpdateCount = await expenseWrapper.countDocuments(
    JSON.parse(JSON.stringify(query)),
  );
  fileLogger.logger(`Total expenses to update: ${totalExpensesToUpdateCount}`);

  // eslint-disable-next-line unicorn/no-array-method-this-argument, unicorn/no-await-expression-member
  const cursor = (await expenseWrapper.find(query, { projection })).batchSize(BATCH_SIZE);

  let expensesProcessed = 0;
  let expensesUpdated = 0;
  const bulkOps: any[] = [];

  while (await cursor.hasNext()) {
    const batch = await cursor.toArray();

    for (const expenseDoc of batch) {
      if (expenseDoc?.splits) {
        // eslint-disable-next-line prefer-destructuring
        const firstSplit = expenseDoc.splits[0];

        const updateFields: any = {};

        updateFields.expenseTypeID =
          firstSplit.expenseType?.ID && revertToStringID(firstSplit.expenseType?.ID)[0];
        updateFields.expenseTypeName = firstSplit.expenseType?.name;
        updateFields.expenseTypeRank = getRankValue(
          updateFields.expenseTypeID,
          expenseDoc.splits.some(
            (split) => split.expenseType?.name !== updateFields.expenseTypeName,
          ),
        );

        updateFields.costCenterID =
          firstSplit.costCenter?.ID && revertToStringID(firstSplit.costCenter?.ID)[0];
        updateFields.costCenterName = firstSplit.costCenter?.name;
        updateFields.costCenterRank = getRankValue(
          updateFields.costCenterID,
          expenseDoc.splits.some((split) => split.costCenter?.name !== updateFields.costCenterName),
        );

        if (Object.keys(updateFields).length > 0) {
          bulkOps.push({
            updateOne: {
              filter: { "_id.ID": toMongoUUID(expenseDoc.ID) },
              update: { $set: { ...updateFields, "_meta.skip": true } },
            },
          });
        }

        expensesProcessed += 1;

        if (bulkOps.length >= BATCH_SIZE) {
          if (!dryRun) {
            const bulkWriteResult = await expenseCollection.bulkWrite(bulkOps, { ordered: false });
            fileLogger.logger(`Bulk write result: ${JSON.stringify(bulkWriteResult, null, 4)}`);
            expensesUpdated += bulkOps.length;
          }
          bulkOps.length = 0;
          fileLogger.logger(
            `Processed ${expensesProcessed} expenses for org ${org.name}. Updated ${expensesUpdated} expenses.`,
          );
        }
      }
    }
  }

  if (bulkOps.length > 0) {
    if (!dryRun) {
      const bulkWriteResult = await expenseCollection.bulkWrite(bulkOps, { ordered: false });
      fileLogger.logger(`Bulk write result: ${JSON.stringify(bulkWriteResult, null, 4)}`);
      expensesUpdated += bulkOps.length;
    }
    fileLogger.logger(
      `Processed ${expensesProcessed} expenses for org ${org.name}. Updated ${expensesUpdated} expenses.`,
    );
  }

  fileLogger.logger(`Finished processing expenses for org ${org.name} = ${org.ID}`);
};

const getMongo = (ctx): MongoInstance => {
  if (mongoInstance) {
    return mongoInstance;
  }
  mongoInstance = new MongoInstance(ctx, "Center");
  return mongoInstance;
};

const main = async function () {
  let migrationParams;
  const filePath = path.resolve("input", "input.json");
  try {
    migrationParams = JSON.parse(readFileSync(filePath, "utf8"));
  } catch (err) {
    console.error("Please provide input/input.json file with configuration.");
    throw err;
  }
  const { env } = migrationParams;
  const { dryRun } = migrationParams;
  const { verifyResults } = migrationParams;
  fileLogger.setLoggerConfig({ isFileLogsAllowed: true });
  fileLogger.logger(`Environment: ${env}`);

  if (!dryRun && verifyResults) {
    throw new Error("Cannot verify results without dry run.");
  }

  process.env.TSID_ENVIRONMENT = env;
  process.env.DB_ENV = env;
  const ctx = getCtxMock(true);
  ctx.env = env;
  ctx.user.roles = [RoleCode.CR];
  ctx.params = ctx.params || {};
  ctx.params.LambdaServiceRequest = Services.LambdaServiceRequest;

  if (verifyResults) {
    fileLogger.logger("Verifying results...");
    const mongo = getMongo(ctx);
    const expenseCollection = await mongo.getCollection("Expense");
    // Intentionally not filtering by orgID, as we want to verify all expenses
    const notUpdatedExpensesCount = await expenseCollection.countDocuments({
      "splits.0": { $exists: true },
      _deleted: null,
      $or: [{ expenseTypeRank: { $exists: false } }, { costCenterRank: { $exists: false } }],
    });

    fileLogger.logger(
      `Results verification summary: ${
        notUpdatedExpensesCount
          ? "All good!"
          : `There are ${notUpdatedExpensesCount} expenses that were not updated.`
      }`,
    );
  } else {
    const allOrgs = await getAllOrganizations(ctx);

    const { orgIds } = migrationParams;
    const inputOrgIds = orgIds?.length ? allOrgs.filter((org) => orgIds.includes(org.ID)) : allOrgs;
    for (const org of inputOrgIds) {
      try {
        await processExpensesForOrg(org, ctx, dryRun);
      } catch (err) {
        fileLogger.logger(
          `Failed to process expenses for org ${org.name} = ${org.ID}. Error: ${
            (err as Error).message
          } ${(err as Error).stack}`,
          JSON.stringify(err, null, 4),
        );
      }
    }
  }

  await MongoInstance.close();

  fileLogger.logger("Script execution completed.");
};

void main();
