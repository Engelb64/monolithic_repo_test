import type { DirectoryEntry } from "@core/center-sdk";
import { Utils, type IContext } from "@core/common";

export default class DirectoryClient {
  static async findUserByEmail(emailAddress: string, ctx: IContext): Promise<DirectoryEntry[]> {
    const request = Utils.getLambdaServiceRequest("directory", 3, 0, "GET", "/v3.0/user", ctx);
    request.queryParams = { email: emailAddress };

    try {
      const results: DirectoryEntry[] = (await request.send()) ?? [];
      return results.map((item) => ({
        ...item,
        emailAddress,
      }));
    } catch (error) {
      if (error?.["statusCode"] === 404) {
        return [];
      }

      throw error;
    }
  }
}
