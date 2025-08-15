import { URL } from "url";
import type { S3 } from "aws-sdk";
import * as _ from "lodash";

import type { IExpense } from "@core/center-sdk";
import { AWSUtils, Utils as UtilsCommon, type IContext, type IUser } from "@core/common";

export default class Utils {
  static async renameS3Object(input: {
    bucket: string;
    ctx: IContext;
    fromKey: string;
    metadata;
    toKey: string;
  }) {
    const { bucket, fromKey, toKey, metadata, ctx } = input;
    const s3 = AWSUtils.createS3(ctx);

    const params: S3.CopyObjectRequest = {
      Bucket: bucket,
      CopySource: encodeURI(`${bucket}/${fromKey}`),
      Key: toKey,
    };

    if (metadata && !_.isEmpty(metadata)) {
      try {
        const original = await s3.headObject({ Bucket: bucket, Key: fromKey }).promise();

        params.Metadata = { ...original.Metadata, ...metadata };
        params.MetadataDirective = "REPLACE";
        if (original.ContentType && params.Metadata) {
          params.Metadata["original-content-type"] = original.ContentType;
        }
      } catch (e) {
        ctx.logger.error(`Failed to get original object metadata (${bucket}/${fromKey})`, e);
        throw e;
      }
    }

    try {
      ctx.logger.verbose("Copying object with params:", params);
      await s3.copyObject(params).promise();
    } catch (e) {
      ctx.logger.error(`Failed to copy source object to ${toKey}.`, e);
      throw e;
    }

    try {
      await s3.deleteObject({ Bucket: bucket, Key: fromKey }).promise();
    } catch (e) {
      ctx.logger.error(`Failed to delete source object at ${fromKey}.`, e);

      await s3.deleteObject({ Bucket: bucket, Key: toKey }).promise();
      throw e;
    }

    return null;
  }

  static getBucketName(ctx: IContext): string {
    const dbEnv = process.env.CID_DB_ENV || ctx.env.toLowerCase();
    return `cid-${dbEnv}-receipts-9915f5a4-f0c7-4fc6-885d-d6f48db6bb1e`;
  }

  static getContext(orgID: string, userID: string, ctx: IContext): IContext {
    const myCTX = _.cloneDeep(ctx);
    myCTX.user.ID = userID;
    myCTX.user.orgID = orgID;
    return myCTX;
  }

  static async getExpenses(ctx: IContext): Promise<IExpense[] | undefined> {
    const request = UtilsCommon.getLambdaServiceRequest("expenses", 3, 0, "GET", "/v3.0/me", ctx);

    request.queryParams = {
      status: "unsubmitted,submitted,readyToSubmit,pendingSettlement",
      limit: 1000,
    };
    try {
      const expenses = await request.send();
      ctx.logger.info(`${expenses.items.length} expenses returned.`);

      return expenses.items;
    } catch (error) {
      // @ts-expect-error TS18046
      if (error.errorMessage === "Not found.") return [];
      else {
        ctx.logger.error("Failed to get expenses.", error);
        return;
      }
    }
  }

  static async getImageFromS3(
    params: AWS.S3.Types.GetObjectRequest,
    ctx: IContext,
  ): Promise<Buffer> {
    const s3 = AWSUtils.createS3(ctx);
    try {
      const data = await s3.getObject(params).promise();
      ctx.logger.info("Image retrieved successfully.", params);
      return data.Body as Buffer;
    } catch (err) {
      ctx.logger.error("Cannot get image file from bucket.", err);
      throw err;
    }
  }

  public static async getMe(ctx: IContext): Promise<IUser> {
    const request = UtilsCommon.getLambdaServiceRequest("users", 3, 0, "GET", "/v3.0/me", ctx);
    try {
      const user: IUser = await request.send();
      return user;
    } catch (error) {
      ctx.logger.error("Failed to get user profile.", error);
      throw error;
    }
  }

  public static parseURI(uri: string): AWS.S3.Types.GetObjectRequest {
    const parsedURL = new URL(uri);

    return {
      Bucket: parsedURL.hostname.split(".")[0] || "",
      Key: decodeURIComponent(parsedURL.pathname.slice(1, 1 + parsedURL.pathname.length - 1)),
    };
  }

  public static penniesToDollars(amountInPennies: number): string {
    const amountInDollars = amountInPennies * 0.01;
    return new Intl.NumberFormat("en-US", {
      style: "decimal",
      minimumFractionDigits: 2,
    }).format(amountInDollars);
  }

  public static getFileDestKey(input: {
    expenseID: string;
    key: string;
    orgID: string;
    userID: string;
  }) {
    const { key, expenseID, orgID, userID } = input;
    const regex = /^(original\/)[^/]+\/[^/]+(\/expensed\/)/;
    const destKey = key.replace("/unexpensed/", `/expensed/${expenseID}/`);

    if (regex.test(destKey)) {
      return destKey.replace(regex, `$1${orgID}/${userID}$2`);
    }
    return destKey;
  }
}
