import { SyncUserRolesRequestSchema } from "@core/entitlements-sdk";

import { createZodDto } from "../../../common/nestjs-zod.utils";

export class SyncUserRolesRequestDto extends createZodDto(SyncUserRolesRequestSchema) {}
