import { AWSUtils, Utils, type IContext } from "@core/common";

const configFileName = "ocr-third-party-config.json";

export class OCRThirdPartyConfig {
  static async config(ctx: IContext) {
    const s3Params = {
      Bucket: ctx.config?.buckets?.config || "",
      Key: configFileName,
    };
    ctx.logger.verbose(
      "OCRThirdPartyConfig: Loading OCRThirdParty configuration file...",
      s3Params,
    );
    const s3 = AWSUtils.createS3(ctx);

    try {
      const data = await s3.getObject(s3Params).promise();
      const ocrServicesConfig = Utils.jsonParse(data.Body?.toString());

      ctx.logger.info("OCRThirdPartyConfig: OCRThirdParty configuration loaded successfully.");
      return ocrServicesConfig;
    } catch (error) {
      ctx.logger.error("OCRThirdPartyConfig: Failed to load OCRThirdParty configuration.", {
        error,
        params: s3Params,
      });
      throw error;
    }
  }
}
