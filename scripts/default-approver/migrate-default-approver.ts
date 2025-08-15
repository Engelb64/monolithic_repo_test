import { ask } from "@scripts/console";
import { logger as log } from "@scripts/file-logger";
import { getCtxMock } from "@scripts/mock";

import type { DefaultApprover, IPolicyRuleRecord } from "@core/center-sdk";
import { RoleCode, Services, Time, Utils, type IUserWithData } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";

import { ConditionOperator } from "../../packages/rule-builder/src/types.js";
import { selectOrganizations } from "./helpers/selectOrganizations.js";

type DefaultApproverRecordKey = {
  PK: `ORG#${string}`;
  SK?: `USERID#${string}#ID#${string}`;
};

type DefaultApproverRecord = DefaultApprover & {
  "GSI1-PK": `ORG#${string}`;
  "GSI1-SK": `USERID#${string}#STATUS#${string}#UPDATEDDATE#${string}#ID#${string}`;
} & DefaultApproverRecordKey;

const doDeleteSchedules = true;
const doCreateSchedules = true;
const doUpdateSchedules = true;
const doDeleteRules = false;
const confirmWrites = false;

const usersTableName = "UsersMapping";
const schedulesTableName = "users-defaultApprover";
const rulesTableName = "Rules";

const getEnv = async () => await ask("Environment", "dev");

const confirm = async (text) => !confirmWrites || (await ask(`${text} y/n`)) === "y";

const run = async (ctx) => {
  log("Starting migration of default approvers...");

  const dbClient = new DynamoDBClient();
  dbClient.setCtx(ctx);

  // select organizations for migration
  const organizationsIDs = await selectOrganizations(ctx);
  for (const orgID of organizationsIDs) {
    log();
    log(`Starting migration for ${orgID} organization...`);
    ctx.user.orgID = orgID;

    log();
    log("Getting users...");
    const allUsers = await dbClient.read<IUserWithData>(usersTableName, {
      indexName: "orgID-index",
      key: { orgID },
    });
    log(`Got ${allUsers.length} users in org: ${orgID}`);

    log();
    log("Getting rules...");
    const allRules = await dbClient.read<IPolicyRuleRecord>(rulesTableName, {
      indexName: "orgID-type-index",
      key: {
        orgID,
        type: "expenses.approval.setApprover.default",
      },
    });
    log(`Got ${allRules.length} default approval rules in org: ${orgID}`);

    log();
    log("Getting schedules...");

    const key: DefaultApproverRecordKey = {
      PK: `ORG#${orgID}`,
    };

    const defaultSchedules = await dbClient.read<DefaultApproverRecord>(schedulesTableName, {
      key,
      filter: { type: "MANUAL" },
    });
    const schedulesMap = {};
    defaultSchedules.forEach((schedule) => (schedulesMap[schedule.userId] = schedule));
    log(`Got ${defaultSchedules.length} default approval manual schedules in org: ${orgID}`);

    log();
    log("Mapping rules to user IDs...");
    const existingApprovalRulesPerUserID: Record<string, IPolicyRuleRecord> = {};
    for (const rule of allRules) {
      const condition = (rule.evaluation?.conditions ?? []).find(
        (item) =>
          item.operator === ConditionOperator.EQ && item.property === "userID" && item.value,
      );
      if (!condition) continue;
      const userID = condition.value as string;
      const defaultApproverRule = existingApprovalRulesPerUserID[userID];
      if (!defaultApproverRule) {
        existingApprovalRulesPerUserID[userID] = rule;
        continue;
      }
      log(
        `User ${userID} has multiple default approval rules ${JSON.stringify(
          defaultApproverRule,
        )} and ${JSON.stringify(rule)}!`,
      );
      if (doDeleteRules && (await confirm("Do you want to delete one of the rules?"))) {
        let ruleToDelete = rule;
        if (await confirm("Do you want to delete first rule?")) {
          ruleToDelete = defaultApproverRule;
          existingApprovalRulesPerUserID[userID] = rule;
        }

        await dbClient.write({
          tableName: rulesTableName,
          keyToDelete: { ID: ruleToDelete.ID },
        });

        log(`${JSON.stringify(ruleToDelete)} successfully deleted!`);
        log();
        await Utils.wait(500);
      }
    }

    log();
    log("Checking existing schedules");
    for (const schedule of defaultSchedules) {
      const userID = schedule.userId;
      const defaultApproverRule = existingApprovalRulesPerUserID[userID];
      if (schedule.createdAt !== defaultApproverRule?.createdDateTime) {
        // Not created by migration script. Skipping
        continue;
      }
      delete existingApprovalRulesPerUserID[userID];

      try {
        if (defaultApproverRule) {
          const action = defaultApproverRule.evaluation.actions?.[0];
          const approverID = action?.approver?.ID ?? action?.approvers?.[0]?.ID ?? null;
          if (schedule.approverId === approverID) {
            continue;
          }
          log(
            `Approver for user ${userID} has changed from ${schedule.approverId} to ${approverID}`,
          );
          if (
            doUpdateSchedules &&
            (await confirm("Do you want to update default approver for user?"))
          ) {
            schedule.approverId = approverID;
            schedule["GSI1-SK"] =
              `USERID#${userID}#STATUS#${schedule.status}#UPDATEDDATE#${schedule.updatedAt}#ID#${schedule.id}`;
            await dbClient.write({
              tableName: schedulesTableName,
              itemToPut: schedule,
            });

            log(`Approver for user ${userID} successfully changed to ${approverID}`);
            log();
            await Utils.wait(100);
          }
        } else {
          console.warn(`User ${userID} should have no approval rule`);
          if (
            doDeleteSchedules &&
            (await confirm("Do you want to delete default approver for user?"))
          ) {
            await dbClient.write({
              tableName: schedulesTableName,
              keyToDelete: {
                PK: schedule.PK,
                SK: schedule.SK,
              },
            });

            log(`Approver for user ${userID} successfully deleted`);
            log();
            await Utils.wait(100);
          }
        }
      } catch (error) {
        log(
          `Error updating or deleting default approver for user ${userID}`,
          JSON.stringify(error),
          true,
        );
        log();
      }
    }

    log();
    log("Checking schedules for existing default approval rules");
    for (const userID of Object.keys(existingApprovalRulesPerUserID)) {
      const defaultApproverRule = existingApprovalRulesPerUserID[userID];

      try {
        if (!defaultApproverRule) {
          log("Impossible!", "", true);
          continue;
        }
        const action = defaultApproverRule.evaluation.actions?.[0];
        const approverID = action?.approver?.ID ?? action?.approvers?.[0]?.ID ?? null;
        console.warn(`Approver for user ${userID} should be ${approverID}`);
        if (
          doCreateSchedules &&
          (await confirm("Do you want to create default approver for user?"))
        ) {
          const ID = Utils.newID();
          const createdAt = defaultApproverRule.createdDateTime;
          const updatedAt = createdAt;
          const status = "PROCESSED";
          const schedule: DefaultApproverRecord = {
            PK: `ORG#${orgID}`,
            SK: `USERID#${userID}#ID#${ID}`,
            "GSI1-PK": `ORG#${orgID}`,
            "GSI1-SK": `USERID#${userID}#STATUS#${status}#UPDATEDDATE#${updatedAt}#ID#${ID}`,
            approverId: approverID,
            id: ID,
            orgId: orgID,
            userId: userID,
            fromEffectiveDate: false,
            createdAt,
            updatedAt,
            effectiveDate: null,
            status,
            type: "MANUAL",
          };
          await dbClient.write({
            tableName: schedulesTableName,
            itemToPut: schedule,
          });

          log(`Approver for user ${userID} successfully changed to ${approverID}`);
          log();
          await Utils.wait(100);
        }
      } catch (error) {
        log(`Error migrating default approver for user ${userID}`, JSON.stringify(error), true);
        log();
      }
    }
    log(`Rules for ${Object.keys(existingApprovalRulesPerUserID).length} users were migrated!`);

    log();
    log("Checking schedules for existing users");
    for (const user of allUsers) {
      if (existingApprovalRulesPerUserID[user.ID] || schedulesMap[user.ID]) {
        log(`Manual schedule already exists for user ${user.ID}`);
        continue;
      }

      try {
        console.warn(`Approver for user ${user.ID} should be Unassigned`);
        if (
          doCreateSchedules &&
          (await confirm("Do you want to create default approver for user?"))
        ) {
          const ID = Utils.newID();
          const createdAt = Time.now();
          const updatedAt = createdAt;
          const status = "PROCESSED";
          const schedule: DefaultApproverRecord = {
            PK: `ORG#${orgID}`,
            SK: `USERID#${user.ID}#ID#${ID}`,
            "GSI1-PK": `ORG#${orgID}`,
            "GSI1-SK": `USERID#${user.ID}#STATUS#${status}#UPDATEDDATE#${updatedAt}#ID#${ID}`,
            approverId: null,
            id: ID,
            orgId: orgID,
            userId: user.ID,
            fromEffectiveDate: false,
            createdAt,
            updatedAt,
            effectiveDate: null,
            status,
            type: "MANUAL",
          };
          await dbClient.write({
            tableName: schedulesTableName,
            itemToPut: schedule,
          });

          log(`Approver record for user ${user.ID} successfully created`);
          log();
          await Utils.wait(100);
        }
      } catch (error) {
        log(
          `Error creating default approver record for user ${user.ID}`,
          JSON.stringify(error),
          true,
        );
        log();
      }
    }
    log(`Default approval records for ${allUsers.length} users were created!`);

    log(`Migration for ${orgID} organization completed.`);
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
      "====================================== Selected org were migrated successfully. ======================================",
    );
    const runAgain = await ask("Do you want to migrate more orgs? y/n");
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
