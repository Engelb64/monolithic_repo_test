import type { IContext } from "@core/common";

import { Auth0 } from "../../auth0";
import type {
  SyncUserOrganizationsResults,
  UpdateUserEmailInput,
  UpdateUserNameInput,
  UpdateUserStatusInput,
  UserManagementService,
} from "./types";

export default class Auth0UserManagement implements UserManagementService {
  public constructor(private readonly ctx: IContext) {}

  public getType(): string {
    return "Auth0";
  }

  public async updateUserEmail(input: UpdateUserEmailInput): Promise<void> {
    await Auth0.updateUserEmailInAuth0(input.orgUserID, input.email, this.ctx);
  }

  public async enableUser(input: UpdateUserStatusInput): Promise<void> {
    try {
      await Auth0.unblockUser(input.orgUserID, this.ctx);
    } catch (error) {
      // @ts-expect-error error is unknown
      if (error.statusCode === 404) {
        this.ctx.logger.verbose(
          "Error on updating email in Auth0, but this user probably exists only in Cognito",
        );

        return;
      }

      throw error;
    }
  }

  public async disableUser(input: UpdateUserStatusInput): Promise<void> {
    try {
      await Auth0.blockUser(input.orgUserID, this.ctx);
    } catch (error) {
      // @ts-expect-error error is unknown
      if (error.statusCode === 404) {
        this.ctx.logger.verbose(
          "Error on updating email in Auth0, but this user probably exists only in Cognito",
        );

        return;
      }

      throw error;
    }
  }

  public syncUserOrganizations(_email: string): Promise<SyncUserOrganizationsResults> {
    // Unused by this auth provider
    return Promise.resolve("auth0 syncUserOrganizations is unused");
  }

  public updateUserName(_input: UpdateUserNameInput): Promise<void> {
    this.ctx.logger.verbose(`User name update is NOOP for ${this.getType()}`);

    return Promise.resolve();
  }
}
