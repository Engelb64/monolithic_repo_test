import _ from "lodash";

import type { IUser, IUserWithData } from "../interfaces/User";

export class UserAdapter {
  public static transformUser(user: IUserWithData): IUserWithData {
    if (!user || !user?.data) {
      return user;
    }
    const trasformedUser = (Object.keys(user) as (keyof typeof user)[]).reduce((acc: any, item) => {
      acc[item] =
        user[item] && user.data?.[item as keyof IUser]
          ? _.cloneDeep(user.data?.[item as keyof IUser])
          : user[item];
      return acc;
    }, {});

    const clonedData = _.cloneDeep(trasformedUser.data);

    delete trasformedUser.data;

    return {
      ...trasformedUser,
      ...clonedData,
    };
  }

  public static transformUsers(users: IUserWithData[]) {
    return users.map((user: IUserWithData) => UserAdapter.transformUser(user));
  }

  public static transformRecord(snapshot: IUserWithData): IUserWithData {
    if (!snapshot) {
      return snapshot;
    }

    let transformRecord: IUserWithData = UserAdapter.transformUser(snapshot);
    const { defaultCostCenter, defaultApprover, firstName, lastName } = transformRecord;
    transformRecord = {
      ...transformRecord,
      fullName: _.toLower(`${firstName} ${lastName}`),
      defaultCostCenterID: defaultCostCenter?.ID || undefined,
      defaultCostCenterName: _.toLower(defaultCostCenter?.name || "!"),
      defaultApproverID: defaultApprover?.ID || undefined,
      defaultApproverName: _.toLower(defaultApprover?.name || "!"),
    };

    return transformRecord;
  }
}
