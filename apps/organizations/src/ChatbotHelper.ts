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
  public static async getConfig(ctx: IContext): Promise<IChatbotConfig> {
    try {
      // @ts-expect-error params is optional
      const secretManager = new ctx.params.SecretsManager({
        region: ctx.config.region,
      });
      const isMobile = ctx.client?.userAgent?.isNative ?? false;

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
