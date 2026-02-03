import { randomBytes } from "crypto";

import { FeatureTogglesV2, type IContext, type IUserWithData } from "@core/common";

import { Cognito } from "../../cognito";
import { UserUtilities } from "../../utils";
import type {
  SyncUserOrganizationsResults,
  UpdateUserEmailInput,
  UpdateUserNameInput,
  UpdateUserStatusInput,
  UserManagementService,
} from "./types";

export default class CognitoUserManagement implements UserManagementService {
  public constructor(private readonly ctx: IContext) {}

  public getType(): string {
    return "Cognito";
  }

  public async updateUserEmail(input: UpdateUserEmailInput): Promise<void> {
    const isMultiEntityToggleEnabled = await FeatureTogglesV2.orgHasToggle(
      input.orgID,
      "multiEntity",
      this.ctx,
    );

    if (!isMultiEntityToggleEnabled) {
      await Cognito.updateUserEmail(input.originalUser.loginID, input.email, this.ctx);

      return;
    }

    const existingCognitoUser = await Cognito.getUser(input.email, this.ctx);
    if (existingCognitoUser) {
      if (!existingCognitoUser.Enabled) {
        await Cognito.unblockUser(input.email, this.ctx);
        await Cognito.updateUserOrgIDAndUserID(this.ctx, {
          username: input.email,
          newOrgID: input.orgID,
          newUserID: input.orgUserID,
        });
      }
    } else {
      const request = {
        requestBody: {
          firstName: input.firstName,
          lastName: input.lastName,
          loginID: input.email,
          // Generate a completely random password. New users should use "forgot password" workflow to set their password.
          // add some arbitrary characters to ensure it complies with password policy
          password: "aA1#" + randomBytes(24).toString("base64"),
        },
      };

      await Cognito.createUser(request, input.orgID, input.orgUserID, this.ctx);

      if (!input.isImport) {
        const recipient = structuredClone(input.originalUser);
        recipient.ID = input.orgUserID;
        recipient.emailAddress = input.email;
        recipient.loginID = input.email;
        await UserUtilities.sendWelcomeEmailToUser(this.ctx, recipient);
      }
    }

    //If current user is the last one which use this email address, block it in cognito
    const existingUsers = await UserUtilities.getAllUsersByLoginID(
      this.ctx,
      input.originalUser.emailAddress,
    );

    await (existingUsers && existingUsers.length <= 1
      ? Cognito.blockUser(input.originalUser.emailAddress, this.ctx)
      : Cognito.userGlobalSignOut(input.originalUser.emailAddress, this.ctx));

    await Cognito.userGlobalSignOut(input.email, this.ctx);
  }

  public async enableUser(input: UpdateUserStatusInput): Promise<void> {
    try {
      await Cognito.unblockUser(input.email, this.ctx);
    } catch (error) {
      // @ts-expect-error error is unknown
      if (error.code === "UserNotFoundException") {
        this.ctx.logger.verbose(
          "Error on updating email in Cognito, but this user probably exists only in Auth0",
        );

        return;
      }

      throw error;
    }
  }

  public async disableUser(input: UpdateUserStatusInput): Promise<void> {
    const users = await UserUtilities.getUsersByLoginID(this.ctx, input.email);
    const nonCurrentUser = users.find(
      (user) => user.ID !== input.orgUserID && !user.loginDecommissioned && !user.loginRestricted,
    );
    const hasMultiEntityFeatureFlag = this.ctx.user.hasToggle("multiEntity");

    // Don’t need to deactivate the Cognito user if there is at least one active user with the same email
    if (nonCurrentUser) {
      if (!hasMultiEntityFeatureFlag) {
        this.ctx.logger.warn(
          `User ${input.email} exists in multiple orgs, but the multiEntity toggle for current org is disabled. The cognito record will not be blocked.`,
        );

        return;
      }

      this.ctx.logger.verbose(
        `User ${input.email} exists in another org. The cognito record will not be blocked.`,
      );

      await Cognito.updateUserOrgIDAndUserID(this.ctx, {
        username: input.email,
        newOrgID: nonCurrentUser.orgID,
        newUserID: nonCurrentUser.ID,
      });

      return;
    }

    try {
      await Cognito.blockUser(input.email, this.ctx);
    } catch (error) {
      if ((error as { code: unknown }).code === "UserNotFoundException") {
        this.ctx.logger.verbose(
          "Error on updating email in Cognito, but this user probably exists only in Auth0",
        );

        return;
      }

      throw error;
    }
  }

  public async syncUserOrganizations(email: string): Promise<SyncUserOrganizationsResults> {
    const existingCognitoUser = await Cognito.getUser(email, this.ctx);
    if (!existingCognitoUser || !existingCognitoUser.Enabled) {
      return "user not in cognito or disabled";
    }
    const cognitoOrgID = existingCognitoUser.UserAttributes?.find(
      (attr) => attr.Name === "custom:orgid",
    )?.Value;
    const cognitoUserID = existingCognitoUser.UserAttributes?.find(
      (attr) => attr.Name === "custom:userid",
    )?.Value;

    const userLogins: IUserWithData[] = [];
    const users = await UserUtilities.getUsersByLoginID(this.ctx, email);
    for (const user of users) {
      if (user.loginDecommissioned || user.loginRestricted || user.archived) {
        // Skip user records that can't log in
        continue;
      }
      if (user.orgID === cognitoOrgID && user.ID === cognitoUserID) {
        // No need to update anything if the current cognito orgID matches an existing active one.
        return { [user.orgID]: "up-to-date" };
      }
      userLogins.push(user);
    }

    // This user has no active orgs to sync
    if (!userLogins.length) {
      return "no active orgs found in cognito";
    }

    const newOrgID = userLogins[0]?.orgID;
    const newUserID = userLogins[0]?.ID;

    if (newOrgID && newUserID) {
      await Cognito.updateUserOrgIDAndUserID(this.ctx, {
        username: email,
        newOrgID,
        newUserID,
      });
      return { [newOrgID]: newUserID };
    }

    return `no valid orgID or userID found to sync: ${JSON.stringify(userLogins[0])}`;
  }

  public async updateUserName(input: UpdateUserNameInput): Promise<void> {
    try {
      const existingCognitoUser = await Cognito.getUser(input.email, this.ctx);
      const orgID = existingCognitoUser?.UserAttributes?.find(
        (attr) => attr.Name === "custom:orgid",
      )?.Value;

      // Update the username only if the user was logged in to the current organization during the last login.
      if (orgID === this.ctx.user.orgID) {
        await Cognito.updateUsername(this.ctx, input);
      }
    } catch (error) {
      // @ts-expect-error error is unknown
      if (error?.code === "UserNotFoundException") {
        this.ctx.logger.verbose(
          "Error on updating username in Cognito, but this user probably exists only in Auth0",
        );
      }
    }
  }
}
