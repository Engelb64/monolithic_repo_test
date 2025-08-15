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

    const usersWithSameEmail = await UserUtilities.getAllUsersByLoginID(this.ctx, input.email);
    const organizationMetadata = Object.fromEntries([
      ...usersWithSameEmail
        .filter((user) => user.orgID !== input.orgID)
        .map((user) => [user.orgID, user.ID]),
      [input.orgID, input.orgUserID],
    ]) as OrganizationMetadata;

    await this.authProvider.setUserOrganizations(authProviderUser.ID, organizationMetadata);
  }

  public async disableUser(input: UpdateUserStatusInput): Promise<void> {
    const authProviderUser = await this.authProvider.getUserByEmail(input.email);
    if (!authProviderUser) {
      this.ctx.logger.warn(`User ${input.email} does not exist in the auth provider`);

      return;
    }

    // User is assigned to only one org, so we can disable the user globally
    if (authProviderUser.orgIDs.length <= 1) {
      await this.authProvider.disableUser(authProviderUser.ID);

      return;
    }

    const sameEmailUsers = await UserUtilities.getUsersByLoginID(this.ctx, input.email);
    const newOrganizationMetadata = Object.fromEntries(
      sameEmailUsers
        .filter((user) => user.ID !== input.orgUserID)
        .map((user) => [user.orgID, user.ID]),
    );

    await this.authProvider.setUserOrganizations(authProviderUser.ID, newOrganizationMetadata);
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

    const centerUsersWithNewEmail = await UserUtilities.getAllUsersByLoginID(this.ctx, input.email);
    const newEmailOrganizationMetadata = Object.fromEntries([
      ...centerUsersWithNewEmail
        .filter((user) => user.orgID !== input.orgID)
        .map((user) => [user.orgID, user.ID]),
      [input.orgID, input.orgUserID],
    ]) as OrganizationMetadata;

    await this.authProvider.setUserOrganizations(authProviderUser.ID, newEmailOrganizationMetadata);
  }

  private async processAuthProviderUserWithOriginalEmail(
    input: UpdateUserEmailInput,
    authProviderUser: AuthProviderUser,
  ): Promise<void> {
    const centerUsersWithOriginalEmail = await UserUtilities.getAllUsersByLoginID(
      this.ctx,
      input.originalUser.emailAddress,
    );

    // Original email is used only by the user that is being updated, so we can delete it from the auth provider
    if (centerUsersWithOriginalEmail.length <= 1) {
      await this.authProvider.deleteUser(authProviderUser.ID);

      return;
    }

    const originalEmailOrganizationMetadata = Object.fromEntries(
      centerUsersWithOriginalEmail
        .filter((user) => user.ID !== input.orgUserID)
        .map((user) => [user.orgID, user.ID]),
    );

    await this.authProvider.setUserOrganizations(
      authProviderUser.ID,
      originalEmailOrganizationMetadata,
    );
  }
}
