import type { IChatbotConfig } from "@core/center-sdk";
import type { IContext } from "@core/common";

export type ChatbotConfigSecret = {
  developerName_mobile: string;
  developerName_web: string;
  orgID: string;
  scrtURL: string;
  siteURL: string;
};

export default class ChatbotHelper {
  /**
   * Checks multiple indicators:
   * 1. The parsed User-Agent isNative flag (from CIDSpendEureka/CenterCard patterns)
   * 2. The browser name from User-Agent parsing (CenterCard indicates our native app)
   * 3. Raw User-Agent string contains our app identifiers (fallback for edge cases)
   */
  private static isMobileClient(ctx: IContext): boolean {
    if (ctx.client?.userAgent?.isNative) {
      return true;
    }

    const browserName = ctx.client?.userAgent?.browser?.name?.toLowerCase();
    if (browserName === "centercard") {
      return true;
    }

    const rawUserAgent =
      ctx.lambdaEventHeaders?.["User-Agent"] ?? ctx.lambdaEventHeaders?.["user-agent"] ?? "";
    if (rawUserAgent.includes("CIDSpendEureka") || rawUserAgent.includes("CenterCard")) {
      return true;
    }

    return false;
  }

  public static async getConfig(ctx: IContext): Promise<IChatbotConfig> {
    try {
      // @ts-expect-error params is optional
      const secretManager = new ctx.params.SecretsManager({
        region: ctx.config.region,
      });
      const isMobile = ChatbotHelper.isMobileClient(ctx);

      const secret = await secretManager
        .getSecretValue({ SecretId: `cid-${ctx.env}-chatbot-config` })
        .promise();
      if (secret.SecretString == null || secret.SecretString == undefined) {
        throw new Error("getSecretValue response is null");
      }
      const parsedSecret: ChatbotConfigSecret = JSON.parse(secret.SecretString);

      return {
        orgID: parsedSecret.orgID,
        developerName: isMobile
          ? parsedSecret.developerName_mobile
          : parsedSecret.developerName_web,
        siteURL: parsedSecret.siteURL,
        scrtURL: parsedSecret.scrtURL,
      };
    } catch (error) {
      ctx.logger.error("Error getting chatbot config", { error });
      throw error;
    }
  }
}
