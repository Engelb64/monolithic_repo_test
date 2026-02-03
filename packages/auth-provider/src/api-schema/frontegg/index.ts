import type {
  components as IdentityComponents,
  operations as IdentityOperations,
} from "./identity.schema";
import type { components as TeamComponents } from "./team-management.schema";
import type { components as TenantComponents } from "./tenants.schema";

export type UserDto = IdentityComponents["schemas"]["UserDto"];

export type CoreUserDto = IdentityComponents["schemas"]["CoreUserDto"];

export type CreateSSOConfigurationRequestDto =
  TeamComponents["schemas"]["CreateSSOConfigurationRequestDto"];

export type CreateSSODomainRequestDto = TeamComponents["schemas"]["CreateSSODomainRequestDto"];

export type ForceValidateDomainRequestDto =
  TeamComponents["schemas"]["ForceValidateDomainRequestDto"];

export type CreateTenantRequest = TenantComponents["schemas"]["CreateTenantRequest"];

export type UpdateTenantRequest = TenantComponents["schemas"]["UpdateTenantRequest"];

export type CreateUserApiTokenDto = IdentityComponents["schemas"]["CreateUserApiTokenDto"];

export type CreateUserApiTokenHeaders =
  IdentityOperations["UserApiTokensV1Controller_createTenantApiToken"]["parameters"]["header"];

export type CreateUserApiTokenResponseDto =
  IdentityComponents["schemas"]["CreateUserApiTokenResponseDto"];

export type AuthApiTokenDto = IdentityComponents["schemas"]["AuthApiTokenDto"];

export type ApiTokenAuthV2Response = IdentityComponents["schemas"]["ApiTokenAuthV2Response"];

export type AddUserToTenantRequest = IdentityComponents["schemas"]["AddUserToTenantRequest"];

export type RemoveUserRequestHeaders =
  IdentityOperations["UsersControllerV1_removeUserFromTenant"]["parameters"]["header"];

export type GetUsersRequestHeaders =
  IdentityOperations["UsersControllerV3_getUsers"]["parameters"]["header"];

export type UpdateUserRequest = IdentityComponents["schemas"]["UpdateVendorUserDto"];

export type CreateUserRequest = IdentityComponents["schemas"]["CreateUserDtoVendorOnly"] & {
  inviteUser: boolean;
  invitationStatus: string;
};

export type RoleDto = IdentityComponents["schemas"]["RoleResponse"];

export type MigrationContext = IdentityComponents["schemas"]["MigrationContext"];

export type MigrateUsersRequest = IdentityComponents["schemas"]["MigrateUsersRequest"];

export type MigrationError = {
  userEmail: string;
  error: string;
};

export type TenantDto = {
  id: string;
  tenantId: string;
  name: string;
  deletedAt: null | string;
};
export type FronteggPagedDto<T> = {
  _metadata: {
    totalItems: number;
    totalPages: number;
  };
  _links: {
    first: string;
    next: string;
    prev: string;
    last: string;
  };
  items: T[];
};

export type MigrationStatus = {
  id: string;
  totalUsersToMigrate: number;
  migratedSoFar: number;
  errors: MigrationError[];
  state: string;
};

export interface SSOConfigurationDto {
  id?: string;
  enabled: CreateSSOConfigurationRequestDto["enabled"];
  ssoEndpoint: CreateSSOConfigurationRequestDto["ssoEndpoint"];
  type: CreateSSOConfigurationRequestDto["type"];
  publicCertificate: CreateSSOConfigurationRequestDto["publicCertificate"];
  acsUrl?: CreateSSOConfigurationRequestDto["acsUrl"];
  spEntityId?: CreateSSOConfigurationRequestDto["spEntityId"];
  domains: { id: string; domain: CreateSSODomainRequestDto["domain"] }[];
  configMetadata?: { selectedGuide: string };
  signRequest?: boolean;
  generatedVerification?: string;
  skipEmailDomainVerification?: boolean;
  roleIds?: string[];
  groups?: string[];
  overrideActiveTenant?: boolean;
  subAccountAccessLimit?: number;
}

export type SamlVendorConfigurationDto = {
  spEntityId: string;
  isActive: boolean;
  acsUrl: string;
};
