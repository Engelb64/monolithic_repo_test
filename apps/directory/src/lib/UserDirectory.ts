import { CIDError, UserAdapter, type IContext, type IUserWithData } from "@core/common";
import { getDBClient } from "@core/dynamodb";

export function sortByActiveStatus(a: IUserWithData, b: IUserWithData) {
  if (Boolean(a.archived) === Boolean(b.archived)) {
    if (Boolean(a.loginDecommissioned) === Boolean(b.loginDecommissioned)) {
      return Number(Boolean(a.loginRestricted)) - Number(Boolean(b.loginRestricted));
    }
    return Number(Boolean(a.loginDecommissioned)) - Number(Boolean(b.loginDecommissioned));
  }
  return Number(Boolean(a.archived)) - Number(Boolean(b.archived));
}

export class UserDirectory {
  static async getUsersByLoginID(ctx: IContext, loginID: string): Promise<IUserWithData[] | null> {
    try {
      const data = await getDBClient(ctx).read<IUserWithData>("UsersMapping", {
        indexName: "loginID-index",
        key: { loginID },
      });
      ctx.logger.info(`${data.length} users have been found by ID: ${loginID}`, { data });
      if (data.length == 0) {
        return null;
      }

      return data.sort(sortByActiveStatus).map((user) => UserAdapter.transformUser(user));
    } catch (err) {
      ctx.logger.error("Unexpected error getting users.", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }
}
