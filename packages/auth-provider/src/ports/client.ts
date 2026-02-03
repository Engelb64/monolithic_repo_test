import type { SamlVendorConfigurationDto, SSOConfigurationDto } from "../api-schema/frontegg";
import type { ApiToken } from "../domain/apiToken";
import type { Organization } from "../domain/organization";
import type { OrganizationMetadata } from "../domain/organizationMetadata";
import type {
  AuthProviderUser,
  BulkUsersCreationStatus,
  CreateUserInput,
  CreateUsersInBulkInput,
  CreateUsersInBulkProcessID,
  UpdateUserNameInput,
} from "../domain/user";
import type { GetUserApiTokenRequest } from "../dtos/getUserApiTokenRequest.dto";

export type AuthProviderClient = {
  createOrganization: (orgID: string, name: string) => Promise<void>;
  createOrganizationSAMLConfig: (orgID: string, config: SSOConfigurationDto) => Promise<number>;
  createUser: (input: CreateUserInput) => Promise<AuthProviderUser>;
  createUsersInBulk: (input: CreateUsersInBulkInput) => Promise<CreateUsersInBulkProcessID>;
  deleteOrganization: (orgID: string) => Promise<void>;
  deleteOrganizationSAMLConfigDomain(
    orgID: string,
    configID: string,
    domainID: string,
  ): Promise<void>;
  deleteUser: (userID: string) => Promise<void>;
  disableUser: (userID: string) => Promise<void>;
  enableUser: (userID: string) => Promise<void>;
  getAllOrgs(pageSize?: number): Promise<Organization[]>;
  getAllUsers: (orgID?: string, pageSize?: number) => Promise<AuthProviderUser[]>;
  getBulkUsersCreationStatus: (
    processID: CreateUsersInBulkProcessID,
  ) => Promise<BulkUsersCreationStatus>;
  getDefaultAcsAndEntityId(): Promise<SamlVendorConfigurationDto>;
  getOrganizationSAMLConfigs: (orgID: string) => Promise<SSOConfigurationDto[]>;
  getOrganizationSPCertificate: (orgID: string) => Promise<string>;
  getUserApiToken: (request: GetUserApiTokenRequest) => Promise<ApiToken>;
  getUserByEmail: (email: string) => Promise<AuthProviderUser | undefined>;
  getUserByID: (userID: string) => Promise<AuthProviderUser | undefined>;
  setOrganizationSAMLConfigDomain(orgID: string, configID: string, domain: string): Promise<number>;
  setUserOrganizations: (
    userID: string,
    organizationMetadata: OrganizationMetadata,
  ) => Promise<Record<string, string>>;
  updateOrganization: (orgID: string, name: string) => Promise<void>;
  updateOrganizationSAMLConfig: (orgID: string, config: SSOConfigurationDto) => Promise<number>;
  updateUserName: (input: UpdateUserNameInput) => Promise<void>;
};
