import { readFileSync } from "fs";
import path from "path";
import * as fileLogger from "@scripts/file-logger";
import { getCtxMock } from "@scripts/mock";

import { RoleCode, Services, type IUserWithData } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";
import { DefaultTransformer, MongoInstance, toMongoUUID } from "@core/mongo";

type TCcToUpdate = Record<
  string,
  {
    ID: string;
    spenders: string[];
  }
>;

let migrationParams: any;
let mongoInstance: MongoInstance;
let orgID: string;
let dryRun = true;

const getMongo = ({ ctx }): MongoInstance => {
  if (mongoInstance) {
    return mongoInstance;
  }
  MongoInstance.useStandardEndpoint = true;
  mongoInstance = new MongoInstance(ctx, "Center");
  return mongoInstance;
};

const getCostCenters = async ({ ctx }) => {
  ctx.user.orgID = orgID;
  const mongo = getMongo({ ctx });
  const transformer = new DefaultTransformer(ctx, "ID", orgID);
  const wrapper = await mongo.getWrapper("CostCenter", transformer);
  const costCenters = await wrapper.findArray({});
  return costCenters;
};

const updateCostCenter = async ({ ctx, ID, spenders }) => {
  const mongo = getMongo({ ctx });
  const collection = await mongo.getCollection("CostCenter");
  await collection.updateOne(
    { "_id.orgID": toMongoUUID(orgID), "_id.ID": toMongoUUID(ID) },
    {
      $set: {
        spenders,
      },
    },
  );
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

  orgID = migrationParams.orgid;
  // eslint-disable-next-line prefer-destructuring
  dryRun = migrationParams.dryRun;

  const ctx = getCtxMock(true);
  ctx.env = migrationParams.env;
  ctx.user.roles = [RoleCode.CR];
  ctx.params = ctx.params || {};
  ctx.params.LambdaServiceRequest = Services.LambdaServiceRequest;
  ctx.params.MongoInstance = new MongoInstance(ctx, "Center");
  process.env.DB_ENV = migrationParams.env;
  const usersTableName = "UsersMapping";
  const dbClient = new DynamoDBClient();
  dbClient.setCtx(ctx);

  const allUsers = await dbClient.read<IUserWithData>(usersTableName, {
    indexName: "orgID-index",
    key: { orgID },
  });
  fileLogger.logger(`Loaded ${allUsers.length} users`);
  const allCostCenters = await getCostCenters({ ctx });
  fileLogger.logger(`Loaded ${allCostCenters.length} cc`);

  const allCcMap = allCostCenters.reduce((acc, cc) => {
    acc[cc.ID] = cc;
    return acc;
  }, {});
  const ccToUpdate: TCcToUpdate = {};

  for (const user of allUsers) {
    // Check if user exist as a spender in all cost centers they have
    const userCcs = user.costCenters?.map((cc) => cc.ID) ?? [];
    userCcs.forEach((ccID) => {
      const cc = allCcMap[ccID];
      if (!cc?.spenders) return;

      const isInSpenders = cc.spenders.find((s) => s === user.ID);
      if (!isInSpenders) {
        fileLogger.logger(`User ${user.ID} not in spenders of cc ${ccID}`);
        if (ccToUpdate[ccID]) {
          // @ts-expect-error TS2532
          ccToUpdate[ccID].spenders.push(user.ID);
        } else {
          ccToUpdate[ccID] = {
            ID: ccID,
            spenders: [...cc.spenders, user.ID],
          };
        }
      }
    });
  }
  fileLogger.logger(`${Object.keys(ccToUpdate).length} cc to update`);

  const output: any = {
    successItems: [],
    failedItems: [],
  };

  if (!dryRun) {
    for (const item of Object.values(ccToUpdate)) {
      try {
        fileLogger.logger(`Updating CostCenter ID: ${item.ID}`);
        await updateCostCenter({ ctx, ID: item.ID, spenders: item.spenders });
        fileLogger.logger(`CostCenter ID: ${item.ID} updated`);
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

  await MongoInstance.close();
  return;
};

// eslint-disable-next-line @typescript-eslint/no-floating-promises
main();
