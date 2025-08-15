import { UserAdapter, type IContext, type IUserWithData } from "@core/common";
import { getDBClient } from "@core/dynamodb";

export class UserDirectory {
  static async getUsersByLoginID(
    env: string,
    loginID: string,
    ctx: IContext,
  ): Promise<IUserWithData[] | null> {
    try {
      const data = await getDBClient(ctx).read<IUserWithData>(`$UsersMapping_${env}`, {
        indexName: "loginID-index",
        key: { loginID },
      });
      ctx.logger.info(`${data.length} users have been found by ID: ${loginID}`, data);
      if (data.length == 0) {
        return null;
      }
      return data.map((user) => UserAdapter.transformUser(user));
    } catch (err) {
      ctx.logger.error("Unexpected error getting users.", err);
      throw err;
    }
  }
}
