import { Users as CIDUsers } from "@core/center-sdk";
import { getLambdaServiceRequest, type IContext } from "@core/common";

export const Users = {
  async get(userID: string, ctx: IContext) {
    const user = await CIDUsers.getByID_private(userID, ctx);
    if (!user) {
      throw new Error(`User not found. ID: ${userID}`);
    }

    return user;
  },

  async getAll(ctx: IContext): Promise<Record<string, unknown>[]> {
    const request = getLambdaServiceRequest("users", 3, 0, "GET", "/v3.0", ctx);

    request.queryParams = {
      limit: -1,
    };

    const response = await request.send();

    return response.items;
  },

  async getByLoginID(userEmail: string, ctx: IContext): Promise<any> {
    const request = getLambdaServiceRequest("users", 3, 0, "GET", "/v3.0", ctx);

    request.queryParams = {
      loginid: userEmail.toLowerCase().trim(),
    };

    return await request.send();
  },
};
