import { z } from "zod";

import type { CoreUserDto, UserDto } from "../../api-schema/frontegg";
import type { AuthProviderUser } from "../../domain/user";

const metadataSchema = z.record(z.string());

const extractOrgIDsFromCoreUserDto = (dto: CoreUserDto): string[] => {
  if (dto.tenantIds) {
    return dto.tenantIds;
  }

  try {
    const metadata = metadataSchema.parse(JSON.parse(dto.metadata));

    return Object.keys(metadata);
  } catch {
    return [];
  }
};

const getMetadataRecord = (dto: CoreUserDto): Record<string, string> => {
  try {
    return metadataSchema.parse(JSON.parse(dto.metadata));
  } catch {
    /* empty */
  }
  return {};
};

export const mapUserDto = (dto: UserDto): AuthProviderUser => {
  const isDisabled = dto.isLocked ?? false;

  return {
    ID: dto.id,
    email: dto.email,
    isEnabled: !isDisabled,
    activeOrgID: dto.tenantId,
    orgIDs: dto.tenantIds,
  };
};

export const mapCoreUserDto = (dto: CoreUserDto): AuthProviderUser => {
  const isDisabled = dto.isLocked ?? false;

  return {
    ID: dto.id,
    email: dto.email,
    isEnabled: !isDisabled,
    activeOrgID: dto.tenantId,
    orgIDs: extractOrgIDsFromCoreUserDto(dto),
    metadata: getMetadataRecord(dto),
  };
};
