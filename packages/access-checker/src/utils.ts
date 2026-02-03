import { type Permissions } from "./types/permissions";
import type { FlattenLiterals } from "./types/utils";

/*
 * Converts a given permission config into a permissions object.
 *
 * See the Permissions type for general explanation.
 *
 * The incoming permission config should be an object that was created using "const assertion".
 * We need to use "const assertion" to preserve the literal types of the keys and values.
 * */
export const preparePermissions = <TConfig extends object>(
  permissionConfig: TConfig,
): Permissions<TConfig> => {
  return Object.entries(permissionConfig).reduce(
    (permissions, [groupKey, permissionKinds]: [string, object]) => {
      if (typeof permissionKinds !== "object") {
        return permissions;
      }

      permissions[groupKey] = Object.entries(permissionKinds).reduce(
        (kinds, [kindKey, kindValue]: [string, string | string[]]) => {
          if (typeof kindValue === "string") {
            kinds[kindKey] = `${groupKey}.${kindKey}`;
          }

          if (Array.isArray(kindValue)) {
            kinds[kindKey] = kindValue.reduce<Record<string, string>>(
              (actions, actionKey: string) => {
                actions[actionKey] = `${groupKey}.${kindKey}.${actionKey}`;

                return actions;
              },
              {},
            );
          }

          return kinds;
        },
        {},
      );

      return permissions;
    },
    {} as Permissions<TConfig>,
  );
};

export const preparePermissionGroups = <TConfig extends object>(
  permissions: Permissions<TConfig>,
) => {
  return Object.keys(permissions).reduce(
    (groups, groupKey) => {
      groups[groupKey] = groupKey;

      return groups;
    },
    {} as {
      [TGroupKey in keyof Permissions<TConfig>]: TGroupKey;
    },
  );
};

export const flattenPermissions = <TConfig extends object>(
  permissions: Permissions<TConfig>,
): FlattenLiterals<typeof permissions>[] => {
  const flatten = (obj: Record<string, unknown>) => {
    return Object.values(obj).reduce<FlattenLiterals<typeof permissions>[]>((acc, value) => {
      if (typeof value === "string") {
        acc.push(value as FlattenLiterals<typeof permissions>);
      } else if (typeof value === "object") {
        acc.push(...flatten(value as Record<string, unknown>));
      }

      return acc;
    }, []);
  };

  const result = flatten(permissions);
  if (result.length === 0) {
    throw new Error("No permissions found");
  }

  return result;
};
