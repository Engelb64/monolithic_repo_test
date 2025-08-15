import * as _ from "lodash";

import { RoleCode, Utils, type IUser, type IUserCostCenter } from "@core/common";
import { Mocks } from "@core/test-utils";

type User = {
  cards: { ID: string }[];
  costCenterIDs: IUserCostCenter[];
  firstName: string;
  lastName: string;
  roles: RoleCode[];
};

export const Users: { allUsers: IUser[]; create: (obj: User) => IUser } = {
  allUsers: [],

  create({ lastName, firstName, roles, costCenterIDs, cards }): IUser {
    const user: IUser = {
      ID: Utils.newID(),
      emailAddress: "mock@test.domain.com",
      loginID: "mock@test.domain.com",
      orgID: "mock_org",
      lastName,
      firstName,
      costCenters: costCenterIDs,
      roles,
      cards,
      toggles: [],
      hasToggle: (t) => _.includes(user.toggles, t),
      hasRole: (r) => _.includes(roles, r),
      highestRole: () => RoleCode.FM,
    };

    Users.allUsers.push(user);

    return user;
  },
};

export class MockServiceRequest extends Mocks.ServiceRequest {
  async send(): Promise<
    string | { ID: string; isUserDefined: boolean; name: string; uiType: string }[]
  > {
    switch (this.resourcePath) {
      case "/v3.0/fields": {
        return await Promise.resolve([
          {
            ID: "f7e47531-cac2-4745-bc20-0de026b1eed4",
            name: "Custom",
            isUserDefined: true,
            uiType: "input-dropdown-list-search",
          },
        ]);
      }
      case "/v3.0/fields/values/verifyfile": {
        return "verifyfile";
      }
      case "/v3.0/forms/values/import": {
        return "import";
      }
      case "/v3.0/users/import": {
        return "import";
      }
      case "/v3.0/policies/import": {
        return "import";
      }
      case "/v3.0/costcenters/import": {
        return "import";
      }
      case "/v3.0/export": {
        return "export";
      }
      case "/v3.0/fields/{fieldID}/values/export": {
        return "fields";
      }
      case "/v3.0/rules/{ruleID}/export": {
        return "rules";
      }
      case "/v3.0/users/export": {
        return "users";
      }
      default: {
        throw new Error("Mock API not implemented for " + this.resourcePath + ".");
      }
    }
  }
}
