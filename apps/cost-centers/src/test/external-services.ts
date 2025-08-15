// FIXME: there are legacy test functions with too many params. These need to be refactored out.
// FIXME: we create shadow api and ctx properties that cause test interactions with feature toggle tests. These need to be fixed.

import { promisify } from "util";

import { ApiResponse, type IUser, type RoleCode } from "@core/common";
import { Mocks } from "@core/test-utils";

const users = {};

export class MockServiceRequest extends Mocks.ServiceRequest {
  send(): Promise<any> {
    switch (this.resourcePath) {
      case "/v3.0/{userID}/private": {
        const { userID } = this.pathParams;
        const user = users[userID];
        return user ? Promise.resolve(user) : Promise.reject(ApiResponse.notFound());
      }
      case "/v3.0/batch/private": {
        // Users service. We don't need an actual response here, just a valid one.
        return Promise.resolve([]);
      }
      default:
        return Promise.reject(new Error("Mock API not implemented for " + this.resourcePath + "."));
    }
  }
}

// FIXME: delete this hackish implementation and use the mock properly
(Mocks.SNS.prototype as any).publish = (params, done?: any) => {
  // eslint-disable-next-line @typescript-eslint/unbound-method
  if (!done) return { promise: () => promisify(Mocks.SNS.prototype.publish) };
};

export const createUser = (orgID: string, roles: RoleCode[], id: string): IUser => {
  const email = `${id}@CenterID.domain`;

  const user: IUser = {
    emailAddress: email,
    firstName: id,
    ID: id,
    lastName: "user",
    loginID: email,
    orgID,
    roles,
    cards: [],
    toggles: [],
    hasToggle: () => false,
    hasRole: (role) => roles.includes(role as RoleCode),
    // @ts-expect-error these parameters don't match signatures
    highestRole: () => (roles.length > 0 ? roles[0] : null),
  };

  users[user.ID] = user;

  return user;
};
