import type { IUser } from "@core/common";
import type { ILogger } from "@core/logger";

import { Request } from "./Request";

export type IUserRequest = {
  getByID(userID: string, data: Record<string, unknown>): Promise<Record<string, unknown>>;
  getByLogin(loginID: string): Promise<IUser>;
};

export class User extends Request implements IUserRequest {
  constructor(logger: ILogger) {
    super(logger, "users");
  }

  async getByID(userID: string, data: Record<string, unknown>): Promise<Record<string, unknown>> {
    data.user = await this.get("/v3.0/{userID}/private", { userID });
    return data;
  }

  async getByLogin(loginID: string): Promise<IUser> {
    return (await this.get("/v3.0/private", {}, { loginid: loginID })) as IUser;
  }
}
