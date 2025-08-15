import { promisify } from "node:util";
import { type S3Event } from "aws-lambda";
import type { S3 } from "aws-sdk";
import { subClass, type Dimensions, type State } from "gm";

import { ORIGINAL_IMAGE_PREFIX, THUMBNAIL_FEATURE, ThumbnailSize } from "@core/center-sdk";
import { AWSUtils, type IContext } from "@core/common";

const gm = subClass({ imageMagick: true });

const IMAGE_TYPES = new Set(["pdf", "png", "jpg"]);

type TransformInput = {
  fromSize: Dimensions;
  image: Buffer;
  toSize: Dimensions;
};

type UploadInput = {
  bucket: string;
  image: Buffer;
  path: string;
};

export class Utils {
  static async getImageMetadataFromS3(ctx: IContext, bucket: string, path: string) {
    const params: S3.HeadObjectRequest = { Bucket: bucket, Key: path };
    const s3 = AWSUtils.createS3(ctx);

    try {
      return await s3.headObject(params).promise();
    } catch (error) {
      ctx.logger.verbose("Failed to get metadata.", { params, error });

      return null;
    }
  }

  static async getImageFromS3(
    ctx: IContext,
    bucket: string,
    key: string,
  ): Promise<Buffer | undefined> {
    const params: S3.GetObjectRequest = { Bucket: bucket, Key: key };
    const s3 = AWSUtils.createS3(ctx);

    try {
      const data = await s3.getObject(params).promise();

      ctx.logger.verbose("Got image from S3...", { params });

      if (data.Metadata?.imagetype === "thumbnail") {
        ctx.logger.verbose("Image is marked as thumbnail. Skipping...");
        return;
      }

      return data.Body as Buffer | undefined;
    } catch (error) {
      ctx.logger.error(`Error getting image at ${key} from S3.`, { params, error });

      throw error;
    }
  }

  static async deleteImageFromS3(ctx: IContext, bucket: string, key: string) {
    const params: S3.DeleteObjectRequest = { Bucket: bucket, Key: key };
    const s3 = AWSUtils.createS3(ctx);

    try {
      await s3.deleteObject(params).promise();

      ctx.logger.verbose("Deleted image from S3...", { params });
    } catch (error) {
      ctx.logger.error(`Error deleting image at ${key} from S3.`, { params, error });

      throw error;
    }
  }

  static async createThumbnails(ctx: IContext, imageNotificationEvent: S3Event) {
    const s3Record = imageNotificationEvent.Records[0]?.s3;
    if (!s3Record) {
      ctx.logger.verbose("No S3 record found in the event");
      return;
    }

    const srcBucket = s3Record.bucket.name;
    // Object key may have spaces or unicode non-ASCII characters.
    const srcKey = decodeURIComponent(s3Record.object.key.replace(/\+/g, " "));

    if (srcKey.includes(THUMBNAIL_FEATURE)) {
      ctx.logger.verbose("Image is thumbnail. Skipping...", { srcKey });
      return;
    }

    // Infer the image type.
    const typeMatch = srcKey.match(/\.([^.]*)$/);
    if (!typeMatch) {
      ctx.logger.verbose("Could not determine type of image:", { srcKey });
      return;
    }

    const [, imageType] = typeMatch;
    if (!imageType || !IMAGE_TYPES.has(imageType)) {
      ctx.logger.verbose("Invalid image type:", { imageType });
      return;
    }

    const image = await Utils.getImageFromS3(ctx, srcBucket, srcKey);
    if (!image) {
      return;
    }

    const size = await Utils.getImageSize(image);

    let thumbnailImage = await Utils.transform(ctx, {
      image,
      toSize: { width: ThumbnailSize.low, height: ThumbnailSize.low },
      fromSize: size,
    });

    await Utils.upload(ctx, {
      image: thumbnailImage,
      bucket: srcBucket,
      path: Utils.getThumbnailPath(srcKey, ThumbnailSize.low),
    });

    thumbnailImage = await Utils.transform(ctx, {
      image,
      toSize: { width: ThumbnailSize.med, height: ThumbnailSize.med },
      fromSize: size,
    });

    await Utils.upload(ctx, {
      image: thumbnailImage,
      bucket: srcBucket,
      path: Utils.getThumbnailPath(srcKey, ThumbnailSize.med),
    });

    thumbnailImage = await Utils.transform(ctx, {
      image,
      toSize: { width: ThumbnailSize.hd, height: ThumbnailSize.hd },
      fromSize: size,
    });

    await Utils.upload(ctx, {
      image: thumbnailImage,
      bucket: srcBucket,
      path: Utils.getThumbnailPath(srcKey, ThumbnailSize.hd),
    });
  }

  static getThumbnailPath(srcKey: string, oneDimension: number): string {
    let lastElement = srcKey.slice(srcKey.lastIndexOf("/") + 1);
    lastElement = lastElement.slice(0, lastElement.lastIndexOf("."));
    const thumbnailName = lastElement + `${THUMBNAIL_FEATURE}${oneDimension}.png`;

    let path = srcKey.slice(0, srcKey.lastIndexOf("/") + 1);
    path = path + thumbnailName;
    return path.startsWith(ORIGINAL_IMAGE_PREFIX) ? path.slice(ORIGINAL_IMAGE_PREFIX.length) : path;
  }

  static async isImageExistsInS3(ctx: IContext, bucket: string, path: string) {
    const metadata = await Utils.getImageMetadataFromS3(ctx, bucket, path);

    if (metadata) {
      return true;
    }

    ctx.logger.verbose("Requested image doesn't exist");
    return false;
  }

  static async upload(ctx: IContext, { image, bucket, path }: UploadInput) {
    const params: S3.PutObjectRequest = {
      Bucket: bucket,
      Key: path,
      Metadata: { imagetype: "thumbnail" },
      ContentType: "image/png",
      Body: image,
    };

    ctx.logger.verbose("Uploading thumbnail at:", { path });

    const s3 = AWSUtils.createS3(ctx);

    try {
      await s3.putObject(params).promise();
    } catch (error) {
      ctx.logger.error("Error on thumbnail image upload", { error });

      throw error;
    }
  }

  static async getImageSize(image: Buffer): Promise<Dimensions> {
    const frame = gm(image).selectFrame(0);
    return await promisify<Dimensions>(frame.size.bind(frame))();
  }

  static async transform(
    ctx: IContext,
    { image, toSize, fromSize }: TransformInput,
  ): Promise<Buffer> {
    let cropH: number;
    let cropW: number;
    if (fromSize.height >= fromSize.width) {
      cropH = fromSize.width;
      cropW = fromSize.width;
    } else {
      cropW = fromSize.height;
      cropH = fromSize.height;
    }

    ctx.logger.verbose("Resizing image to size:", { toSize });

    // Transform the image buffer in memory.
    const gmImage = gm(image)
      .selectFrame(0)
      .autoOrient()
      .gravity("Center")
      .crop(cropW, cropH, 0, 0)
      // Resize to exact dimensions, ignoring aspect ratio
      .resize(toSize.width, toSize.height, "!")
      // No need for more colors in a thumbnail
      .colors(128)
      // Strip excess metadata
      .strip()
      // Maximum PNG compression
      .quality(100)
      // Remove the alpha channel to get white backgrounds on documents
      // @ts-expect-error TS2339 @types/gm doesn't know about alpha()
      .alpha("remove") as State;

    // @ts-expect-error TS2554
    const buffer = (await promisify(gmImage.toBuffer.bind(gmImage))("png")) as Buffer;

    ctx.logger.verbose("Resized image to size:", { toSize });

    return buffer;
  }

  static async deleteThumbnails(ctx: IContext, imageNotificationEvent: S3Event): Promise<void> {
    const s3Record = imageNotificationEvent.Records[0]?.s3;
    if (!s3Record) {
      throw new Error("No S3 record found in the event");
    }

    const srcBucket = s3Record.bucket.name;
    // Object key may have spaces or unicode non-ASCII characters.
    const srcKey = decodeURIComponent(s3Record.object.key.replace(/\+/g, " "));

    let thumbnailPath = Utils.getThumbnailPath(srcKey, ThumbnailSize.low);
    if (await Utils.isImageExistsInS3(ctx, srcBucket, thumbnailPath)) {
      await Utils.deleteImageFromS3(ctx, srcBucket, thumbnailPath);
    } else {
      ctx.logger.verbose("Not deleting a thumbnail, since it doesn't exist");
    }

    thumbnailPath = Utils.getThumbnailPath(srcKey, ThumbnailSize.med);
    if (await Utils.isImageExistsInS3(ctx, srcBucket, thumbnailPath)) {
      await Utils.deleteImageFromS3(ctx, srcBucket, thumbnailPath);
    } else {
      ctx.logger.verbose("Not deleting a thumbnail, since it doesn't exist");
    }

    thumbnailPath = Utils.getThumbnailPath(srcKey, ThumbnailSize.hd);
    if (await Utils.isImageExistsInS3(ctx, srcBucket, thumbnailPath)) {
      await Utils.deleteImageFromS3(ctx, srcBucket, thumbnailPath);
    } else {
      ctx.logger.verbose("Not deleting a thumbnail, since it doesn't exist");
    }
  }
}
