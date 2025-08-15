#!pnpm run migrate-permissions
import * as fileLogger from "@scripts/file-logger";
import { getCtxMock } from "@scripts/mock";

import { Permissions } from "@core/center-sdk";
import { RoleCode, Utils } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";

import { confirmEnv, getFilePermission, loadInputs, type Role } from "./helpers";

const run = async (ctx) => {
  try {
    const { permissionsByFile, rolesByName } = await loadInputs();
    const dbClient = new DynamoDBClient();
    dbClient.setCtx(ctx);

    for (const [filename, permissions] of permissionsByFile.entries()) {
      fileLogger.logger(`Processing permission file ${filename}...`);

      fileLogger.logger(`Total permission for ${filename} - ${permissions.length}`);

      const permissionItems = permissions.map((permission) => {
        return {
          tableName: Permissions.PERMISSIONS_TABLE,
          itemToPut: {
            ...permission,
            PK: permission.orgID,
            SK: permission.entityType.toUpperCase() + "#" + permission.name,
          },
        };
      });

      fileLogger.logger(`Writing to DB permissions for ${filename}...`);
      await dbClient.write(...permissionItems);
    }

    fileLogger.logger("Processing roles...");

    const roleItems = [...rolesByName.values()].map((role: Role) => {
      return {
        tableName: Permissions.PERMISSIONS_TABLE,
        itemToPut: {
          ...role,
          PK: role.orgID,
          SK: role.entityType.toUpperCase() + "#" + role.name,
        },
      };
    });

    fileLogger.logger("Writing roles to DB...");
    await dbClient.write(...roleItems);

    process.exit(0);
  } catch (err: any) {
    fileLogger.logger(`Script failed: ${err.toString()}`);

    process.exit(1);
  }
};

const main = async function () {
  // Wait a second for AWS and other errors to print, so the user doesn't miss interactive prompts in the noise.
  await Utils.wait(1000);
  console.log();

  // FIXME: fix things and then delete this check! (and the warning in the README)
  const forceExit = true;
  if (forceExit) {
    console.error("This script has been disabled. Please see instructions in README.md.");
    process.exit(1);
  }

  const env = await confirmEnv();
  if (!env) {
    process.exit(1);
  }

  const isFileLogsAllowed = await getFilePermission();
  fileLogger.setLoggerConfig({ isFileLogsAllowed });
  fileLogger.logger(env);

  const ctx = getCtxMock(true);
  ctx.env = env;
  ctx.user.roles = [RoleCode.CR];
  process.env.DB_ENV = env;

  await run(ctx);

  // We apparently need this explicit exit
  process.exit(0);
};

if (require.main === module) {
  void main();
}
