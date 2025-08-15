import type { PutObjectRequest } from "aws-sdk/clients/s3";

import { AWSUtils, type IContext } from "@core/common";

type RenameObjectInput = {
  bucket: string;
  fromKey: string;
  toKey: string;
};

export default class S3 {
  static async deleteObject(bucket: string, key: string, ctx: IContext) {
    const s3 = AWSUtils.createS3(ctx);

    return await s3.deleteObject({ Bucket: bucket, Key: key }).promise();
  }

  static async getObject(bucket: string, key: string, ctx: IContext) {
    const s3 = AWSUtils.createS3(ctx);

    try {
      return await s3.getObject({ Bucket: bucket, Key: key }).promise();
    } catch (error) {
      ctx.logger.error("S3.getObject unexpected error.", {
        error,
        params: { Bucket: bucket, Key: key },
      });

      throw error;
    }
  }

  static async putObject(params: PutObjectRequest, ctx: IContext) {
    const s3 = AWSUtils.createS3(ctx);

    try {
      return await s3.putObject(params).promise();
    } catch (error) {
      ctx.logger.error("S3.putObject unexpected error.", { error, params });

      throw error;
    }
  }

  static async renameObject(ctx: IContext, { bucket, fromKey, toKey }: RenameObjectInput) {
    const s3 = AWSUtils.createS3(ctx);

    try {
      await s3
        .copyObject({
          Bucket: bucket,
          CopySource: encodeURI(`${bucket}/${fromKey}`),
          Key: toKey,
        })
        .promise();
    } catch (error) {
      ctx.logger.error(`Failed to copy source object to ${toKey}.`, {
        error,
        params: {
          Bucket: bucket,
          CopySource: encodeURI(`${bucket}/${fromKey}`),
          Key: toKey,
        },
      });

      throw error;
    }

    try {
      await s3.deleteObject({ Bucket: bucket, Key: fromKey }).promise();
    } catch (sourceObjectError) {
      ctx.logger.error(`Failed to delete source object at ${fromKey}.`, {
        error: sourceObjectError,
        params: {
          Bucket: bucket,
          Key: fromKey,
        },
      });

      try {
        await s3.deleteObject({ Bucket: bucket, Key: toKey }).promise();
      } catch (targetObjectError) {
        ctx.logger.error(`Failed to delete target object at ${toKey}.`, {
          error: targetObjectError,
          params: {
            Bucket: bucket,
            Key: toKey,
          },
        });

        throw targetObjectError;
      }
    }
  }
}
