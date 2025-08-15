import * as fs from "fs";
import path from "path";
import * as inputPrompt from "@scripts/console";
import AWS from "aws-sdk";
import { z } from "zod";

import { Permissions } from "@core/center-sdk";
import { Env, type IContext } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";

/** lazy-load api service->apiId */
const _apis: Record<string, string> = {};

/** lazy-load api apiId->service */
const _apiIds: Record<string, string> = {};

export const PermissionMappingInputSchema = z.object({
  deny: z.boolean().optional(),
  method: z.enum(["*", "GET", "POST", "PUT", "PATCH", "DELETE"]),
  paths: z.array(z.string()),
  /** service exists for human readers and to correlate to apiId. It should not be used by permission-check routines. */
  service: z.string(),
});

export const PermissionInputSchema = z
  .object({
    orgID: z.enum([Permissions.SYSTEM_PK]),
    entityType: z.enum(["permission"]),
    name: z.string(),
    deny: z.boolean().optional(),
    method: z.enum(["*", "GET", "POST", "PUT", "PATCH", "DELETE"]).optional(),
    paths: z.array(z.string()).optional(/* either paths or mappings must exist */),
    mappings: z
      .array(PermissionMappingInputSchema)
      .optional(/* either paths or mappings must exist */),
    /** service exists for human readers and to correlate to apiId. It should not be used by permission-check routines. */
    service: z.string().optional(),
  })
  .strict();

export const RoleInputSchema = z
  .object({
    orgID: z.enum([Permissions.SYSTEM_PK]),
    name: z.string(),
    entityType: z.enum(["role"]),
    permissions: z.array(z.string()),
  })
  .strict();

export type JsonPermission = z.infer<typeof PermissionInputSchema>;
export type Permission = JsonPermission & {
  apiId?: string;
  mappings?: (z.infer<typeof PermissionInputSchema> & { apiId: string })[];
};
export type Role = z.infer<typeof RoleInputSchema>;

export const getFilePermission = async () =>
  await inputPrompt.confirm("Do you want logs file?", "y");

/**
 * Confirm that TSID_ENVIRONMENT is set to a valid/expected env.
 * Prompts to use `stage` if TSID_ENVIRONMENT is unset or dev.
 */
export const confirmEnv = async (): Promise<string | undefined> => {
  const env = (process.env.TSID_ENVIRONMENT || "") as Env | "";
  switch (env) {
    case "":
      {
        const confirmed = await inputPrompt.confirm(
          `Your env is unset. Would you like to run in ${Env.stage} instead?`,
          "y",
        );
        if (confirmed) {
          process.env.TSID_ENVIRONMENT = Env.stage;
          return Env.stage;
        }
      }
      break;
    case Env.dev:
      {
        const confirmed = await inputPrompt.confirm(
          `Currently set to unsupported env: ${env}. Would you like to run in ${Env.stage} instead?`,
          "y",
        );
        if (confirmed) {
          process.env.TSID_ENVIRONMENT = Env.stage;
          return Env.stage;
        }
      }
      break;
    case Env.stage:
      return env;
    case Env.prod:
      {
        const confirmed = await inputPrompt.confirm(`Are you sure you want to run in ${env}?`, "n");
        if (confirmed) {
          return env;
        }
      }
      break;
    default:
      throw new Error(`Invalid TSID_ENVIRONMENT. Please set it to ${Env.stage} or ${Env.prod}`);
  }
  return undefined;
};

/**
 * Load and validate input json
 */
export const loadInputs = async () => {
  const folderPath = path.resolve("input");
  const permissionsByFile = new Map<string, Permission[]>();
  const permissionsByName = new Map<string, Permission>();
  const rolesByFile = new Map<string, Role[]>();
  const rolesByName = new Map<string, Role>();
  const filesByPermission = new Map<string, string>();
  const filesByRole = new Map<string, string>();

  // Load the apiIds, which we'll need to inject into the permissions data
  const { apis } = await getApis();

  try {
    const filenames = fs.readdirSync(folderPath);

    for (const filename of filenames) {
      if (!filename.endsWith(".json")) {
        throw new Error(`Unrecognized input file: ${filename}`);
      }
      const filePath = path.join(folderPath, filename);
      const fileData = fs.readFileSync(filePath, "utf8");

      const permissions: Permission[] = [];
      const roles: Role[] = [];
      permissionsByFile.set(filename, permissions);
      rolesByFile.set(filename, roles);

      for (const input of JSON.parse(fileData)) {
        try {
          if (input.orgID != Permissions.SYSTEM_PK) {
            throw new Error(`orgID must be '${Permissions.SYSTEM_PK}'`);
          }
          switch (input.entityType) {
            case "role":
              {
                const role = RoleInputSchema.parse(input);
                if (!role.permissions.length) {
                  // Let's allow empty permissions for now. It might be useful to keep the roles around
                  // in files that used to assign permissions to them (e.g. oauth.json).
                  // throw new Error("Empty permissions array for role");
                }
                if (!role.name) {
                  throw new Error("Empty role name");
                }

                if (filesByRole[role.name]) {
                  throw new Error(
                    `Malformed input. Role ${role.name} exists in both ${filename} and ${filesByRole[role.name]}.json`,
                  );
                }
                filesByRole.set(role.name, filename);

                role.permissions = [...new Set(role.permissions)].sort();
                roles.push(role);

                // Roles might be spread across multiple files
                const existingRole = rolesByName.get(role.name);
                if (existingRole) {
                  existingRole.permissions = [
                    ...existingRole.permissions,
                    ...new Set(role.permissions),
                  ].sort();
                } else {
                  // Clone this role so any merged permissions from other files don't merge into the versions set into rolesByFile
                  rolesByName.set(role.name, structuredClone(role));
                }
              }
              break;
            case "permission":
              {
                const permission = PermissionInputSchema.parse(input);
                if (permission.paths?.length && permission.mappings?.length) {
                  throw new Error(
                    "Permission can only have one of `paths` or `mappings`, not both",
                  );
                }
                if (!permission.paths?.length && !permission.mappings?.length) {
                  throw new Error("Permission must have one of have one of `paths` or `mappings`");
                }
                if (!permission.name) {
                  throw new Error("Empty permission name");
                }
                if (permissionsByName.has(permission.name)) {
                  throw new Error("Duplicate permission name");
                }
                if (filesByPermission[permission.name]) {
                  throw new Error(
                    `Malformed input. Permission ${permission.name} exists in both ${filename} and ${filesByPermission[permission.name]}`,
                  );
                }

                filesByPermission.set(permission.name, filename);

                const permissionWithApi = { ...permission } as Permission;

                if (permissionWithApi.paths?.length) {
                  if (permissionWithApi.mappings?.length) {
                    throw new Error("permission has both paths and mappings");
                  }
                  if (!permissionWithApi.method) {
                    throw new Error("permission with paths must have an http method");
                  }
                  if (!permissionWithApi.service) {
                    throw new Error("permission with paths must have a service name");
                  }
                  permissionWithApi.apiId = apis[permissionWithApi.service];
                  if (!permissionWithApi.apiId) {
                    throw new Error("Unrecognized service name");
                  }

                  permissionWithApi.paths = [...new Set(permissionWithApi.paths)].sort();
                }
                if (permissionWithApi.mappings?.length) {
                  for (const mapping of permissionWithApi.mappings) {
                    mapping.paths = [...new Set(mapping.paths)].sort();
                    if (!apis[mapping.service]) {
                      throw new Error(
                        `Permission with mapping missing service: ${JSON.stringify(permission)}`,
                      );
                    }
                    mapping.apiId = apis[mapping.service]!;
                  }
                }
                permissionsByName.set(permission.name, permissionWithApi);
                permissions.push(permissionWithApi);
              }
              break;
            default:
              throw new Error("Unrecognized entityType.");
          }
        } catch (error) {
          console.error(
            "\n",
            `Error when processing ${filename}:`,
            "\n\n",
            String(error),
            "\n\n",
            input,
          );
          // eslint-disable-next-line unicorn/no-process-exit
          process.exit(1);
        }
      }
    }
  } catch (error) {
    console.error("Error reading files:", { error });
    throw error;
  }

  /*
  Permissions unused by SYSTEM may still be used by org entitlements.
  For now, let's not warn about these.

  const unusedPermissions = new Set<string>(permissionsByName.keys());
  for (const role of rolesByName.values()) {
    for (const permission of role.permissions) {
      unusedPermissions.delete(permission);
    }
  }
  if (unusedPermissions.size) {
    console.warn("Detected unused permissions: ", unusedPermissions);
    const allowUnusedPermissions = await inputPrompt.confirm(
      "Continue despite unused permissions?",
      "y",
    );
    if (!allowUnusedPermissions) {
      // eslint-disable-next-line unicorn/no-process-exit
      process.exit(1);
    }
  }
    */

  return {
    permissionsByFile,
    permissionsByName,
    rolesByFile,
    rolesByName,
    filesByPermission,
    filesByRole,
  };
};

export const getDbRolesAndPermissions = async (ctx: IContext) => {
  // Load the apiIds, which we'll need to inject into the permissions data
  const { apiIds } = await getApis();

  const dbClient = new DynamoDBClient();
  dbClient.setCtx(ctx);

  const rawDbRoles = await dbClient.read<Role>(Permissions.PERMISSIONS_TABLE, {
    key: {
      PK: Permissions.SYSTEM_PK,
      SK: {
        begins_with: Permissions.ROLE_SK_PREFIX,
      },
    },
  });
  const dbRolesByName = new Map<string, Role>();
  for (const role of rawDbRoles) {
    dbRolesByName.set(role.name, {
      orgID: role.orgID,
      name: role.name,
      entityType: role.entityType,
      permissions: role.permissions,
    });
  }

  const rawDbPermissions = await dbClient.read<Permission>(Permissions.PERMISSIONS_TABLE, {
    key: {
      PK: Permissions.SYSTEM_PK,
      SK: {
        begins_with: Permissions.PERMISSION_SK_PREFIX,
      },
    },
  });

  const grootPermissions = new Set([
    "devapi",
    "get_hris_config",
    "groot_branding",
    "groot_notification",
    "hrc.admin",
    "hrconnect",
  ]);

  const dbPermissionsByName = new Map<string, Permission>();
  for (const permission of rawDbPermissions) {
    // Skip groot permissions, which live in the same table.
    if (grootPermissions.has(permission.name)) {
      continue;
    }

    let hasMappings = false;
    if (permission.paths?.length) {
      if (permission.mappings?.length) {
        throw new Error(
          `Unexpected: permission has both paths and mappings: ${JSON.stringify(permission)}`,
        );
      }
      if (!permission.apiId) {
        throw new Error(`Permission missing apiId: ${JSON.stringify(permission)}`);
      }
      permission.paths = [...new Set(permission.paths)].sort();
    }
    if (permission.mappings?.length) {
      hasMappings = true;
      for (const mapping of permission.mappings) {
        mapping.paths = [...new Set(mapping.paths)].sort();
        if (!mapping.apiId) {
          throw new Error(`Permission with mapping missing apiId: ${JSON.stringify(permission)}`);
        }
        mapping.service = apiIds[mapping.apiId]!;
      }
    }

    dbPermissionsByName.set(permission.name, {
      orgID: permission.orgID,
      name: permission.name,
      entityType: permission.entityType,
      paths: permission.paths,
      mappings: permission.mappings,
      deny: permission.deny,
      method: permission.method,
      service: hasMappings ? undefined : permission.service,
      apiId: hasMappings ? undefined : permission.apiId,
    });
  }

  return { dbRolesByName, dbPermissionsByName };
};

/**
 * Returns records mapping between servicename and apiID for the current environment.
 */
export const getApis = async () => {
  if (!Object.keys(_apis).length || !Object.keys(_apiIds).length) {
    const apigateway = new AWS.APIGateway();
    let position: string | undefined = undefined;
    for (;;) {
      const results = await apigateway.getRestApis({ limit: 500, position }).promise();
      if (!results.items?.length) {
        break;
      }
      for (const api of results.items) {
        // Bad data?
        if (!api.id || !api.name) {
          continue;
        }

        const [nameMatch, apiService, apiEnv] = api.name.match(/^([\w-]+)-v3-0-(\w+)$/) ?? [];
        if (!nameMatch || !apiService || apiEnv !== process.env.TSID_ENVIRONMENT) {
          continue;
        }

        // Check for malformed data.
        if (apiService == "Reports") {
          // Capitalized Reports is an outdated duplicate of lower-case reports, and can be ignored.
          continue;
        }
        if (apiService == "cloudsnap-stub") {
          // This API only seems to exist in dev+stage, and is unused
          continue;
        }
        if (apiEnv != api?.tags?.env) {
          throw new Error(`Mismatched API ${api.name} has env tag ${api.tags?.env}`);
        }

        _apis[apiService] = api.id;
        _apiIds[api.id] = apiService;
      }

      ({ position } = results);
      if (!position) {
        break;
      }
    }
  }
  return { apis: _apis, apiIds: _apiIds };
};
