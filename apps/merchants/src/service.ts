import * as _ from "lodash";
import moment from "moment";

import { MILEAGE_MERCHANT_NAME, type IMerchant, type TParsedMerchantName } from "@core/center-sdk";
import {
  ApiResponse,
  CIDError,
  getHttpClient,
  type IApiResponse,
  type IContext,
} from "@core/common";

import { MongoMerchant } from "./MongoMerchant";
import { MongoMerchantRule } from "./MongoMerchantRule";

export type TMerchantRuleMatch = {
  /** merchant id */
  ID: string;
  /** ruleID matched (if there was a match) */
  ruleID: string;
};

/**
 * Returns a URI without its query string parameters
 */
export function removeUriQueryParams(uri: string) {
  const index = uri.indexOf("?");
  return index > 0 ? uri.slice(0, Math.max(0, index)) : uri;
}

export async function getMechantRuleMatch(
  ctx: IContext,
  merchantData: TParsedMerchantName,
): Promise<TMerchantRuleMatch | null> {
  try {
    const mongo = new MongoMerchantRule(ctx);
    const rules = await mongo.evaluateRules({ name: merchantData.name, mcc: merchantData.mcc });

    return rules.length > 0 && rules[0]?.merchantID
      ? {
          ID: rules[0].merchantID,
          ruleID: rules[0].ID,
        }
      : null;
  } catch (err) {
    const error = new CIDError("error evaluating merchant rules in mongodb", {
      cause: err,
      details: { merchantData },
    });
    ctx.logger.error(error.message, { error });
    throw error;
  }
}

// eslint-disable-next-line @typescript-eslint/require-await
export async function checkLogo(ctx: IContext, merchant: Partial<IMerchant>, _rawName?: string) {
  ctx.logger.info(`Checking if merchant ${merchant.name} has logo`);
  if (
    merchant.name !== MILEAGE_MERCHANT_NAME &&
    (!merchant.logoUri ||
      !merchant.lastLogoCheck ||
      moment().diff(merchant.lastLogoCheck, "days") > 90)
  ) {
    // Temporary disable plaid call due to low success rate and high cost
    //   await ctx.params?.MerchantLogoUpdateClient.send({
    //     ID: merchant.ID,
    //     name: rawName ?? merchant.name,
    //     mcc: merchant.mcc,
    //   });
  }
}

export async function updateLogo(
  ctx: IContext,
  merchant: Partial<IMerchant>,
): Promise<IApiResponse> {
  const { ID: id, name, mcc } = merchant;
  if (!id) {
    throw new CIDError("Merchant ID is required to update logo");
  }
  if (!name) {
    throw new CIDError("Merchant name is required to update logo");
  }
  const plaidClient = ctx.params!.PlaidClientFactory!.create(ctx);
  let merchantData: { logoUrl?: string | null } = {};
  try {
    merchantData = await plaidClient.getMerchantData(ctx, { name, mcc });
  } catch (err) {
    ctx.logger.error("Failed to get logo from Plaid", { error: err, merchantName: name });
  }

  const thirdPartyLogoUrl = merchantData.logoUrl;
  if (!thirdPartyLogoUrl) {
    const mongoMerchant = new MongoMerchant(ctx);

    // TODO COR-2033: add metrics how much time takes; queue so it doesn't wait for updates
    await mongoMerchant.updateMerchant(id, {
      $set: {
        lastLogoCheck: new Date().toISOString(),
      },
    });
    return ApiResponse.noContent();
  }

  try {
    // TODO COR-2033: add metrics how much time takes; queue so it doesn't wait for updates
    const response = await getHttpClient(ctx).get(thirdPartyLogoUrl, {
      responseType: "arraybuffer",
    });

    const logo = Buffer.from(response.data, "binary").toString("base64");
    const logoUri = await saveLogoToS3(ctx, id, logo);

    const mongoMerchant = new MongoMerchant(ctx);
    await mongoMerchant.updateMerchant(id, {
      $set: {
        logoUri,
        lastLogoCheck: new Date().toISOString(),
      },
    });
    return ApiResponse.noContent();
  } catch (error) {
    ctx.logger.error("Failed to update merchant", { error });
    throw ApiResponse.serverError(error);
  }
}

export async function saveLogoToS3(ctx: IContext, merchantId: string, base64Logo: string) {
  const bucket = `cid-${ctx.env}-merchants`;
  const s3UtilsV2 = ctx?.params?.s3UtilsV2;
  if (!s3UtilsV2) {
    throw new CIDError("s3UtilsV2 was not defined on ctx.params");
  }

  if (!base64Logo) {
    throw new CIDError("No logo provided to save to S3");
  }

  try {
    const buffer = Buffer.from(base64Logo, "base64");
    await s3UtilsV2.writeFile(bucket, `${merchantId}/logo.png`, buffer, "image/png");

    const s3BucketUrl = s3UtilsV2.getS3BucketUrl(bucket);
    // Construct the URL for the uploaded image
    return `${s3BucketUrl}/${merchantId}/logo.png`;
  } catch (error) {
    ctx.logger.error("Error on logo image upload", {
      error: CIDError.exposeErrorProperties(error),
    });
    throw error;
  }
}
