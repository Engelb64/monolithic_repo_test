import type { AuthProviderClient } from "@core/auth-provider";
import type { OrganizationMetadata } from "@core/auth-provider/src/domain/organizationMetadata";
import type { AuthProviderUser } from "@core/auth-provider/src/domain/user";
import type { IContext } from "@core/common";

import { UserUtilities } from "../../utils";
import {
  type CreateUserContext,
  type CreateUserInput,
  type FronteggCreateUserContextDependencies,
  type InitializeCreateUserContextInput,
} from "./types";

export default class FronteggCreateUserContext implements CreateUserContext {
  private newAuthUser?: AuthProviderUser;

  private readonly ctx: IContext;
  private readonly authProvider: AuthProviderClient;
  private readonly createUserInput: CreateUserInput;
  private readonly isMultiEntityEnabled: boolean;
  private readonly preExistingAuthUser?: AuthProviderUser;

  private constructor({
    ctx,
    authProvider,
    createUserInput,
    isMultiEntityEnabled,
    preExistingAuthUser,
  }: FronteggCreateUserContextDependencies) {
    this.ctx = ctx;
    this.authProvider = authProvider;
    this.createUserInput = createUserInput;
    this.isMultiEntityEnabled = isMultiEntityEnabled;
    this.preExistingAuthUser = preExistingAuthUser;
  }

  public static async initialize(
    ctx: IContext,
    input: InitializeCreateUserContextInput,
  ): Promise<FronteggCreateUserContext> {
    const authProvider = ctx.params?.authProvider;
    if (!authProvider) {
      throw new Error("Auth provider client is missing");
    }

    const preExistingAuthUser = await authProvider.getUserByEmail(input.email);

    return new FronteggCreateUserContext({
      ctx,
      authProvider,
      createUserInput: input,
      isMultiEntityEnabled: input.isMultiEntityEnabled,
      preExistingAuthUser,
    });
  }

  public getType(): string {
    return "Frontegg";
  }

  public shouldSendWelcomeEmail(): boolean {
    return !this.preExistingAuthUser;
  }

  public async createUser(): Promise<void> {
    if (this.preExistingAuthUser) {
      if (!this.isMultiEntityEnabled) {
        throw new Error(
          `User with email ${this.createUserInput.email} already exists in the auth provider`,
        );
      }

      if (!this.preExistingAuthUser.isEnabled) {
        await this.authProvider.enableUser(this.preExistingAuthUser.ID);
      }

      const existingSameEmailUsers = await UserUtilities.getAllUsersByLoginID(
        this.ctx,
        this.createUserInput.email,
      );

      const organizationMetadata = Object.fromEntries([
        ...existingSameEmailUsers
          .filter((user) => user.orgID !== this.createUserInput.orgID)
          .map((user) => [user.orgID, user.ID]),
        [this.createUserInput.orgID, this.createUserInput.orgUserID],
      ]) as OrganizationMetadata;

      await this.authProvider.setUserOrganizations(
        this.preExistingAuthUser.ID,
        organizationMetadata,
      );

      return;
    }

    this.newAuthUser = await this.authProvider.createUser({
      email: this.createUserInput.email,
      firstName: this.createUserInput.firstName,
      lastName: this.createUserInput.lastName,
      orgID: this.createUserInput.orgID,
      orgUserID: this.createUserInput.orgUserID,
    });
  }

  public async rollback(): Promise<void> {
    if (this.preExistingAuthUser) {
      const existingSameEmailUsers = await UserUtilities.getAllUsersByLoginID(
        this.ctx,
        this.createUserInput.email,
      );

      const organizationMetadata = Object.fromEntries(
        existingSameEmailUsers
          .filter((user) => user.ID !== this.createUserInput.orgUserID)
          .map((user) => [user.orgID, user.ID]),
      );

      await this.authProvider.setUserOrganizations(
        this.preExistingAuthUser.ID,
        organizationMetadata,
      );

      if (!this.preExistingAuthUser.isEnabled) {
        await this.authProvider.disableUser(this.preExistingAuthUser.ID);
      }

      return;
    }

    if (!this.preExistingAuthUser && this.newAuthUser) {
      await this.authProvider.deleteUser(this.newAuthUser.ID);
    }
  }
}
