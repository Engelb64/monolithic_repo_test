#!pnpm run sync-permissions
import { getCtxMock } from "@scripts/mock";

import { Env, RoleCode, Utils, type IContext } from "@core/common";

import { getDbRolesAndPermissions, loadInputs, type Permission, type Role } from "./helpers";

const reconcilePermissions = ({
  permissionsByName,
  dbPermissionsByName,
}: {
  dbPermissionsByName: Map<string, Permission>;
  permissionsByName: Map<string, Permission>;
}) => {
  const allPermissions = [
    ...new Set([...permissionsByName.keys(), ...dbPermissionsByName.keys()]),
  ].sort();
  const report: Record<string, Record<string, any>> = {};

  for (const name of allPermissions) {
    const permission = permissionsByName.get(name);
    const dbPermission = dbPermissionsByName.get(name);
    if (permission && dbPermission) {
      const messages: string[] = [];
      const permissionPerms = new Set(permission.paths);
      const dbPermissionPerms = new Set(dbPermission.paths);
      // no fancy modern sets for us; calculate difference by hand
      const missingFromDb = [
        ...(permission.paths?.filter((r) => !dbPermissionPerms.has(r)) ?? []),
      ].sort();
      const missingFromLocal = [
        ...(dbPermission.paths?.filter((r) => !permissionPerms.has(r)) ?? []),
      ].sort();
      if (missingFromDb.length && missingFromLocal.length) {
        report[name] = {
          message: "path differences in both permissions",
          missingFromDb,
          missingFromLocal,
        };
      } else if (missingFromDb.length) {
        report[name] = { missingFromDb };
        messages.push("missing db paths");
      } else if (missingFromLocal.length) {
        report[name] = { missingFromLocal };
        messages.push("missing local paths");
      }

      if (permission.deny !== dbPermission.deny) {
        messages.push(
          `mismatched property: deny. local = ${permission.deny}; db = ${dbPermission.deny}`,
        );
      }
      if (permission.method !== dbPermission.method) {
        messages.push(
          `mismatched property: method. local = ${permission.method}; db = ${dbPermission.method}`,
        );
      }
      if (permission.service?.toLowerCase() !== dbPermission.service?.toLowerCase()) {
        messages.push(
          `mismatched property: service. local = ${permission.service}; db = ${dbPermission.service}`,
        );
      }
      if (permission.apiId !== dbPermission.apiId) {
        messages.push(
          `mismatched property: apiId. local = ${permission.apiId}; db = ${dbPermission.apiId}`,
        );
      }
      if (messages.length) {
        report[name] ??= {};
        report[name]!.messages = messages;
      } else {
        // report[name] = { message: "consistent" };
        continue;
      }
    } else if (permission) {
      report[name] = {
        message: "Missing db permission",
        permission,
      };
    } else if (dbPermission) {
      report[name] = {
        message: "Missing local permission",
        dbPermission,
      };
    }
  }
  return report;
};

const reconcileRoles = ({
  rolesByName,
  dbRolesByName,
  filesByPermission,
}: {
  dbRolesByName: Map<string, Role>;
  filesByPermission: Map<string, string>;
  rolesByName: Map<string, Role>;
}) => {
  const allRoles = [...new Set([...rolesByName.keys(), ...dbRolesByName.keys()])].sort();

  const report: Record<string, Record<string, any>> = {};

  for (const name of allRoles) {
    const role = rolesByName.get(name);
    const dbRole = dbRolesByName.get(name);
    if (role && dbRole) {
      const rolePerms = new Set(role.permissions);
      const dbRolePerms = new Set(dbRole.permissions);
      // no fancy modern sets for us; calculate difference by hand
      const missingFromDb = [...role.permissions.filter((r) => !dbRolePerms.has(r))]
        .map((r) => `${filesByPermission.get(r)} -> ${r}`)
        .sort();
      const missingFromLocal = [...dbRole.permissions.filter((r) => !rolePerms.has(r))]
        .map((r) => `${filesByPermission.get(r)} -> ${r}`)
        .sort();
      if (missingFromDb.length && missingFromLocal.length) {
        report[name] = {
          message: "permissions differences in both roles",
          missingFromDb,
          missingFromLocal,
        };
      } else if (missingFromDb.length) {
        report[name] = { message: "missing db permissions", missingFromDb };
      } else if (missingFromLocal.length) {
        report[name] = { message: "missing local permissions", missingFromLocal };
      } else {
        // report[name] = { message: "consistent" };
      }
    } else if (role) {
      report[name] = {
        message: "Missing db role",
        role,
      };
      console.log(`Missing db role ${name}: ${JSON.stringify(role)}`);
    } else if (dbRole) {
      report[name] = {
        message: "Missing local role",
        dbRole,
      };
    }
  }
  return report;
};

const run = async (ctx: IContext) => {
  try {
    const { permissionsByName, rolesByName, filesByPermission } = await loadInputs();
    const { dbPermissionsByName, dbRolesByName } = await getDbRolesAndPermissions(ctx);

    const roleReport = reconcileRoles({ rolesByName, dbRolesByName, filesByPermission });
    const permissionReport = reconcilePermissions({
      permissionsByName,
      dbPermissionsByName,
    });

    console.log(
      JSON.stringify(
        {
          roleReport,
          permissionReport,
        },
        null,
        2,
      ),
    );
  } catch (error: any) {
    console.error(`Script failed: ${error.toString()}`, { error });
    process.exit(1);
  }
};

const main = async () => {
  // This script always runs against production permissions data
  const env = (process.env.TSID_ENVIRONMENT = Env.prod);

  // Wait a second for AWS and other errors to print, so the user doesn't miss interactive prompts in the noise.
  await Utils.wait(1000);
  console.log();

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
