import { PassThrough } from "stream";
import type { S3 } from "aws-sdk";

import type { IContext } from "../interfaces/Types";
import * as AWSUtils from "./AWSUtils";

/** @deprecated This will be replaced by a new S3Utils that uses AWS SDK v3 */
export class S3UtilsV2 {
  private options?: S3.ClientConfiguration;
  private s3?: S3;

  constructor(ctx?: IContext, options?: S3.ClientConfiguration) {
    this.options = options;
    if (ctx) this.setCtx(ctx);
  }

  setCtx(ctx: IContext) {
    this.s3 = AWSUtils.createS3(ctx, this.options);
  }

  // eslint-disable-next-line max-params
  async getSignedUrl(bucket: string, operation: string, fileKey: string, contentType?: string) {
    const params: S3.PutObjectRequest = {
      Bucket: bucket,
      Key: fileKey,
    };

    if (contentType) {
      params.ContentType = contentType;
    }

    return this.s3?.getSignedUrlPromise(operation, params);
  }

  async getListObject(bucket: string, prefix: string, delimiter: string) {
    const params: S3.ListObjectsV2Request = {
      Bucket: bucket,
      Prefix: prefix,
      Delimiter: delimiter,
    };

    return this.s3?.listObjectsV2(params).promise();
  }

  async readFile(bucket: string, fileKey: string) {
    const params: S3.GetObjectRequest = {
      Bucket: bucket,
      Key: fileKey,
    };

    return this.s3?.getObject(params).promise();
  }

  readFileStream(bucket: string, fileKey: string) {
    const params: S3.GetObjectRequest = {
      Bucket: bucket,
      Key: fileKey,
    };
    return this.s3?.getObject(params).createReadStream();
  }

  async readJSONFile(bucket: string, fileKey: string) {
    const response = await this.readFile(bucket, fileKey);
    return JSON.parse(response?.Body?.toString() ?? "");
  }

  async readJSONFileWithMetadata(bucket: string, fileKey: string) {
    const response = await this.readFile(bucket, fileKey);
    const data = JSON.parse(response?.Body?.toString() ?? "");
    return {
      data,
      metadata: response?.Metadata,
    };
  }

  async readFileWithMetadata(bucket: string, fileKey: string) {
    const response = await this.readFile(bucket, fileKey);
    return {
      data: response,
      metadata: response?.Metadata,
    };
  }

  // eslint-disable-next-line max-params
  async copyFile(
    sourceBucket: string,
    destinationBucket: string,
    fileKey: string,
    contentType?: string,
  ) {
    const params: S3.CopyObjectRequest = {
      Bucket: destinationBucket,
      CopySource: sourceBucket,
      Key: fileKey,
    };

    if (contentType) {
      params.ContentType = contentType;
    }

    return this.s3?.copyObject(params).promise();
  }

  // eslint-disable-next-line max-params
  async writeFile(
    bucket: string,
    fileKey: string,
    data: any,
    contentType?: string | null,
    metadata?: any,
    ContentDisposition?: any,
  ) {
    const params: S3.PutObjectRequest = {
      Bucket: bucket,
      Key: fileKey,
      Body: data,
    };

    if (contentType) {
      params.ContentType = contentType;
    }

    if (metadata) {
      params.Metadata = metadata;
    }

    if (ContentDisposition) {
      params.ContentDisposition = ContentDisposition;
    }

    return this.s3?.putObject(params).promise();
  }

  async writeJSONFile(bucket: string, key: string, object: any) {
    const s = JSON.stringify(object);
    return this.writeFile(bucket, key, s, "application/json");
  }

  // eslint-disable-next-line max-params
  uploadStream(
    bucket: string,
    key: string,
    contentType: string,
    metadata?: any,
    ContentDisposition?: any,
  ) {
    const pass = new PassThrough({ highWaterMark: 16 * 1024 * 1024 });

    const params: any = { Bucket: bucket, Key: key, Body: pass };
    if (contentType) {
      params.ContentType = contentType;
    }

    if (metadata) {
      params.Metadata = metadata;
    }

    if (ContentDisposition) {
      params.ContentDisposition = ContentDisposition;
    }

    return {
      stream: pass,
      promise: this.s3?.upload(params).promise(),
    };
  }

  async deleteFile(bucket: string, fileKey: string): Promise<any> {
    const deleteParams: S3.DeleteObjectRequest = {
      Bucket: bucket,
      Key: fileKey,
    };

    return this.s3?.deleteObject(deleteParams).promise();
  }

  async fileExists(bucket: string, key: string, { throwError = false } = {}): Promise<boolean> {
    const params: S3.HeadObjectRequest = {
      Bucket: bucket,
      Key: key,
    };
    if (!this.s3) return false;
    try {
      await this.s3.headObject(params).promise();
      return true;
    } catch (error) {
      if (throwError) {
        throw error;
      }
      return false;
    }
  }

  getS3BucketUrl(bucket: string) {
    if (!this.s3) {
      throw new Error("S3 client is not initialized");
    }
    const { region } = this.s3!.config;
    return `https://${bucket}.s3.${region}.amazonaws.com`;
  }
}
