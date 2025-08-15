import path from "path";
import stream from "stream";
import _ from "lodash";
import moment from "moment";
import ReadlineTransform from "readline-transform";
import Client from "ssh2-sftp-client";

import {
  AWSUtils,
  CIDError,
  Utils,
  type IContext,
  type IDependencies,
  type ILambdaContext,
  type IUser,
} from "@core/common";
import { MicroService } from "@core/service";

import { Organization } from "./Organization";

export type IComdataFile = {
  accessTime: number;
  group: number;
  modifyTime: number;
  name: string;
  owner: number;
  rights: {
    group: string;
    other: string;
    user: string;
  };
  size: number;
  type: string;
};

/** Expected format of the comdata-SFTP-access config object  */
export type TSFTPAccessConfig = {
  host: string;
  password: string;
  port: string;
  protocol: string;
  remotePath: string;
  username: string;
};

export type TSFTPConfig = TSFTPAccessConfig & { uploadOnSave: boolean };

// PDF statements will be moved to cid-creditstatements/pdf instead of cid-creditstatements/raw in S3
// Ex. pdf/CXAC0002.D.M-611.NA.200804.080420.PDF
function isPDF(name: string): boolean {
  return /^([A-Z0-9]+)\.[A-Z]+\.([A-Z0-9-]+)\.NA\.([0-9]+)\.([0-9]+)\.PDF/.test(name);
}

function isACxx(name: string): boolean {
  const parts = name.split(".");
  return Boolean(parts.length > 3 && parts[2] && parts[2]?.startsWith("AC000"));
}

function isAC29(name: string): boolean {
  const parts = name.split(".");
  return Boolean(parts.length > 3 && parts[2] && parts[2].startsWith("AC00029"));
}

function isXLS(name: string): boolean {
  return name.split(".").pop() === "xls";
}

export class Service extends MicroService {
  public static SFTPAccessFileName = "comdata-SFTP-access";
  public static SFTPConfig: TSFTPConfig;
  /** AG847 is the root account with Comdata - it contains information on all of Center organizations */
  public static SFTPCenterIDFileNames = [
    "AG847.Center ID_Cards per Account_",
    "AG847.Center ID_BillingSetup_",
    "AG847.Center ID_CreditTerms_",
  ];

  async invoke(event: Record<string, unknown>, lambdaContext: ILambdaContext) {
    const ctx = this.createCIDContext(lambdaContext);
    const requestID = Utils.newID();
    ctx.logger.set("requestid", requestID);
    ctx.requestID = requestID;
    ctx.logger.set({ requestid: ctx.requestID });
    ctx.params = this.params as IDependencies;
    ctx.user = {
      ID: "COMDATA_ASSET_FETCHER_SERVICE",
      loginID: "comdata-asset-fetcher-service@centerid.com",
    } as IUser;

    ctx.logger.verbose("Event received for CorPay asset fetcher", { event });

    const sftpConfig = await Service.getSFTPConfig(ctx);

    switch (event?.action) {
      case "downloadStatements": {
        return await Service.getFiles(ctx, sftpConfig);
      }
      case "verifyConnectivity": {
        return await Service.verifyConnectivity(ctx, sftpConfig);
      }
    }
    ctx.logger.info("Ignoring request for unrecognized event."), { event };
  }

  static async connectToSFTP(ctx: IContext, config: TSFTPConfig): Promise<Client> {
    const sftp = new Client();
    try {
      await sftp.connect(config);
    } catch (err) {
      const code = _.get(err, "code");
      if (code == "ERR_GENERIC_CLIENT") {
        const msg = _.get(err, "message");
        if (msg == "connect: Timed out while waiting for handshake after 2 attempts") {
          ctx.logger.warn("FTP timeout. Job should retry.", { error: err });
        }
      }

      ctx.logger.error("FTP connect failed", { error: err });

      return undefined;
    }

    return sftp;
  }

  /**
   * This is method can be used to check that the service and connection to the SFTP server works,
   * but without modifying any files that might be present. This makes it safer to use to test from
   * non-production environments without risk to production.
   *
   * The action itself only connects to the server and prints some basic information to the INFO log.
   */
  static async verifyConnectivity(ctx: IContext, config: TSFTPConfig): Promise<void> {
    const sftp = await Service.connectToSFTP(ctx, config);
    if (!sftp) {
      return;
    }

    ctx.logger.info("Confirming connectivity for CorPay SFTP server...");

    try {
      const stats = await sftp.stat("/");
      ctx.logger.info("Directory stats received from CorPay SFTP server root directory.", {
        stats,
      });

      const data: IComdataFile[] = await sftp.list("/");

      ctx.logger.info("Files data received from CorPay SFTP server.", { files: data });
    } finally {
      await sftp.end();
    }

    return;
  }

  static async getFiles(ctx: IContext, config: TSFTPConfig): Promise<void> {
    const sftp = await Service.connectToSFTP(ctx, config);
    if (!sftp) {
      return;
    }

    ctx.logger.info("Getting list of files on CorPay SFTP server...");

    try {
      const data: IComdataFile[] = await sftp.list("/");

      ctx.logger.info(
        `Files data received from CorPay SFTP server. Considering ${data.length} files`,
        data,
      );
      const s3 = AWSUtils.createS3(ctx);

      const uploadStream = (fileName: string, Bucket: string, Key: string) => {
        const writableStream = new stream.PassThrough();

        if (!isACxx(fileName)) {
          return {
            writeStream: writableStream,
            promise: s3.upload({ Bucket, Key, Body: writableStream }).promise(),
          };
        }

        const readByLine = new ReadlineTransform();
        const maskCardNumber = new stream.Transform({
          transform(chunk, encoding, callback) {
            let line = chunk.toString("utf8");
            if (line.startsWith("1001")) {
              line = `${line.slice(0, 199)}XXXXXXXXXXXX${line.slice(211)}`;
            }

            this.push(Buffer.from(`${line}\n`));
            callback();
          },
        });
        const readableStream = new stream.PassThrough();

        writableStream.pipe(readByLine).pipe(maskCardNumber).pipe(readableStream);

        return {
          writeStream: writableStream,
          promise: s3.upload({ Bucket, Key, Body: readableStream }).promise(),
        };
      };

      for (const file of data) {
        if (!this.hasEnoughTime(ctx)) {
          return; // just return is ok, it retries automatically every X minutes
        }

        if (file.type == "d") {
          continue; // ignore folders
        }
        const fileName = file.name;
        const remotePath = `/${fileName}`;
        let uploadKey = `raw/${fileName}`;

        if (isPDF(fileName)) {
          uploadKey = `pdf/${fileName}`;
        } else if (isXLS(fileName)) {
          uploadKey = `xls/${fileName}`;
        } else if (isAC29(fileName)) {
          uploadKey = `ac29/${fileName}`;
        }

        const { writeStream, promise } = uploadStream(
          fileName,
          // @ts-expect-error TS18048
          ctx.config.buckets.statements,
          uploadKey,
        );
        ctx.logger.info(`writing to stream ${uploadKey} on s3`);
        sftp.get(remotePath, writeStream);
        await promise
          .then(async () => {
            ctx.logger.info(
              `File ${fileName} successfully uploaded to S3 bucket cid-credit-statements`,
            );
            // move to workato only csv files
            if (
              Service.SFTPCenterIDFileNames.some(
                (item) => fileName.includes(item) && path.extname(fileName) === ".csv",
              )
            ) {
              await Service.moveFilesToWorkatoS3(fileName, uploadKey, ctx);
            }

            if (isPDF(fileName)) {
              try {
                await Service.copyPDFStatementToOrgDirectory(uploadKey, fileName, ctx);
              } catch {
                // Ignore this error. It's already logged and we want to try the next one
              }
            }

            await Service.copyACxToRemoteBucket(fileName, uploadKey, ctx);
          })
          .catch((err: unknown) => {
            ctx.logger.warn(`Failed to retrieve file ${remotePath} from SFTP server`, {
              error: err,
            });
          });
      }
    } finally {
      await sftp.end();
    }
  }

  private static async copyACxToRemoteBucket(
    fileName: string,
    filePath: string,
    ctx: IContext,
  ): Promise<void> {
    if (!isACxx(fileName)) {
      return;
    }

    const cfg = ctx.queryConfig && (await ctx.queryConfig("assets-fetcher").catch(() => null));

    if (!cfg?.remoteBucket) {
      return;
    }

    const sourceStatementPath = `${ctx.config?.buckets?.statements}/${filePath}`;
    const filename = filePath.split("/").pop() || "";
    const [, , acx, date] = filename.split(".");
    const year = date?.slice(4);
    const month = date?.slice(0, 2);
    const day = date?.slice(2, 4);
    const acType = acx?.slice(5);
    const destination = `ac${acType}/${year}/${month}/${day}/${filename}`;

    try {
      if (!ctx.params?.s3UtilsV2) {
        throw new Error("ctx.params.s3UtilsV2 should not be empty");
      }
      await ctx.params.s3UtilsV2.copyFile(sourceStatementPath, cfg.remoteBucket, destination);
    } catch (err) {
      ctx.logger.error(
        `Failed to copy ${filePath} to S3 location ${cfg.remoteBucket}/${destination}`,
        { error: err },
      );
    }

    return;
  }

  private static async copyPDFStatementToOrgDirectory(
    uploadKey: string,
    fileName: string,
    ctx: IContext,
  ): Promise<void> {
    ctx.logger.info(
      `PDF statement detected. Will copy ${fileName} to org specific S3 reports directory.`,
    );

    // @ts-expect-error TS18048
    const sourceStatementPath = `${ctx.config.buckets.statements}/${uploadKey}`;
    let date: string | undefined = "";
    let accountCode: string | undefined = "";
    const fileNameChunks: string[] = fileName.split(".");

    if (fileNameChunks.length > 4) {
      // Ex. PDFStatementArrived => ["CXAC0002", "D", "M-753", "NA", "200804", "080420", "PDF"]
      ({ 2: accountCode, 5: date } = fileNameChunks);

      if (_.isNil(accountCode)) {
        const error = new CIDError(`Invalid or missing accountCode: ${fileName}`);
        ctx.logger.error(error.message, { error });
        throw error;
      }
      if (_.isNil(date)) {
        const error = new CIDError(`Invalid or missing date: ${fileName}`);
        ctx.logger.error(error.message, { error });
        throw error;
      }

      // "02-26-2020" (MM-DD-YYYY) || "08-04-20" for PDF files
      date = [date.slice(0, 2), "-", date.slice(2, 4), "-", date.slice(4)].join("");

      ctx.logger.info(`Getting org by accountCode ${accountCode}`);
      const org = await Organization.getOrganizationByAccountCode(accountCode, ctx);
      if (_.isNil(org)) {
        ctx.logger.warn(`Invalid or missing org for accountCode ${accountCode}`);
        throw `Invalid or missing org for accountCode ${accountCode}`;
      }

      const orgID = org.ID;

      ctx.logger.info("Copying PDF statement to org specific directory...");
      // "08-04-20" to "08-04-2020" - https://momentjs.com/guides/#/warnings/js-date/
      const newfileName = String(moment(new Date(date)).format("MM-DD-YYYY"));
      const year = String(moment(newfileName).year());
      const destinationStatementPath = `private/${orgID}/statements/${year}/${newfileName}.pdf`;

      try {
        // @ts-expect-error TS18048
        await ctx.params.s3UtilsV2.copyFile(
          sourceStatementPath,
          // @ts-expect-error TS18048
          ctx.config.buckets.reports,
          destinationStatementPath,
          "application/pdf",
        );
        ctx.logger.info(
          `File ${fileName} successfully copied to org specific S3 location reports/${destinationStatementPath}`,
        );
        // @ts-expect-error TS2322
        return null;
      } catch (err) {
        ctx.logger.error(
          `Failed to copy ${fileName} to S3 location reports/${destinationStatementPath} for org ${orgID}`,
          { error: err },
        );
        throw err;
      }
    } else {
      ctx.logger.warn(`ignoring file with unrecognized name format ${fileName}`);
      // @ts-expect-error TS2322
      return null;
    }
  }

  private static async moveFilesToWorkatoS3(
    originalFileName: string,
    uploadKey: string,
    ctx: IContext,
  ): Promise<void> {
    const workatoDirName = "workato";
    const s3 = AWSUtils.createS3(ctx);

    ctx.logger.info("Start moving files to workato S3", { originalFileName });

    const extension = path.extname(originalFileName);
    const fileNameWithTimestamp = originalFileName.replace(
      String(extension),
      `-${moment(new Date()).format("YYYY-MM-DD")}${extension}`,
    );
    await s3
      .copyObject({
        // @ts-expect-error TS18048
        Bucket: ctx.config.buckets.comdataVerification,
        // @ts-expect-error TS18048
        CopySource: `${ctx.config.buckets.statements}/${uploadKey}`,
        Key: `${workatoDirName}/${fileNameWithTimestamp}`,
      })
      .promise();
  }

  private static getSFTPConfig = async (ctx: IContext) => {
    // use cached value if available
    if (!Service.SFTPConfig) {
      const sftpConfig = await ctx.queryConfig!<TSFTPAccessConfig>(Service.SFTPAccessFileName);
      if (!sftpConfig) {
        throw new Error(`Could not load ${Service.SFTPAccessFileName} config!`);
      }

      Service.SFTPConfig = {
        ...sftpConfig,
        uploadOnSave: false,
      };
    }

    return Service.SFTPConfig;
  };

  // if lambda does not have enough time to correctly process the file (download and then copy to secondary destination)
  // we can endup with file been downloaded to its primary destination but not copied to secondary
  // like with PDF files not getting copied to reports/statements
  private static hasEnoughTime = (ctx: IContext): boolean => {
    const gap = 5000; // 5 seconds should be enough to finish copying a single file
    if (
      ctx.lambdaContext?.getRemainingTimeInMillis &&
      ctx.lambdaContext.getRemainingTimeInMillis() <= gap
    ) {
      return false;
    }

    // default to true if we don't have access to getRemainingTimeInMillis() for whatever reason
    return true;
  };
}
