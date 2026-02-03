import { z } from "zod";

import {
  ConstrainablePermissionGroups,
  ConstraintTypes,
  PERMISSIONS_VALUES,
} from "@core/access-checker";

import { MAX_CONSTRAINT_ITEMS } from "./constants";

export const ConstraintsInputSchema = z.record(
  z.nativeEnum(ConstrainablePermissionGroups),
  z
    .object({
      type: z.nativeEnum(ConstraintTypes),
      list: z.array(z.string().uuid()).min(1).max(MAX_CONSTRAINT_ITEMS),
    })
    .optional(),
);

export const PermissionsSchema = z
  .array(z.enum(PERMISSIONS_VALUES))
  .transform((permissions) => [...new Set(permissions ?? [])]);

export const UpsertRoleRequestSchema = z.object({
  name: z.string().min(1).describe("Name of the role"),
  permissions: PermissionsSchema.describe("Permissions for the role"),
  constraints: ConstraintsInputSchema.optional().describe(
    `Constraints for the role. Keys must be one of [${Object.values(ConstrainablePermissionGroups)
      .map((group) => `"${group}"`)
      .join(", ")}].`,
  ),
});

export const GetRolesRequestSchema = z.object({
  query: z.string().optional().describe("Filter roles by name"),
  limit: z.number().optional().describe("Limit the number of roles returned"),
  offset: z.string().optional().describe("Pagination offset token"),
});

export const SearchRolesRequestSchema = z.object({
  roleIDs: z
    .array(z.string())
    .min(1)
    .max(100)
    .transform((IDs) => [...new Set(IDs)])
    .describe("IDs of the roles to search for"),
});

export const UserPreviewSchema = z.object({
  userID: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  avatarBackgroundColor: z.string().nullish(),
});

export const ConstraintItemSchema = z.object({
  ID: z.string(),
  name: z.string(),
  archived: z.boolean().optional(),
});

export const ConstraintGroupSchema = z.object({
  type: z.nativeEnum(ConstraintTypes),
  list: z.array(ConstraintItemSchema),
});

export const ConstraintsSchema = z.record(
  z.nativeEnum(ConstrainablePermissionGroups),
  ConstraintGroupSchema.optional(),
);

export const RoleSchema = z.object({
  ID: z.string().describe("ID of the role"),
  orgID: z.string().describe("ID of the organization"),
  name: z.string().describe("Name of the role"),
  permissions: PermissionsSchema.describe("Permissions for the role"),
  isCustom: z.boolean().describe("Boolean value to indicate if the role is custom"),
  createdAt: z.string().describe("Date the role was created"),
  modifiedAt: z.string().describe("Date the role was last modified"),
  userCount: z.number().describe("Number of users with this role"),
  userPreviews: z.array(UserPreviewSchema).describe("User previews for the role"),
  constraints: ConstraintsSchema.optional().describe("Constraints for the role"),
});

export const PaginatedRolesResponseSchema = z.object({
  items: z.array(RoleSchema),
  pagination: z.object({
    first: z.string().nullable(),
    next: z.string().nullable(),
    offset: z.string().nullable(),
    pages: z.number(),
    previous: z.string().nullable(),
    previousOffset: z.string().nullable(),
    limit: z.number(),
    totalItems: z.number(),
  }),
});

export const SyncUserRolesRequestSchema = z.object({
  id: z.string(),
  orgId: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  avatarBackgroundColor: z.string().nullable(),
  roles: z.array(z.string()).optional(),
  archived: z.boolean().optional(),
});
