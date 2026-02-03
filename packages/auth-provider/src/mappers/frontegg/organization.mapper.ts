import type { TenantDto } from "../../api-schema/frontegg";
import type { Organization } from "../../domain/organization";

export const mapTenantDto = (dto: TenantDto): Organization => {
  return {
    id: dto.tenantId,
    name: dto.name,
  };
};
