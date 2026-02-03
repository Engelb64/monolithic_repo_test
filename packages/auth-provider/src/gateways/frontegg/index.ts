import type { ILogger } from "@core/logger";

import {
  type AddUserToTenantRequest,
  type ApiTokenAuthV2Response,
  type AuthApiTokenDto,
  type CoreUserDto,
  type CreateSSODomainRequestDto,
  type CreateTenantRequest,
  type CreateUserApiTokenDto,
  type CreateUserApiTokenHeaders,
  type CreateUserApiTokenResponseDto,
  type CreateUserRequest,
  type FronteggPagedDto,
  type GetUsersRequestHeaders,
  type MigrateUsersRequest,
  type MigrationContext,
  type MigrationStatus,
  type RemoveUserRequestHeaders,
  type RoleDto,
  type SamlVendorConfigurationDto,
  type SSOConfigurationDto,
  type TenantDto,
  type UpdateTenantRequest,
  type UpdateUserRequest,
  type UserDto,
} from "../../api-schema/frontegg";
import type { ApiToken } from "../../domain/apiToken";
import { AuthProviderApiError } from "../../domain/error";
import type { Organization } from "../../domain/organization";
import type { OrganizationMetadata } from "../../domain/organizationMetadata";
import { KNOWN_ROLES, type Role } from "../../domain/role";
import type {
  AuthProviderUser,
  BulkUsersCreationStatus,
  CreateUserInput,
  CreateUsersInBulkInput,
  CreateUsersInBulkProcessID,
  UpdateUserNameInput,
} from "../../domain/user";
import type { GetUserApiTokenRequest } from "../../dtos/getUserApiTokenRequest.dto";
import { FronteggApi } from "../../helpers/frontegg/api";
import type { FixMetadata } from "../../helpers/frontegg/types";
import { mapTenantDto } from "../../mappers/frontegg/organization.mapper";
import { mapRoleDto } from "../../mappers/frontegg/role.mapper";
import { mapCoreUserDto, mapUserDto } from "../../mappers/frontegg/user.mapper";
import type { AuthProviderClient } from "../../ports/client";
import type { FronteggClientDependencies } from "./types";

// Copying Utils.wait from @core/common here,
// because this package does not have any dependencies
const wait = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(() => resolve(), milliseconds));

export class FronteggClient implements AuthProviderClient {
  private logger?: ILogger;

  private readonly api: FronteggApi;

  public constructor({ clientID, secret, logger }: FronteggClientDependencies) {
    this.api = new FronteggApi(clientID, secret);
    this.logger = logger;
  }

  // Can't use the IContext from the common package because it would lead to a circular dependency
  // This method is used on each request to set the logger in the client
  public setCtx(ctx: { logger: ILogger }): void {
    this.logger = ctx.logger;
  }

  public async getUserByID(
    userID: string,
    waitTime = 2000,
    retryCount = 3,
  ): Promise<AuthProviderUser | undefined> {
    const httpClient = await this.api.getHttpClient();
    const response = await httpClient.get<UserDto>(
      `identity/resources/vendor-only/users/v1/${userID}`,
    );

    // Retry throttled request up to 3 times and a maximum time of 14 seconds
    if (response.status === 429 && retryCount) {
      this.logger?.warn(`Being throttled by FrontEgg. Retrying after ${waitTime} milliseconds`);
      await wait(waitTime);
      return await this.getUserByID(userID, waitTime * 2, retryCount - 1);
    }

    if (response.status === 404) {
      return undefined;
    }

    if (response.status !== 200) {
      this.logAndThrowResponseError(`Failed to get user with ID ${userID}`, response);
    }

    return mapUserDto(response.data);
  }

  public async createOrganization(orgID: string, name: string): Promise<void> {
    const httpClient = await this.api.getHttpClient();
    const createTenantBody: CreateTenantRequest = {
      tenantId: orgID,
      name,
    };

    const response = await httpClient.post("tenants/resources/tenants/v1", createTenantBody);
    if (response.status !== 200) {
      this.logAndThrowResponseError(`Failed to create tenant with ID ${orgID}`, response);
    }

    return response.data;
  }

  public async updateOrganization(orgID: string, name: string): Promise<void> {
    const httpClient = await this.api.getHttpClient();
    const updateTenantBody: UpdateTenantRequest = {
      name,
    };

    const response = await httpClient.put(
      `tenants/resources/tenants/v1/${orgID}`,
      updateTenantBody,
    );

    if (response.status !== 200) {
      this.logAndThrowResponseError(`Failed to update tenant with name ${name}`, response);
    }
  }

  public async deleteOrganization(orgID: string): Promise<void> {
    const httpClient = await this.api.getHttpClient();

    const response = await httpClient.delete(`tenants/resources/tenants/v1/${orgID}`);
    if (response.status !== 200) {
      this.logAndThrowResponseError(`Failed to delete tenant with ID ${orgID}`, response);
    }
  }

  public async getOrganizationSAMLConfigs(orgID: string): Promise<SSOConfigurationDto[]> {
    const httpClient = await this.api.getHttpClient();
    const response = await httpClient.get<SSOConfigurationDto[]>(
      "/team/resources/sso/v1/configurations",
      { "frontegg-tenant-id": orgID },
    );
    if (response.status !== 200) {
      this.logAndThrowResponseError(
        `Failed to get SAML config for tenant with ID ${orgID}`,
        response,
      );
    }
    return response.data;
  }

  public async updateOrganizationSAMLConfig(
    orgID: string,
    config: SSOConfigurationDto,
  ): Promise<number> {
    const httpClient = await this.api.getHttpClient();
    if (!config.id) throw new Error("SAML config ID is required");
    const response = await httpClient.patch<SSOConfigurationDto>(
      `/team/resources/sso/v1/configurations/${config.id}`,
      config,
      { "frontegg-tenant-id": orgID },
    );

    if (response.status !== 200) {
      this.logAndThrowResponseError(
        `Failed to set SAML config ID ${config.id} for tenant with ID ${orgID}`,
        response,
      );
    }

    // Clear existing domains
    const existingDomains = response.data?.domains ?? [];
    for (const domainInfo of existingDomains) {
      await this.deleteOrganizationSAMLConfigDomain(orgID, config.id, domainInfo.id);
    }

    // Set new domains
    const newDomains = config.domains ?? [];
    for (const domainInfo of newDomains) {
      await this.setOrganizationSAMLConfigDomain(orgID, config.id, domainInfo.domain);
    }

    return response.status;
  }

  public async createOrganizationSAMLConfig(
    orgID: string,
    config: SSOConfigurationDto,
  ): Promise<number> {
    const httpClient = await this.api.getHttpClient();
    const response = await httpClient.post<SSOConfigurationDto>(
      "/team/resources/sso/v1/configurations",
      config,
      { "frontegg-tenant-id": orgID },
    );
    if (response.status !== 201) {
      this.logAndThrowResponseError(
        `Failed to create SAML config for tenant with ID ${orgID}`,
        response,
      );
    }
    if (config.domains) {
      for (const domainConf of config.domains) {
        await this.setOrganizationSAMLConfigDomain(orgID, response.data.id, domainConf.domain);
      }
    }

    return response.status;
  }

  public async getDefaultAcsAndEntityId(): Promise<SamlVendorConfigurationDto> {
    const httpClient = await this.api.getHttpClient();
    const response = await httpClient.get(
      "/team/resources/sso/v1/saml/configurations/vendor-config",
    );
    if (response.status !== 200) {
      this.logAndThrowResponseError("Failed to get default SAML ACS and Entity ID", response);
    }
    return response.data;
  }

  public async getOrganizationSPCertificate(orgID: string): Promise<string> {
    const httpClient = await this.api.getHttpClient();
    const response = await httpClient.get<string>(
      "/team/resources/sso/v1/saml/configurations/sp-certificate",
      { "frontegg-tenant-id": orgID },
    );
    if (response.status !== 200) {
      this.logAndThrowResponseError("Failed to get SAML SP certificate", response);
    }
    return response.data;
  }

  public async setOrganizationSAMLConfigDomain(
    orgID: string,
    configID: SSOConfigurationDto["id"],
    domain: CreateSSODomainRequestDto["domain"],
  ): Promise<number> {
    const httpClient = await this.api.getHttpClient();
    const response = await httpClient.post<CreateSSODomainRequestDto>(
      `/team/resources/sso/v1/configurations/${configID}/domains`,
      { domain },
      { "frontegg-tenant-id": orgID },
    );

    if (response.status !== 201) {
      this.logAndThrowResponseError(
        `Failed to set SAML domain for tenant with ID ${orgID}`,
        response,
      );
    }

    const resValidate = await httpClient.put<CreateSSODomainRequestDto>(
      `/team/resources/sso/v1/configurations/domains/${response.data?.domain}/force-validate`,
      { validated: true },
    );

    if (resValidate.status !== 200) {
      this.logAndThrowResponseError(
        `Failed to validate SAML domain for tenant with ID ${orgID}`,
        resValidate,
      );
    }

    return response.status;
  }

  public async deleteOrganizationSAMLConfigDomain(
    orgID: string,
    configID: SSOConfigurationDto["id"],
    domainID: CreateSSODomainRequestDto["domain"],
  ): Promise<void> {
    const httpClient = await this.api.getHttpClient();
    const response = await httpClient.delete<SSOConfigurationDto[]>(
      `/team/resources/sso/v1/configurations/${configID}/domains/${domainID}`,
      { "frontegg-tenant-id": orgID },
    );
    if (response.status !== 200) {
      this.logAndThrowResponseError(
        `Failed to remove SAML domain for tenant with ID ${orgID}`,
        response,
      );
    }
  }

  public async getUserByEmail(email: string): Promise<AuthProviderUser | undefined> {
    const httpClient = await this.api.getHttpClient();
    const response = await httpClient.get<CoreUserDto>(
      `identity/resources/users/v1/email?email=${encodeURIComponent(email)}`,
    );

    if (response.status === 404) {
      return undefined;
    }

    if (response.status !== 200) {
      this.logAndThrowResponseError(`Failed to get user with email ${email}`, response);
    }

    return mapCoreUserDto(response.data);
  }

  public async enableUser(userID: string): Promise<void> {
    const httpClient = await this.api.getHttpClient();
    const response = await httpClient.post(`identity/resources/users/v1/${userID}/unlock`, null);
    if (response.status !== 200) {
      this.logAndThrowResponseError(`Failed to enable user with ID ${userID}`, response);
    }
  }

  public async disableUser(userID: string): Promise<void> {
    const httpClient = await this.api.getHttpClient();
    const response = await httpClient.post(`identity/resources/users/v1/${userID}/lock`, null);
    if (response.status !== 200) {
      this.logAndThrowResponseError(`Failed to disable user with ID ${userID}`, response);
    }
  }

  public async getUserApiToken({
    userID,
    expiresInMinutes,
    orgID,
    metadata,
    description,
  }: GetUserApiTokenRequest): Promise<ApiToken> {
    const httpClient = await this.api.getHttpClient();
    const clientCredentialsBody: FixMetadata<CreateUserApiTokenDto> = {
      expiresInMinutes,
      metadata,
      description,
    };

    const clientCredentialsHeaders: CreateUserApiTokenHeaders = {
      "frontegg-tenant-id": orgID,
      "frontegg-user-id": userID,
    };

    const clientCredentialsResponse = await httpClient.post<CreateUserApiTokenResponseDto>(
      "identity/resources/users/api-tokens/v1",
      clientCredentialsBody,
      clientCredentialsHeaders,
    );

    if (clientCredentialsResponse.status !== 201) {
      this.logAndThrowResponseError(
        `Failed to create API token for user with ID ${userID}`,
        clientCredentialsResponse,
      );
    }

    const authenticationBody: AuthApiTokenDto = {
      clientId: clientCredentialsResponse.data.clientId,
      secret: clientCredentialsResponse.data.secret,
    };

    const authenticationResponse = await httpClient.post<ApiTokenAuthV2Response>(
      "identity/resources/auth/v2/api-token",
      authenticationBody,
    );

    if (authenticationResponse.status !== 200) {
      this.logAndThrowResponseError(
        `Failed to authenticate API token for user with ID ${userID}`,
        authenticationResponse,
      );
    }

    return {
      refreshToken: authenticationResponse.data.refresh_token,
      accessToken: authenticationResponse.data.access_token,
    };
  }

  public async setUserOrganizations(
    userID: string,
    organizationMetadata: OrganizationMetadata,
  ): Promise<Record<string, string>> {
    const user = await this.getUserByID(userID);
    if (!user) {
      throw new Error(`User with ID ${userID} not found`);
    }

    const results: Record<string, string> = {};
    const orgIDsSet = new Set(user.orgIDs);

    for (const orgID of Object.keys(organizationMetadata)) {
      if (orgIDsSet.delete(orgID)) {
        results[orgID] = "exists";
        // User is already assigned to this org, so we don't need to do anything
        continue;
      }

      const added = await this.addUserToOrganization(userID, orgID);
      if (added) {
        results[orgID] = "added";
      } else {
        results[orgID] = "failed to add";
        // if organization is not migrated to FrontEgg yet
        // we should not add it to user's metadata
        delete organizationMetadata[orgID];
      }
    }

    await this.updateUserMetadata(userID, organizationMetadata);

    for (const orgID of orgIDsSet) {
      results[orgID] = "removed";
      await this.removeUserFromOrganization(userID, orgID);
    }

    return results;
  }

  public async createUser(input: CreateUserInput): Promise<AuthProviderUser> {
    const httpClient = await this.api.getHttpClient();

    const roles = await this.getRoles();
    const readOnlyRole = roles.find((role) => role.key === KNOWN_ROLES.ReadOnly);
    if (!readOnlyRole) {
      throw new Error("Failed to find the read-only role");
    }

    const body: CreateUserRequest = {
      email: input.email,
      name: `${input.firstName} ${input.lastName}`,
      metadata: JSON.stringify({ [input.orgID]: input.orgUserID }),
      tenantId: input.orgID,
      roleIds: [readOnlyRole.ID],
      inviteUser: false,
      invitationStatus: "Activated",
    };

    const response = await httpClient.post<UserDto>(
      "identity/resources/vendor-only/users/v1",
      body,
    );

    if (response.status !== 201) {
      this.logAndThrowResponseError("Failed to create a user", response);
    }

    return mapUserDto(response.data);
  }

  public async deleteUser(userID: string): Promise<void> {
    const httpClient = await this.api.getHttpClient();

    const response = await httpClient.delete(`identity/resources/users/v1/${userID}`);
    if (response.status !== 200) {
      this.logAndThrowResponseError(`Failed to delete user with ID ${userID}`, response);
    }
  }

  public async createUsersInBulk(
    input: CreateUsersInBulkInput,
  ): Promise<CreateUsersInBulkProcessID> {
    const httpClient = await this.api.getHttpClient();

    const uniqueUsers = input.users.reduce<Record<string, CreateUserInput>>((acc, user) => {
      acc[user.email] = user;
      return acc;
    }, {});

    const body: MigrateUsersRequest = {
      users: Object.values(uniqueUsers).map((user) => ({
        email: user.email,
        name: `${user.firstName} ${user.lastName}`,
        tenantId: user.orgID,
        metadata: JSON.stringify({ [user.orgID]: user.orgUserID }),
        verifyUser: false,
        provider: "local",
        roleIds: [],
      })),
    };

    const response = await httpClient.post<MigrationContext>(
      "identity/resources/migrations/v1/local/bulk",
      body,
    );

    if (response.status !== 202) {
      this.logAndThrowResponseError("Failed to create users in bulk", response);
    }

    return response.data.migrationId;
  }

  public async getBulkUsersCreationStatus(
    processID: CreateUsersInBulkProcessID,
  ): Promise<BulkUsersCreationStatus> {
    const httpClient = await this.api.getHttpClient();

    const response = await httpClient.get<MigrationStatus>(
      `identity/resources/migrations/v1/local/bulk/status/${processID}`,
    );

    if (response.status !== 200) {
      this.logAndThrowResponseError("Failed to get bulk users creation status", response);
    }

    return {
      state: response.data.state,
      errors: response.data.errors.map((error) => ({
        email: error.userEmail,
        error: error.error,
      })),
    };
  }

  public async updateUserName(input: UpdateUserNameInput): Promise<void> {
    const httpClient = await this.api.getHttpClient();

    const body: UpdateUserRequest = {
      name: `${input.firstName} ${input.lastName}`,
    };

    const response = await httpClient.put(`identity/resources/users/v1/${input.userID}`, body);
    if (response.status !== 200) {
      this.logAndThrowResponseError(
        `Failed to update name for user with ID ${input.userID}`,
        response,
      );
    }
  }

  // eslint-disable-next-line max-params
  private async getPaginatedItems<T, U>(
    uri: string,
    mapFunction: (_: U) => T,
    pageSize: number,
    headers?: Record<string, string>,
  ): Promise<T[]> {
    const httpClient = await this.api.getHttpClient();
    const result: T[] = [];
    const uriWithParam = uri.includes("?") ? uri : uri + "?";

    let nextLink = `&_limit=${pageSize}`;
    let page = 1;
    while (nextLink) {
      const endpoint = `${uriWithParam}${nextLink}`;
      this.logger?.verbose(`Request to ${endpoint}`);
      const response = await httpClient.get<FronteggPagedDto<U>>(endpoint, headers);
      if (response.status !== 200) {
        this.logAndThrowResponseError(`Failed to get items from ${uri}`, response);
      }
      this.logger?.info(
        `Processing page ${page++} of ${response.data._metadata.totalPages} - got response from ${endpoint} - ${response.data.items.length} items`,
      );
      nextLink = response.data._links.next?.replace(/^\/\?/g, "&");
      if (response.data.items.length) {
        result.push(...response.data.items.map(mapFunction));
      }
    }
    return result;
  }

  public async getAllOrgs(pageSize = 200): Promise<Organization[]> {
    return this.getPaginatedItems<Organization, TenantDto>(
      "/tenants/resources/tenants/v2",
      mapTenantDto,
      pageSize,
    );
  }

  public async getAllUsers(orgID?: string, pageSize = 200): Promise<AuthProviderUser[]> {
    const headers: GetUsersRequestHeaders = orgID
      ? {
          "frontegg-tenant-id": orgID,
        }
      : undefined;
    return this.getPaginatedItems<AuthProviderUser, CoreUserDto>(
      "/identity/resources/users/v3?includeSubTenants=true",
      mapCoreUserDto,
      pageSize,
      headers,
    );
  }

  private async getRoles(): Promise<Role[]> {
    const httpClient = await this.api.getHttpClient();

    const response = await httpClient.get<RoleDto[]>("identity/resources/roles/v1");
    if (response.status !== 200) {
      this.logAndThrowResponseError("Failed to get roles", response);
    }

    return response.data.map((role) => mapRoleDto(role));
  }

  private async addUserToOrganization(userID: string, orgID: string): Promise<boolean> {
    const httpClient = await this.api.getHttpClient();

    const body: AddUserToTenantRequest = {
      skipInviteEmail: true,
      validateTenantExist: true,
      tenantId: orgID,
    };

    const response = await httpClient.post(`identity/resources/users/v1/${userID}/tenant`, body);

    // Organization/tenant is not migrated to FrontEgg yet
    if (response.status === 400 && response.data?.errorCode === "ER-01099") {
      this.logger?.warn(`Organization with ID ${orgID} is not migrated to FrontEgg yet`);
      return false;
    }

    if (response.status !== 201) {
      this.logAndThrowResponseError(
        `Failed to add user with ID ${userID} to organization with ID ${orgID}`,
        response,
      );
    }

    return true;
  }

  private async removeUserFromOrganization(userID: string, orgID: string): Promise<void> {
    const httpClient = await this.api.getHttpClient();

    const headers: RemoveUserRequestHeaders = {
      "frontegg-tenant-id": orgID,
    };

    const response = await httpClient.delete(`identity/resources/users/v1/${userID}`, headers);
    if (response.status !== 200) {
      this.logAndThrowResponseError(
        `Failed to remove user with ID ${userID} from organization with ID ${orgID}`,
        response,
      );
    }
    this.logger?.info(`Removed user with ID ${userID} from organization with ID ${orgID}`);
  }

  private async updateUserMetadata(userID: string, metadata: OrganizationMetadata): Promise<void> {
    const httpClient = await this.api.getHttpClient();

    const body: UpdateUserRequest = {
      metadata: JSON.stringify(metadata),
    };

    const response = await httpClient.put(`identity/resources/users/v1/${userID}`, body);
    if (response.status !== 200) {
      this.logAndThrowResponseError(
        `Failed to update metadata for user with ID ${userID}`,
        response,
      );
    }
  }

  private logAndThrowResponseError(message: string, response: Response): void {
    this.logger?.error(message, {
      status: response.status,
      data: response.data,
    });

    throw new AuthProviderApiError(message, response.status, response.data);
  }
}

type Response<T = unknown> = {
  data: T;
  status: number;
};
