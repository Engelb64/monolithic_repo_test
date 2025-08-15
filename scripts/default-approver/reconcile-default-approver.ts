import { ask } from "@scripts/console";
import { logger as log } from "@scripts/file-logger";
import { getCtxMock } from "@scripts/mock";

import type { DefaultApprover } from "@core/center-sdk";
import { RoleCode, Services, Utils, type IDefaultApprover, type IUserWithData } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";

import { selectOrganizations } from "./helpers/selectOrganizations.js";

type DefaultApproverRecordKey = {
  "GSI1-PK": `ORG#${string}`;
  "GSI1-SK"?: `USERID#${string}#STATUS#${string}#UPDATEDDATE#${string}#ID#${string}`;
};

type DefaultApproverRecord = DefaultApprover & {
  PK: `ORG#${string}`;
  SK: `USERID#${string}#ID#${string}`;
} & DefaultApproverRecordKey;

const confirmWrites = true;

const usersTableName = "UsersMapping";
const schedulesTableName = "users-defaultApprover";

const getEnv = async () => await ask("Environment", "dev");

const confirm = async (text) => !confirmWrites || (await ask(`${text} y/n`)) === "y";

const run = async (ctx) => {
  log("Starting reconciliation of default approvers...");

  const dbClient = new DynamoDBClient();
  dbClient.setCtx(ctx);

  // select organizations for migration
  const organizationsIDs = await selectOrganizations(ctx);
  // Exclude orgs with effective approver feature disabled
  for (const orgID of organizationsIDs.filter(
    (x) =>
      ![
        "2ef3aa33-33dc-4474-bf13-e0f6ff75969e",
        "5d60249a-a38f-4aa6-bd91-ddfbe3f4c44d",
        "5b38918a-859a-4f5f-8d55-2067404d7a5a",
        "12bd1b78-c3fc-4b9c-a416-b1547f7a2cd4",
        "13880bf0-76f1-4550-8bea-15372d855890",
        "385c592e-8f1d-4d96-b309-8b18b8763c91",
        "ff83bfa1-a062-445c-a0dc-54acc66ff3f0",
        "a41357ff-c44d-410e-add3-34e4c8f059c7",
        "7a367501-028f-4279-bbbe-e63bf1f62ef6",
        "0d293e82-ebe5-4302-885f-11dd83425cd0",
        "b826a5c7-3795-4941-8c2a-e47bd26491d2",
        "e127e253-0475-4388-9d98-55ff214e0180",
        "972bfe3a-5667-4400-824e-4bd52f2495b2",
        "bd56cad6-4683-46d7-9808-6668093d140e",
        "0c263836-c9e2-40ef-9d0d-1286f46c2070",
        "14f7cb92-e26b-4992-8468-d48e8792db2f",
        "bf00606f-1443-4d86-aa68-097ddc304988",
        "c4978a86-8d7c-4287-a58a-09cfcd3e183f",
        "ce1bbb7e-7731-4d5d-9681-f058a86c7f4c",
        "4acab440-a164-4ca1-895f-cdc6ebe2b262",
        "139f7528-1e33-41b4-b4b8-3399f8e3e18c",
        "1960d68a-4357-42ae-ae64-ae86af66712c",
        "694b9624-cf25-4dd3-aacd-057dee1378e1",
        "9c7056bb-5a17-4cc0-a1f4-f73df25ccc97",
        "fec4bb7c-d56c-49b0-985e-3d5371444c31",
        "a994c303-b099-48b4-a3e6-13f82dfe9d5d",
        "e80a44c6-cee6-4d94-9587-4ac44f8db435",
      ].includes(x),
  )) {
    log();
    log(`Starting migration for ${orgID} organization...`);
    ctx.user.orgID = orgID;

    log();
    log("Getting users...");
    const allUsers = await dbClient.read<IUserWithData>(usersTableName, {
      indexName: "orgID-index",
      key: { orgID },
    });
    const allUsersMap: Record<string, IUserWithData> = {};
    for (const user of allUsers) {
      allUsersMap[user.ID] = user;
    }
    log(`Got ${allUsers.length} users in org: ${orgID}`);

    log();
    log("Getting schedules...");

    const key: DefaultApproverRecordKey = {
      "GSI1-PK": `ORG#${orgID}`,
    };

    // Using GSI1 here to get correct sorting order
    const defaultSchedules = await dbClient.read<DefaultApproverRecord>(schedulesTableName, {
      indexName: "GSI1",
      key,
      filter: { status: "PROCESSED" },
    });
    const manualMap: Record<string, DefaultApproverRecord> = {};
    const scheduledMap: Record<string, DefaultApproverRecord> = {};
    for (const schedule of defaultSchedules) {
      if (
        schedule["GSI1-SK"]?.startsWith(`USERID#${schedule.userId}#STATUS#PROCESSED#UPDATEDDATE#`)
      ) {
        // Baseline approver. Last (most recent) record wins
        if (
          manualMap[schedule.userId] &&
          schedule.updatedAt! <= manualMap[schedule.userId]!.updatedAt!
        ) {
          console.warn(`Unordered schedules for user ${schedule.userId}`, {
            old: manualMap[schedule.userId],
            new: schedule,
          });
        }
        manualMap[schedule.userId] = schedule;
      } else {
        // Scheduled approver that came to effect.
        // Last record with most recent effective date wins
        if (
          scheduledMap[schedule.userId] &&
          schedule.effectiveDate! < scheduledMap[schedule.userId]!.effectiveDate!
        ) {
          console.warn(`Unordered schedules for user ${schedule.userId}`, {
            old: scheduledMap[schedule.userId],
            new: schedule,
          });
        }
        scheduledMap[schedule.userId] = schedule;
      }
    }
    log(`Got ${defaultSchedules.length} processed default approval schedules in org: ${orgID}`);

    log();
    log("Checking schedules for existing users");
    for (const user of allUsers) {
      const manualSchedule = manualMap[user.ID];
      const scheduledSchedule = scheduledMap[user.ID];
      const schedule =
        !manualSchedule ||
        (scheduledSchedule && scheduledSchedule.updatedAt! >= manualSchedule.updatedAt!)
          ? scheduledSchedule
          : manualSchedule;
      if ((user.defaultApprover?.ID ?? null) === (schedule?.approverId ?? null)) {
        continue;
      }

      const approver = schedule?.approverId ? allUsersMap[schedule.approverId] : undefined;
      if (schedule?.approverId && !approver) {
        console.warn(`Failed to find approver user ${schedule?.approverId}`);
      }

      const defaultApprover: IDefaultApprover | null = approver
        ? {
            ID: approver.ID,
            name: `${approver.firstName} ${approver.lastName}`,
          }
        : null;
      try {
        console.warn(
          `Approver for user ${user.ID} is ${user.defaultApprover?.ID ?? null}, but should be`,
          defaultApprover,
        );
        if (await confirm("Do you want to reconcile default approver for user?")) {
          user.defaultApprover = defaultApprover;
          (user as any).defaultApproverID = defaultApprover?.ID ?? null;
          user.defaultApproverName = defaultApprover?.name ?? "!";
          await dbClient.write({
            tableName: usersTableName,
            itemToPut: user,
          });

          log(`Default approver successfully updated for user ${user.ID}`);
          log();
          await Utils.wait(100);
        }
      } catch (error) {
        log(`Error updating default approver for user ${user.ID}`, JSON.stringify(error), true);
        log();
      }
    }
    log(`Data was reconciled for ${allUsers.length} users`);

    log(`Reconciliation for ${orgID} organization completed.`);
  }
};

const go = async () => {
  const env: any = await getEnv();
  log(env);

  process.env.TSID_ENVIRONMENT = env;
  const params = {
    LambdaServiceRequest: Services.LambdaServiceRequest,
  };
  const ctx = getCtxMock(true, params);
  ctx.env = env;
  ctx.user.roles = [RoleCode.CR];
  process.env.DB_ENV = env;

  // eslint-disable-next-line no-constant-condition
  while (true) {
    await run(ctx);
    log(
      "====================================== Selected org were reconciled successfully. ======================================",
    );
    const runAgain = await ask("Do you want to reconcile more orgs? y/n");
    if (runAgain === "y") {
      continue;
    } else {
      log("All done");
      return -1;
    }
  }
};

const main = async () => {
  try {
    const result = await go();
    log(JSON.stringify(result));
  } catch (error) {
    log(JSON.stringify(error), "", true);
    // eslint-disable-next-line unicorn/no-process-exit
    process.exit(1);
  }
};
void main();
