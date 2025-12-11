import type { AuthProviderClient } from "@core/auth-provider";
import type { OrganizationMetadata } from "@core/auth-provider/src/domain/organizationMetadata";
import type { AuthProviderUser } from "@core/auth-provider/src/domain/user";
import { FeatureTogglesV2, type IContext } from "@core/common";

import { UserUtilities } from "../../utils";
import type {
  UpdateUserEmailInput,
  UpdateUserNameInput,
  UpdateUserStatusInput,
  UserManagementService,
} from "./types";

export default class FronteggUserManagement implements UserManagementService {
  private readonly ctx: IContext;
  private readonly authProvider: AuthProviderClient;

  public constructor(ctx: IContext) {
    this.ctx = ctx;

    const authProvider = ctx.params?.authProvider;
    if (!authProvider) {
      throw new Error("Auth provider client is missing");
    }

    this.authProvider = authProvider;
  }

  public getType(): string {
    return "Frontegg";
  }

  public async updateUserEmail(input: UpdateUserEmailInput): Promise<void> {
    const originalEmail = input.originalUser.emailAddress;
    const authProviderUserWithOriginalEmail = await this.authProvider.getUserByEmail(originalEmail);
    if (!authProviderUserWithOriginalEmail) {
      throw new Error(`User with email ${originalEmail} not found in the auth provider`);
    }

    const authProviderUserWithNewEmail = await this.authProvider.getUserByEmail(input.email);

    await this.processAuthProviderUserWithNewEmail(input, authProviderUserWithNewEmail);
    await this.processAuthProviderUserWithOriginalEmail(input, authProviderUserWithOriginalEmail);
  }

  public async enableUser(input: UpdateUserStatusInput): Promise<void> {
    const authProviderUser = await this.authProvider.getUserByEmail(input.email);
    if (!authProviderUser) {
      this.ctx.logger.warn(`User with email ${input.email} not found in the auth provider`);

      return;
    }

    await this.authProvider.enableUser(authProviderUser.ID);

    const organizationMetadata = await this.getOrganizationMetadata(input.email, input.orgID);
    organizationMetadata[input.orgID] = input.orgUserID;

    await this.authProvider.setUserOrganizations(authProviderUser.ID, organizationMetadata);
  }

  public async disableUser(input: UpdateUserStatusInput): Promise<void> {
    const authProviderUser = await this.authProvider.getUserByEmail(input.email);
    if (!authProviderUser) {
      this.ctx.logger.warn(`User ${input.email} does not exist in the auth provider`);

      return;
    }

    // Get all users with the same email (including archived)
    const allSameEmailUsers = await UserUtilities.getAllUsersByLoginID(this.ctx, input.email);

    // Filter active users in other orgs (excluding the one we're disabling)
    const activeUsersInOtherOrgs = allSameEmailUsers.filter(
      (user) =>
        user.ID !== input.orgUserID &&
        !user.archived &&
        !user.loginDecommissioned &&
        !user.loginRestricted,
    );

    // If no active users remain in other orgs, disable globally
    if (activeUsersInOtherOrgs.length === 0) {
      const organizationMetadata = allSameEmailUsers
        .filter((user) => user.ID === input.orgUserID)
        .reduce((acc, user) => {
          acc[user.orgID] = user.ID;
          return acc;
        }, {} as OrganizationMetadata);

      await this.authProvider.setUserOrganizations(authProviderUser.ID, organizationMetadata);
      await this.authProvider.disableUser(authProviderUser.ID);
      return;
    }

    // If there are active users in other orgs, only remove from current org
    const newOrganizationMetadata = Object.fromEntries(
      activeUsersInOtherOrgs.map((user) => [user.orgID, user.ID]),
    );

    await this.authProvider.setUserOrganizations(authProviderUser.ID, newOrganizationMetadata);
  }

  public async syncUserOrganizations(email: string): Promise<void> {
    const authProviderUser = await this.authProvider.getUserByEmail(email);
    if (!authProviderUser) {
      this.ctx.logger.warn(`User ${email} does not exist in the auth provider`);
      return;
    }

    const organizationMetadata = await this.getOrganizationMetadata(email, "");
    await this.authProvider.setUserOrganizations(authProviderUser.ID, organizationMetadata);
  }

  public async updateUserName(input: UpdateUserNameInput): Promise<void> {
    const authProviderUser = await this.authProvider.getUserByEmail(input.email);
    if (!authProviderUser) {
      this.ctx.logger.warn(`User with email ${input.email} not found in the auth provider`);

      return;
    }

    await this.authProvider.updateUserName({
      userID: authProviderUser.ID,
      firstName: input.firstName,
      lastName: input.lastName,
    });
  }

  private async processAuthProviderUserWithNewEmail(
    input: UpdateUserEmailInput,
    authProviderUser?: AuthProviderUser,
  ): Promise<void> {
    if (!authProviderUser) {
      await this.authProvider.createUser({
        email: input.email,
        orgID: input.orgID,
        orgUserID: input.orgUserID,
        firstName: input.firstName,
        lastName: input.lastName,
      });

      return;
    }

    const isMultiEntityEnabled = await FeatureTogglesV2.orgHasToggle(
      input.orgID,
      "multiEntity",
      this.ctx,
    );

    if (!isMultiEntityEnabled || authProviderUser.orgIDs.includes(input.orgID)) {
      throw new Error(`User with email ${input.email} already exists`);
    }

    if (!authProviderUser.isEnabled) {
      await this.authProvider.enableUser(authProviderUser.ID);
    }

    const newEmailOrganizationMetadata = await this.getOrganizationMetadata(
      input.email,
      input.orgID,
    );
    newEmailOrganizationMetadata[input.orgID] = input.orgUserID;

    await this.authProvider.setUserOrganizations(authProviderUser.ID, newEmailOrganizationMetadata);
  }

  private async processAuthProviderUserWithOriginalEmail(
    input: UpdateUserEmailInput,
    authProviderUser: AuthProviderUser,
  ): Promise<void> {
    const originalEmailOrganizationMetadata = await this.getOrganizationMetadata(
      input.originalUser.emailAddress,
      input.orgID,
    );

    // Original email is used only by the user that is being updated, so we can delete it from the auth provider
    if (Object.keys(originalEmailOrganizationMetadata).length === 0) {
      this.ctx.logger.info(`Deleting the user ${authProviderUser.ID}`, { input, authProviderUser });
      await this.authProvider.deleteUser(authProviderUser.ID);
      return;
    }

    this.ctx.logger.info(`Setting organizations to user ${authProviderUser.ID}`, {
      input,
      authProviderUser,
      originalEmailOrganizationMetadata,
    });
    await this.authProvider.setUserOrganizations(
      authProviderUser.ID,
      originalEmailOrganizationMetadata,
    );
  }

  private async getOrganizationMetadata(
    loginID: string,
    orgIDToFilter: string,
  ): Promise<OrganizationMetadata> {
    const usersWithSameEmail = await UserUtilities.getAllUsersByLoginID(this.ctx, loginID);
    const entries = usersWithSameEmail
      .filter((user) => user.orgID !== orgIDToFilter)
      .map((user) => [user.orgID, user.ID]);

    const getMigrationStatus = (UserUtilities as any).getMigrationStatus?.bind(UserUtilities);
    if (!getMigrationStatus) {
      return Object.fromEntries(entries);
    }

    const fronteggEntries = await Promise.all(
      entries.map(async ([orgID, userID]) => {
        const migrationStatus = await getMigrationStatus(this.ctx, orgID);
        return migrationStatus === "live" || migrationStatus === "complete"
          ? [orgID, userID]
          : null;
      }),
    );
    return Object.fromEntries(
      fronteggEntries.filter((entry): entry is [string, string] => entry !== null),
    );
  }
}
