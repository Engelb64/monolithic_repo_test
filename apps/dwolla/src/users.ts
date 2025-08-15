import { Users as ExternalUsers } from "@core/center-sdk";
import type { IDwollaIntegretion, IUser } from "@core/common";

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
    const userDetails: IUserDetails = [
      "ID",
      "archived",
      "avatarBackgroundColor",
      "avatarURI",
      "dwollaIntegration",
      "firstName",
      "lastName",
      "emailAddress",
    ].reduce((result, key) => {
      result[key] =
        key === "dwollaIntegration"
          ? (user.integrationInfo?.dwolla as IDwollaIntegretion)
          : user[key];
      return result;
    }, {} as IUserDetails);

    return userDetails;
  }
}
