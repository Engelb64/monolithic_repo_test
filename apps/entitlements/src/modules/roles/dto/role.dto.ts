import {
  GetRolesRequestSchema,
  PaginatedRolesResponseSchema,
  RoleSchema,
  SearchRolesRequestSchema,
  UpsertRoleRequestSchema,
} from "@core/entitlements-sdk";

import { createZodDto } from "../../../common/nestjs-zod.utils";

export class UpsertRoleRequestDto extends createZodDto(UpsertRoleRequestSchema) {}

export class GetRolesRequestDto extends createZodDto(GetRolesRequestSchema) {}

export class RoleDto extends createZodDto(RoleSchema) {}

export class PaginatedRolesResponseDto extends createZodDto(PaginatedRolesResponseSchema) {}

export class SearchRolesRequestDto extends createZodDto(SearchRolesRequestSchema) {}
