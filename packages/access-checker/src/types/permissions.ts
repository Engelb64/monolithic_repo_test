import type { PermissionKinds, Permissions } from "../permissions";
import type { FlattenLiterals } from "./utils";

type PermissionKindsMap = typeof PermissionKinds;

export type PermissionKindKey = PermissionKindsMap[keyof PermissionKindsMap];

/*
 * See the Permissions type for general explanation.
 *
 * This type represents a single permission group.
 * It uses template literal types to convert permission group configuration type into permission group object type.
 * */
type PermissionGroup<TGroupKey extends string, TPermissionKinds extends object> = {
  [TKindKey in keyof TPermissionKinds]: TKindKey extends PermissionKindKey
    ? TPermissionKinds[TKindKey] extends string // If the given PermissionKindKey contains a string value (e.g. "read", "edit", "admin"), then return the key in the format "{group}.{kind}"
      ? `${TGroupKey}.${TKindKey}`
      : TPermissionKinds[TKindKey] extends readonly string[] // If the given PermissionKindKey contains an array of string values (e.g. ["issue", "replace", "limits", "lock", "close"]), then return an object with each value in the format "{group}.{kind}.{action}"
        ? {
            [TActionKey in TPermissionKinds[TKindKey][number]]: `${TGroupKey}.${TKindKey}.${TActionKey}`;
          }
        : never
    : never;
};

/*
 * Converts a given configuration type into a permissions object type.
 * The configuration type should come from an object that was created using "const assertion".
 * We need to use "const assertion" to preserve the literal types of the keys and values.
 *
 * Given a configuration object of type:
 * {
 *   cards: {
 *     read: "read",
 *     edit: "edit",
 *     action: ["issue", "replace", "limits", "lock", "close"],
 *     admin: "admin",
 *   }
 * }
 *
 * This generic type will return an object of type:
 * {
 *   cards: {
 *     read: "cards.read",
 *     edit: "cards.edit",
 *     action: {
 *       issue: "cards.action.issue",
 *       replace: "cards.action.replace",
 *       limits: "cards.action.limits",
 *       lock: "cards.action.lock",
 *       close: "cards.action.close",
 *     }
 *   }
 * }
 * */
export type Permissions<TConfig extends object> = {
  [TGroupKey in keyof TConfig]: TGroupKey extends string
    ? TConfig[TGroupKey] extends object
      ? PermissionGroup<TGroupKey, TConfig[TGroupKey]>
      : never
    : never;
};

type PermissionsMap = typeof Permissions;

export type PermissionGroupKey = keyof PermissionsMap;
export type PermissionKey = FlattenLiterals<PermissionsMap>;
