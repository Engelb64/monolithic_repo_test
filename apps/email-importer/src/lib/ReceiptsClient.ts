import { cloneDeep } from "lodash";

import type { DirectoryEntry } from "@core/center-sdk";
import { Utils, type IContext } from "@core/common";

import type { IAttachment } from "../types/local-types";
import S3 from "./S3";

type GetSubmissionURLInput = {
  contentType: string;
  env: string;
  fileName: string;
  orgID: string;
  userID: string;
};

type SaveToS3Input = {
  buffer: Buffer;
  contentType: string;
  env: string;
  orgID: string;
  path: string;
  userID: string;
  originalFormat?: string;
};

export default class ReceiptsClient {
  static async getSubmissionURL(
    ctx: IContext,
    { env, orgID, userID, fileName, contentType }: GetSubmissionURLInput,
  ): Promise<{ URI: string; fileID: string }> {
    if (!env) throw new Error("Missing env.");
    if (!userID) throw new Error("Missing userID.");
    if (!ctx) throw new Error("Missing ctx.");

    const myCTX = cloneDeep(ctx);
    myCTX.user.ID = userID;
    myCTX.user.orgID = orgID;

    const request = Utils.getLambdaServiceRequest(
      "receipts",
      3,
      0,
      "GET",
      "/v3.0/uploaduri",
      myCTX,
    );

    request.queryParams = {
      fileid: fileName,
      contenttype: contentType,
    };

    return await request.send();
  }

  static async saveToS3(
    ctx: IContext,
    { env, orgID, userID, path, contentType, originalFormat, buffer }: SaveToS3Input,
  ) {
    if (!env) throw new Error("Missing env.");
    if (!orgID) throw new Error("Missing orgID.");
    if (!userID) throw new Error("Missing userID.");
    if (!path) throw new Error("Missing path.");
    if (!contentType) throw new Error("Missing contentType.");
    if (!buffer) throw new Error("Missing buffer.");
    if (!ctx) throw new Error("Missing ctx.");

    const bucket = `cid-${env}-receipts-9915f5a4-f0c7-4fc6-885d-d6f48db6bb1e`;
    await S3.putObject(
      {
        Bucket: bucket,
        Key: path,
        Body: buffer,
        ContentType: contentType,
        Metadata: {
          originalFormat: originalFormat ?? contentType,
        },
      },
      ctx,
    );
  }

  static async upload(directoryEntry: DirectoryEntry, attachment: IAttachment, ctx: IContext) {
    try {
      const { URI, fileID } = await ReceiptsClient.getSubmissionURL(ctx, {
        env: directoryEntry.env,
        orgID: directoryEntry.orgID,
        userID: directoryEntry.userID,
        fileName: attachment.filename ?? "",
        contentType: attachment.contentType,
      });

      //Save the PDF in the receipt bin for the user.
      await ReceiptsClient.saveToS3(ctx, {
        env: directoryEntry.env,
        orgID: directoryEntry.orgID,
        userID: directoryEntry.userID,
        path: fileID,
        contentType: attachment.contentType,
        originalFormat: attachment.originalContentType,
        buffer: attachment.content,
      });

      ctx.logger.info("RECEIPT_IMPORT_SUCCESS", {
        environment: directoryEntry.env,
        fileName: attachment.filename,
        fileID,
        user: `${directoryEntry.emailAddress} (${directoryEntry.firstName} ${directoryEntry.lastName})`,
      });

      return URI;
    } catch (error) {
      ctx.logger.error("Failed to upload receipt.", { error });

      ctx.logger.info("RECEIPT_IMPORT_FAIL", {
        environment: directoryEntry.env,
        fileName: attachment.filename,
        reason: error,
        user: `${directoryEntry.emailAddress} (${directoryEntry.firstName} ${directoryEntry.lastName})`,
      });

      return null;
    }
  }
}
