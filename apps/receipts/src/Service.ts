import type { AWSError, S3 } from "aws-sdk";

import { ORIGINAL_IMAGE_PREFIX, THUMBNAIL_FEATURE } from "@core/center-sdk";
import {
  AWSUtils,
  CIDError,
  ContentType,
  getContentType,
  Time,
  Utils,
  type IContext,
} from "@core/common";
import { getEventStore, type IDBEventItem } from "@core/dynamodb";
import type { FeatureFlags } from "@core/feature-flags/src/server/ports/flags";

import {
  MAPSCREENSHOT_FEATURE,
  SMART_RECEIPT_FEATURE,
  ThumbnailSizeDetails,
  type IImageInfo,
  type MoveAllToBinRequestType,
  type MultiEntityUserOrgs,
  type TThumbnailParameters,
} from "./types";

export type GetThumbnailURIResponse = { expenseID: string; thumbnailURI?: string | null };

export class Service {
  private static getBucketName(ctx: IContext, getMapScreenshot = false): string {
    return getMapScreenshot ? process.env.MAP_SCREENSHOTS_BUCKET! : process.env.RECEIPTS_BUCKET!;
  }

  /**
   * Returns the S3 key prefix (aka "directory name") for an image. If you need the prefix
   * for a thumbnail, call removeOriginalPrefix() on the return value of this method.
   */
  public static getFilePrefix(
    orgID: string,
    userID: string,
    expenseID: string | undefined,
  ): string {
    let path = `${ORIGINAL_IMAGE_PREFIX}${orgID}/${userID}`;
    path += expenseID ? `/expensed/${expenseID}/` : "/unexpensed/";
    return path;
  }

  /**
   * Given an s3 key for an original receipt image, returns the path corresponding to the
   * thumbnail of the requested size.
   */
  private static getThumbnailPath(srcKey: string, oneDimension: number): string {
    let lastElement = srcKey.slice(srcKey.lastIndexOf("/") + 1);
    lastElement = lastElement.slice(0, lastElement.lastIndexOf("."));
    const thumbnailName = lastElement + THUMBNAIL_FEATURE + `${oneDimension}.png`;

    let path = srcKey.slice(0, srcKey.lastIndexOf("/") + 1);
    path = path + thumbnailName;
    return Service.removeOriginalPrefix(path);
  }

  /**
   * Removes the "original image" prefix from an image S3 key (either to get the thumbnail
   * prefix, or to clean up data from SNS)
   */
  public static removeOriginalPrefix(key: string) {
    return key.startsWith(ORIGINAL_IMAGE_PREFIX) ? key.slice(ORIGINAL_IMAGE_PREFIX.length) : key;
  }

  /**
   * Get a list of image info records.
   *
   * Note: Passing false for both getOriginals and getThumbnails will still return a
   * list of image details, except that no signed download URLs will be included.
   */
  public static async getImageURIs(
    ctx: IContext,
    {
      expenseID,
      getMapScreenshot,
      getMeta,
      orgID,
      userID,
      genOriginalLink,
      genThumbnailLinks,
      getThumbnailAsData,
    }: {
      genOriginalLink: boolean;
      genThumbnailLinks: boolean | number[];
      expenseID?: string;
      getMapScreenshot: boolean;
      getMeta: boolean;
      getThumbnailAsData: boolean;
      orgID: string;
      userID: string;
    },
  ): Promise<IImageInfo[]> {
    const path = Service.getFilePrefix(orgID, userID, expenseID);
    const imageIDs = await Service.getImageS3Keys(ctx, {
      prefix: path,
      getMapScreenshot,
      // Thumbnail URIs will be derived in getReceiptImageURIs() below
      includeThumbnails: false,
    });
    if (!imageIDs?.length) return [];

    return await Service.getReceiptImageURIs(ctx, {
      imageIDs,
      genOriginalLink,
      genThumbnailLinks,
      getThumbnailAsData,
      getMeta,
      getMapScreenshot,
    });
  }

  private static async getImageS3Keys(
    ctx: IContext,
    {
      prefix,
      getMapScreenshot = false,
      includeThumbnails = false,
    }: {
      prefix: string;
      getMapScreenshot?: boolean;
      /**
       * Most calls to this method will derive thumbnail paths automatically and do not need
       * us to search for those paths. This flag overrides that behavior to include thumbnail IDs.
       */
      includeThumbnails?: boolean;
    },
  ): Promise<string[]> {
    const bucketName = this.getBucketName(ctx, getMapScreenshot)!;

    const prefixes = new Set<string>([prefix]);
    if (includeThumbnails) {
      prefixes.add(Service.removeOriginalPrefix(prefix));
    }
    const paramsList: S3.ListObjectsV2Request[] = [...prefixes].map((Prefix) => {
      return {
        Bucket: bucketName,
        Delimiter: "/",
        Prefix,
      };
    });

    ctx.logger.verbose("Listing bucket objects...", { paramsList });
    const s3 = AWSUtils.createS3(ctx);
    try {
      const imageKeys: string[] = [];
      const promises = paramsList.map((params) => s3.listObjectsV2(params).promise());
      for (const result of await Promise.all(promises)) {
        if (result?.Contents?.length) {
          imageKeys.push(
            ...(result.Contents.map((item) => item.Key).filter(
              (key) => !!key && (includeThumbnails || !key.includes(THUMBNAIL_FEATURE)),
            ) as string[]),
          );
        }
      }
      ctx.logger.verbose(`${imageKeys.length} image IDs found.`);
      return imageKeys;
    } catch (err) {
      ctx.logger.error("Unexpected error listing bucket objects.", { error: err });
      throw err;
    }
  }

  private static async getReceiptImageURIs(
    ctx: IContext,
    {
      getMapScreenshot,
      getMeta,
      genThumbnailLinks,
      imageIDs,
      genOriginalLink,
      getThumbnailAsData,
    }: {
      genOriginalLink: boolean;
      /** Pass true for all thumbnails, or can pass in a list of specific sizes */
      genThumbnailLinks: boolean | number[];
      getMapScreenshot: boolean;
      getMeta: boolean;
      getThumbnailAsData: boolean;
      imageIDs: string[];
    },
  ): Promise<IImageInfo[]> {
    const thumbSizes = genThumbnailLinks
      ? new Set(
          genThumbnailLinks === true
            ? Object.values(ThumbnailSizeDetails).map((param) => param.size)
            : genThumbnailLinks,
        )
      : null;

    const getReceiptImageURI = async (fileName: string): Promise<IImageInfo | null> => {
      // Skip thumbnail image keys. We'll get/derive those values when requested.
      if (fileName.includes(THUMBNAIL_FEATURE)) {
        return null;
      }

      const metadata = await Service.getMetadata(ctx, fileName, getMapScreenshot);
      if (!metadata || metadata.ContentType === "application/x-directory") {
        return null;
      }

      const item: IImageInfo = {
        fileID: fileName,
        type: getContentType(metadata.Metadata?.["original-content-type"] || metadata.ContentType),
        uploadDate: metadata.LastModified,
      };

      if (getMeta) {
        item.metadata = metadata.Metadata;
      }

      /*
       * Note: While it's possible to parallelize the s3 calls below, this creates so many
       * simultaneous calls to S3 that AWS often starts hanging up on our requests.
       */

      if (genOriginalLink) {
        item.URI = await Service.getSignedURI(ctx, {
          s3OperationName: "getObject",
          key: fileName,
          isMapScreenshot: getMapScreenshot,
        });
      }

      // Only try to get thumbnails if the original is valid (mostly keeps "not found" warnings out of the logs)
      if (metadata.ContentLength !== undefined && metadata.ContentLength > 0 && thumbSizes?.size) {
        for (const thumbSize of Object.values(ThumbnailSizeDetails)) {
          if (!thumbSizes.has(thumbSize.size)) {
            continue;
          }
          const thumbnailName = Service.getThumbnailPath(fileName, thumbSize.size);
          // Do a HEAD request to make sure this thumbnail exists. Doing this for all three
          // thumbnail images is still faster than the listObjects call for the directory path.
          const metatada = await Service.getMetadata(ctx, thumbnailName, getMapScreenshot);
          if (metatada) {
            item[thumbSize.key] = getThumbnailAsData
              ? await Service.getThumbnailFromS3(ctx, {
                  key: thumbnailName,
                  isMapScreenshot: getMapScreenshot,
                })
              : await Service.getSignedURI(ctx, {
                  s3OperationName: "getObject",
                  key: thumbnailName,
                  isMapScreenshot: getMapScreenshot,
                });
          }
        }
      }

      return item;
    };

    const allPromises = imageIDs.map((imageID) => getReceiptImageURI(imageID));
    const results = await Promise.all(allPromises);
    return results.filter((i) => !!i) as IImageInfo[];
  }

  private static async getMetadata(
    ctx: IContext,
    path: string,
    getMapScreenshot: boolean,
  ): Promise<S3.HeadObjectOutput | null> {
    ctx.logger.verbose("Getting receipt metadata.");
    const bucketName = Service.getBucketName(ctx, getMapScreenshot);

    const params: S3.HeadObjectRequest = { Bucket: bucketName!, Key: path };

    const s3: S3 = AWSUtils.createS3(ctx);
    try {
      return await s3.headObject(params).promise();
    } catch (err) {
      const error = err as AWSError;
      const message = `Failed to get metadata. ${error.code}`;
      const details = {
        params,
        error: err,
      };
      if (error.statusCode === 404) {
        ctx.logger.warn(message, details);
      } else {
        ctx.logger.error(message, details);
      }
      return null;
    }
  }

  private static async getSignedURI(
    ctx: IContext,
    {
      s3OperationName,
      key,
      contentType,
      isMapScreenshot,
    }: {
      key: string;
      s3OperationName: string;
      contentType?: string;
      isMapScreenshot?: boolean;
    },
  ): Promise<string> {
    const bucketName = Service.getBucketName(ctx, isMapScreenshot);

    const params: { Bucket: string; Expires: number; Key: string; ContentType?: string } = {
      Bucket: bucketName!,
      Key: key,
      Expires: 300,
    };
    if (contentType) params.ContentType = contentType;

    const s3 = AWSUtils.createS3(ctx);
    try {
      return await s3.getSignedUrl(s3OperationName, params);
    } catch (err) {
      ctx.logger.error("Failed to create signed URI.", {
        params,
        error: err,
      });
      throw err;
    }
  }

  private static async getThumbnailFromS3(
    ctx: IContext,
    {
      key,
      isMapScreenshot,
    }: {
      key: string;
      isMapScreenshot?: boolean;
    },
  ): Promise<string | undefined> {
    const bucketName = Service.getBucketName(ctx, isMapScreenshot);
    const params: S3.GetObjectRequest = { Bucket: bucketName, Key: key };

    const s3 = AWSUtils.createS3(ctx);
    try {
      const data = await s3.getObject(params).promise();

      ctx.logger.verbose("Got image from S3...", { params });

      if (data.Metadata?.imagetype !== "thumbnail") {
        return undefined;
      }

      // Thumbnails should all be PNG, but add a check just in case something got
      // tagged as something like application/octet-stream
      const contentType = data.Metadata.ContentType?.startsWith("image/")
        ? getContentType(data.Metadata.ContentType)
        : ContentType.png;

      return data.Body
        ? `data:${contentType};base64, ` + (data.Body as Buffer).toString("base64")
        : undefined;
    } catch (error) {
      ctx.logger.error("Failed to get image from S3", { params, error });
      throw error;
    }
  }

  public static async getDeletionURI(ctx: IContext, fileName: string): Promise<IImageInfo> {
    return {
      fileID: fileName,
      URI: await Service.getSignedURI(ctx, {
        s3OperationName: "deleteObject",
        key: fileName,
      }),
    };
  }

  public static async getUploadURI(
    ctx: IContext,
    input: { contentType: string; fileName: string; isMapScreenshot: boolean },
  ): Promise<IImageInfo> {
    const { fileName, isMapScreenshot, contentType } = input;
    return {
      fileID: fileName,
      URI: await Service.getSignedURI(ctx, {
        s3OperationName: "putObject",
        key: fileName,
        contentType,
        isMapScreenshot,
      }),
    };
  }

  public static async moveAllReceiptsToReceiptBin(
    ctx: IContext,
    input: MoveAllToBinRequestType,
  ): Promise<void> {
    const { orgID, userID, expenseID } = input;
    let imageURIs = await Service.getImageURIs(ctx, {
      orgID,
      userID,
      expenseID,
      genOriginalLink: false,
      genThumbnailLinks: false,
      getThumbnailAsData: false,
      getMeta: false,
      getMapScreenshot: false,
    });

    imageURIs = imageURIs.filter(({ fileID }) => !fileID.includes(MAPSCREENSHOT_FEATURE));

    if (!imageURIs) throw "Failed to get image URIs.";

    for (const image of imageURIs) {
      const bucketName = Service.getBucketName(ctx)!;

      const inputPath = (image as IImageInfo).fileID;
      const splitArray = (image as IImageInfo).fileID?.split("/");
      const targetPath = Service.getFilePrefix(orgID, userID, "") + splitArray.at(-1);
      await Service.copyFile(ctx, { bucketName, inputPath, targetPath });
      await Service.deleteFile(ctx, bucketName, inputPath);
    }
  }

  private static async copyFile(
    ctx: IContext,
    input: { bucketName: string; inputPath: string; targetPath: string },
  ): Promise<S3.CopyObjectOutput> {
    const { bucketName, inputPath, targetPath } = input;
    ctx.logger.verbose(`Copying ${inputPath} to ${targetPath}`);
    const s3 = AWSUtils.createS3(ctx);
    //
    const copyParams = {
      Bucket: bucketName,
      // TRAV-902: PDF names are user defined, so we need to encode them
      CopySource: bucketName + "/" + encodeURIComponent(inputPath),
      Key: targetPath,
    };
    try {
      return await s3.copyObject(copyParams).promise();
    } catch (err) {
      // @ts-expect-error this needs to be looked at
      if (err.statusCode != 404) {
        ctx.logger.error("Error occurred while copying the file to S3", { error: err });
      }
      throw err;
    }
  }

  private static async deleteFile(
    ctx: IContext,
    bucketName: string,
    inputPath: string,
  ): Promise<S3.DeleteObjectOutput> {
    ctx.logger.verbose(`Deleting ${inputPath}`);
    const s3 = AWSUtils.createS3(ctx);

    const deleteParams = {
      Bucket: bucketName,
      Key: inputPath,
    };

    try {
      return await s3.deleteObject(deleteParams).promise();
    } catch (err) {
      ctx.logger.error("Error occurred while deleting the file from S3", { error: err });
      throw err;
    }
  }

  public static async swapReceipts(
    ctx: IContext,
    input: { contentType: string; inputPath: string; targetPath: string },
  ): Promise<IImageInfo> {
    const { contentType, inputPath, targetPath } = input;
    const bucketName: string | undefined = Service.getBucketName(ctx) ?? "";
    await Service.copyFile(ctx, { bucketName, inputPath, targetPath });
    await Service.deleteFile(ctx, bucketName, inputPath);

    return {
      fileID: targetPath,
      URI: await Service.getSignedURI(ctx, {
        s3OperationName: "putObject",
        key: inputPath,
        contentType,
      }),
    };
  }

  public static async processReceiptAdd(
    ctx: IContext,
    {
      expenseID,
      formatType,
      hasAutogeneratedReceipt,
      orgID,
      userID,
    }: {
      expenseID: string;
      formatType: string;
      hasAutogeneratedReceipt: boolean;
      orgID: string;
      userID: string;
    },
  ): Promise<void> {
    ctx.logger.verbose("Processing receipt add event from S3");
    await Service.writeEvent(ctx, {
      eventType: "attach",
      orgID,
      expenseID,
      userID,
      formatType,
      hasAutogeneratedReceipt,
    });
  }

  public static async processReceiptRemove(
    ctx: IContext,

    {
      expenseID,
      hasAutogeneratedReceipt,
      orgID,
      srcKey,
      userID,
    }: {
      expenseID: string;
      hasAutogeneratedReceipt: boolean;
      orgID: string;
      srcKey: string;
      userID: string;
    },
  ): Promise<void> {
    const prefix = srcKey.slice(0, srcKey.lastIndexOf("/")) + "/";

    ctx.logger.verbose("Processing receipt remove event from S3, filename is:", { srcKey });
    const receiptsAttachedToExpense = await this.getImageS3Keys(ctx, { prefix });
    const areThereReceiptsInThisExpense = Boolean(receiptsAttachedToExpense?.length);

    await Service.writeEvent(ctx, {
      eventType: areThereReceiptsInThisExpense ? "detach" : "detachlast",
      orgID,
      expenseID,
      userID,
      hasAutogeneratedReceipt,
    });
  }

  private static async writeEvent(
    ctx: IContext,
    {
      eventType,
      formatType,
      hasAutogeneratedReceipt,
      expenseID,
      orgID,
      userID,
    }: {
      eventType: string;
      expenseID: string;
      orgID: string;
      userID: string;
      formatType?: string;
      hasAutogeneratedReceipt?: boolean;
    },
  ): Promise<void> {
    const event: IDBEventItem = {
      data: {
        expenseID,
        userID,
        formatType,
        hasAutogeneratedReceipt,
      },
      entityType: "receipt",
      eventType,
      key: orgID,
      timeStamp: Time.now(),
    };

    try {
      await getEventStore(ctx).writeEvent(event, ctx);
    } catch (e) {
      ctx.logger.error("Error in EventStore.writeEvent", { error: e });
    }
  }

  public static hasIllegalCharacters(string: string): boolean {
    const txt = string.replace(/\s/g, " ");
    return /%u\w{4}|%[A-Z]/.test(escape(txt));
  }

  static async getThumbnailURI(
    ctx: IContext,
    {
      userID,
      expenseID,
      getMapScreenshot,
      thumbnailSize,
      getThumbnailAsData,
      allowViewSR = false,
    }: {
      expenseID: string;
      getMapScreenshot: boolean;
      getThumbnailAsData: boolean;
      thumbnailSize: TThumbnailParameters;
      userID: string;
      allowViewSR?: boolean;
    },
  ): Promise<GetThumbnailURIResponse> {
    try {
      const receiptInfo = await Service.getImageURIs(ctx, {
        orgID: ctx.user.orgID,
        userID,
        expenseID,
        genOriginalLink: false,
        genThumbnailLinks: [thumbnailSize.size],
        getThumbnailAsData,
        getMeta: true,
        getMapScreenshot,
      });

      return {
        expenseID,
        thumbnailURI:
          Service.transformReceiptInfoToThumbnailURI({
            receiptInfo,
            thumbnailSize,
            allowViewSR,
            forThumbnails: true,
          }) ?? null,
      };
    } catch (error) {
      ctx.logger.error("Error getting thumbnail URI", {
        error: CIDError.exposeErrorProperties(error),
        userID,
        expenseID,
        getMapScreenshot,
        thumbnailSize,
        getThumbnailAsData,
        allowViewSR,
      });
      return { expenseID, thumbnailURI: null };
    }
  }

  static organizeSmartReceipts(
    imageInfo: IImageInfo[],
    allowViewSR = false,
    forThumbnails = false,
  ): IImageInfo[] {
    let imgInfos = imageInfo;

    const imagesWithoutSR = imgInfos.filter(
      (item) => !item.fileID?.includes(SMART_RECEIPT_FEATURE),
    );

    const sortedImages = imagesWithoutSR.sort((a, b) => {
      return new Date(b.uploadDate!).getTime() - new Date(a.uploadDate!).getTime();
    });

    if (allowViewSR) {
      const smartReceiptImageItem = imgInfos.filter((imageInfoItem) =>
        imageInfoItem.fileID?.includes(SMART_RECEIPT_FEATURE),
      );
      imgInfos = forThumbnails
        ? [...smartReceiptImageItem, ...sortedImages]
        : [...sortedImages, ...smartReceiptImageItem];
    } else {
      imgInfos = sortedImages;
    }

    return imgInfos;
  }

  static async getSmartReceiptFlagValue({
    ctx,
    toggle,
    orgID,
    userID,
  }: {
    ctx: IContext;
    toggle: keyof FeatureFlags;
    orgID?: string;
    userID?: string;
  }): Promise<boolean | undefined> {
    return (await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: orgID ?? ctx.user.orgID },
        user: { key: userID ?? ctx.user.ID },
      },
      toggle,
    )) as boolean;
  }

  static transformReceiptInfoToThumbnailURI({
    receiptInfo,
    thumbnailSize,
    allowViewSR = false,
    forThumbnails = false,
  }: {
    receiptInfo: IImageInfo[];
    thumbnailSize: TThumbnailParameters;
    allowViewSR?: boolean;
    forThumbnails?: boolean;
  }): string | null {
    const receipts = (receiptInfo ?? [])
      .map((item) => {
        return item?.[thumbnailSize.key]
          ? {
              thumbnailURI: item[thumbnailSize.key],
              uploadDate: item.uploadDate ? new Date(item.uploadDate).getTime() : 0,
              fileID: item.fileID,
            }
          : null;
      })
      .filter((item) => !!item)
      .sort((a, b) => {
        // the most recent one comes first
        return b!.uploadDate - a!.uploadDate;
      });

    if (allowViewSR !== true && forThumbnails !== true) {
      const smartReceiptImageItem = receipts.find((imageInfoItem) =>
        imageInfoItem?.fileID?.includes(SMART_RECEIPT_FEATURE),
      );

      const thumbnailURI = smartReceiptImageItem
        ? smartReceiptImageItem.thumbnailURI
        : receipts[0]?.thumbnailURI;
      return thumbnailURI ?? null;
    }

    return receipts[0]?.thumbnailURI ?? null;
  }

  /**
   * Deletes all of the receipts for the requested expense, or all of the unexpensed receipts for the user.
   *
   * @returns the number of receipts found/deleted
   */
  static async deleteRequestedReceipts(
    ctx: IContext,
    {
      orgID,
      userID,
      expenseID,
      mapScreenshot,
    }: {
      expenseID: string | undefined;
      mapScreenshot: boolean;
      orgID: string;
      userID: string;
    },
  ): Promise<number> {
    const path = Service.getFilePrefix(orgID, userID, expenseID);
    const imageIDs = await Service.getImageS3Keys(ctx, {
      prefix: path,
      getMapScreenshot: mapScreenshot,
      includeThumbnails: true,
    });
    if (imageIDs.length) {
      const bucketName = Service.getBucketName(ctx, mapScreenshot)!;
      for (const id of imageIDs) {
        await Service.deleteFile(ctx, bucketName, id);
      }
    }
    return imageIDs.length;
  }

  static async getMultiEntityUserOrgs(ctx: IContext): Promise<MultiEntityUserOrgs[]> {
    const request = Utils.getLambdaServiceRequest("users", 3, 0, "GET", "/v3.0/orgs", ctx);
    request.queryParams = { onlyids: true };
    return await request.send();
  }
}
