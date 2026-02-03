import type { z } from "zod";

import type {
  ConstraintGroupSchema,
  ConstraintItemSchema,
  ConstraintsInputSchema,
  ConstraintsSchema,
  GetRolesRequestSchema,
  PaginatedRolesResponseSchema,
  RoleSchema,
  SearchRolesRequestSchema,
  SyncUserRolesRequestSchema,
  UpsertRoleRequestSchema,
  UserPreviewSchema,
} from "./schemas";

export type ConstraintsInput = z.infer<typeof ConstraintsInputSchema>;

export type UpsertRoleRequest = z.infer<typeof UpsertRoleRequestSchema>;

export type SearchRolesRequest = z.infer<typeof SearchRolesRequestSchema>;

export type GetRolesRequest = z.infer<typeof GetRolesRequestSchema>;

export type UserPreview = z.infer<typeof UserPreviewSchema>;

export type ConstraintItem = z.infer<typeof ConstraintItemSchema>;

export type ConstraintGroup = z.infer<typeof ConstraintGroupSchema>;

export type Constraints = z.infer<typeof ConstraintsSchema>;

export type Role = z.infer<typeof RoleSchema>;

export type PaginatedRolesResponse = z.infer<typeof PaginatedRolesResponseSchema>;

export type SyncUserRolesRequest = z.infer<typeof SyncUserRolesRequestSchema>;
