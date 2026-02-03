import { Users as ExternalUsers } from "@core/center-sdk";
import type { IDwollaIntegration, IUser } from "@core/common";

import type { IUserDetails } from "./types";

export class Users extends ExternalUsers {
  static async getUserDetails(orgID: string, userID: string, ctx): Promise<IUserDetails> {
    const user = await Users.getByID_private(userID, ctx, orgID);
    if (!user) {
      throw new Error(`User with ID ${userID} not found`);
    }

    return Users.getUserDetailsFromUser(user);
  }

  static getUserDetailsFromUser(user: IUser): IUserDetails {
    return {
      ID: user.ID,
      orgID: user.orgID,
      archived: Boolean(user.archived),
      avatarBackgroundColor: user.avatarBackgroundColor,
      avatarURI: user.avatarURI,
      firstName: user.firstName,
      lastName: user.lastName,
      emailAddress: user.emailAddress,
      loginDecommissioned: user.loginDecommissioned,
      loginID: user.loginID,
      dwollaIntegration: user.integrationInfo?.dwolla as IDwollaIntegration,
    };
  }
}
