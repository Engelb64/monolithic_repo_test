import { Utils, type IContext } from "@core/common";

export default class DirectoryClient {
  static async findUserByEmail(
    emailAddress: string,
    ctx: IContext,
  ): Promise<
    {
      env: string;
      firstName: string;
      lastName: string;
      orgID: string;
      userID: string;
      emailAddress?: string;
    }[]
  > {
    const request = Utils.getLambdaServiceRequest("directory", 3, 0, "GET", "/v3.0/user", ctx);
    request.queryParams = { email: emailAddress };

    try {
      return await request.send();
    } catch (error) {
      if (error?.["statusCode"] === 404) {
        return [];
      }

      throw error;
    }
  }
}
