import { CIDError, Utils, type IContext, type ILoginSettings } from "@core/common";

export class Oauth {
  static async getTMCAccessToken(ctx: IContext, refreshToken: string): Promise<string> {
    const request = Utils.getLambdaServiceRequest("oauth", 3, 0, "POST", "/v3.0/token", ctx);
    request.queryParams = {
      tokenType: "access",
    };
    request.body = {
      grant_type: "refresh_token",
      refresh_token: refreshToken,
    };
    try {
      const result = await request.send();
      return result?.access_token;
    } catch (err) {
      ctx.logger.error("Failed to get access token.", {
        error: CIDError.exposeErrorProperties(err),
      });
      throw err;
    }
  }

  static async getOrganizationSAMLConfig(orgID: string, ctx: IContext): Promise<ILoginSettings> {
    ctx.user.orgID = orgID;
    const request = Utils.getLambdaServiceRequest(
      "oauth",
      3,
      0,
      "GET",
      "/v3.0/saml/sso/settings",
      ctx,
    );
    request.queryParams = {
      orgid: orgID,
    };
    try {
      const result = await request.send();
      return result;
    } catch (err) {
      ctx.logger.error(
        "Failed to get SAML SSO settings for organization",
        { orgID },
        CIDError.exposeErrorProperties(err),
      );
      throw err;
    }
  }
}
