import { promisify } from "util";
import type * as AWS from "aws-sdk";
import Parser from "csv-parse";
import { decode, encode } from "iconv-lite";
import * as _ from "lodash";

import { FieldUIType, type IField } from "@core/center-sdk";
import { Utils, type IContext, type IDependencies, type Lambda } from "@core/common";
import { MicroService } from "@core/service";

import packageJSON from "../package.json";
import { API } from "./api";
import { CostCenters } from "./ImportCostCenters";
import { CustomListItems } from "./ImportCustomListItems";
import { ImportMappingRules } from "./ImportMappingRules";
import { UsersImport } from "./ImportUsers";
import {
  DEFAULT_ROW_LOOKUP,
  SftpDirectories,
  SftpFileStatus,
  SftpFileType,
  SftpImportTypes,
  TEMPLATE_NAME,
  type ExtendedS3Event,
  type S3Object,
} from "./interfaces";
import { MongoSftp } from "./MongoSftp";
import {
  formatString,
  getCleanName,
  getDeactivateFlagFromFileName,
  getExtension,
  getImportLogicType,
  removeExtension,
} from "./utils";

const SET = "set:";
export const COPY = "_copy";
export const ERROR = ".error";
export const FILEPART = "filepart";
export const INTERNAL_VERIFY = "internal_verify";

const delegateRegexp = /delegate-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gm;
const parser = promisify(Parser.bind(Parser));

const notExistErr = "The specified key does not exist";

type ImportFunc = {
  verify: (obj: {
    ctx: IContext;
    eventTime: string;
    orgID: string;
    bucketName?: string;
    fileName?: string;
  }) => Promise<unknown>;
};

const importFactory = {
  [SftpImportTypes.CUSTOM_LIST]: {
    verify: ({
      ctx,
      fileName,
      bucketName,
      orgID,
      fieldID,
      eventTime,
      deactivateExistingItems,
    }: {
      bucketName: string;
      ctx: IContext;
      deactivateExistingItems: boolean;
      eventTime: string;
      fieldID: string;
      fileName: string;
      orgID: string;
    }) => {
      return CustomListItems.verifyListItemsFile({
        ctx,
        fileName,
        bucket: bucketName,
        orgID,
        fieldID,
        eventTime,
        deactivateExistingItems,
      });
    },
  },
  [SftpImportTypes.USERS]: {
    verify: ({
      ctx,
      fileName,
      bucketName,
      orgID,
      eventTime,
    }: {
      bucketName: string;
      ctx: IContext;
      eventTime: string;
      fileName: string;
      orgID: string;
    }) => {
      return UsersImport.verify({
        ctx,
        fileName,
        bucket: bucketName,
        orgID,
        eventTime,
      });
    },
  },
  [SftpImportTypes.COST_CENTERS]: {
    verify: ({
      ctx,
      fileName,
      bucketName,
      orgID,
      eventTime,
    }: {
      bucketName: string;
      ctx: IContext;
      eventTime: string;
      fileName: string;
      orgID: string;
    }) => {
      return CostCenters.verify({
        ctx,
        fileName,
        bucket: bucketName,
        orgID,
        eventTime,
      });
    },
  },
  [SftpImportTypes.MAPPING_RULES]: {
    verify: ({
      ctx,
      fileName,
      bucketName,
      orgID,
      ruleID,
      eventTime,
      deactivateExistingItems,
    }: {
      bucketName: string;
      ctx: IContext;
      deactivateExistingItems: boolean;
      eventTime: string;
      fileName: string;
      orgID: string;
      ruleID: string;
    }) => {
      return ImportMappingRules.verify({
        ctx,
        fileName,
        bucket: bucketName,
        orgID,
        ruleID,
        eventTime,
        deactivateExistingItems,
      });
    },
  },
};

export class Service extends MicroService {
  params: IDependencies;

  constructor(params: IDependencies) {
    super(packageJSON);
    this.params = params;
  }

  async invoke(event: ExtendedS3Event, lambdaContext: Lambda.ILambdaContext) {
    // example how we can move file to processed folder
    const ctx = this.createCIDContext(lambdaContext);
    const [record] = event.Records;

    const s3Object = record?.s3;

    if (record?.eventName === "ObjectCreated:Copy") {
      ctx.logger.info("Ignore copy operation:", s3Object?.object.key);
      return;
    }

    try {
      if (s3Object?.object.key.includes(FILEPART)) {
        s3Object.object.key = s3Object.object.key.replace(`.${FILEPART}`, "");
      }
      let orgIDFromKey: string | undefined = "";
      let keyName: string | undefined = "";
      const { object } = s3Object || {};
      const { key } = object || {};

      if (key) {
        const [orgIDFrom, ...rest] = key.replace("list-field/", "").split("/");

        if (key.includes("list-field/") && key.includes("error.csv")) {
          ctx.logger.info("Skip list field error processing:", s3Object?.object.key);
          return;
        }

        orgIDFromKey = orgIDFrom;
        [keyName] = rest;
      }
      const orgID = orgIDFromKey?.replace("import-", "") || "";

      ctx.logger.info(`Start processing SFTP file orgID ${orgID}:`, s3Object?.object.key);

      if (
        delegateRegexp.test(s3Object?.object?.key || "") ||
        s3Object?.object.key.includes(COPY) ||
        s3Object?.object.key.includes(TEMPLATE_NAME) ||
        s3Object?.object.key.includes(INTERNAL_VERIFY) ||
        s3Object?.object.key.includes("errored-rows.csv") ||
        keyName === SftpDirectories.PROCESSED ||
        keyName === SftpDirectories.FAILED ||
        keyName === SftpDirectories.TEMPLATES ||
        !keyName
      ) {
        ctx.logger.info("Ignore import for file name:", s3Object?.object.key);
        return;
      }

      await this.createUserToggles(orgID, ctx);

      const fileName = getCleanName(keyName);

      const customFields: IField[] = await API.getCustomFields(orgID, ctx);

      const trimmedFileName = formatString(fileName).trim().toLocaleLowerCase();

      ctx.logger.info(`Formatted incoming file name orgID: ${orgID}:`, trimmedFileName);

      let foundCustomListValue: IField | undefined;
      const foundCustomFields = customFields.filter(
        (row) =>
          (row.name.trim().toLocaleLowerCase() === trimmedFileName ||
            trimmedFileName.includes(row.ID)) &&
          row.uiType.includes(FieldUIType.list) &&
          !row.isDeleted,
      );
      if (foundCustomFields.length === 1) {
        [foundCustomListValue] = foundCustomFields;
      }

      ctx.logger.info(`Found custom list value orgID: ${orgID}:`, foundCustomListValue);

      const foundDefaultValue = DEFAULT_ROW_LOOKUP.find((row) => {
        return (
          row.name.trim().toLocaleLowerCase() === trimmedFileName ||
          row.ID.find((id) => id.trim().toLocaleLowerCase() === trimmedFileName)
        );
      });

      ctx.logger.info(`Found default value orgID: ${orgID}:`, foundDefaultValue);

      if (foundCustomListValue) {
        const parseData: unknown = await this.getParseData(ctx, s3Object, {
          retryCount: 0,
        });
        if (parseData instanceof Error) {
          if (!parseData?.message?.includes(notExistErr)) {
            await this.handleInvalidFile(s3Object, record?.eventTime || "", ctx);
          }
          ctx.logger.error(parseData?.message);
          return;
        }
        const isMappingRulesColumnsMatchesFieldID = this.getIsMappingRulesColumnsMatchesFieldID(
          parseData,
          ctx,
          customFields,
        );

        const isMappingRules = this.getIsMappingRules(parseData, ctx);

        if (isMappingRulesColumnsMatchesFieldID) {
          ctx.logger.info("Invoke get file with matches mapping rules by field ID");
          return;
        }
        await (isMappingRules
          ? this.handleMappingRules({
              s3Object,
              mappingRuleField: foundCustomListValue,
              eventTime: record?.eventTime || "",
              ctx,
            })
          : this.handleCustomListImport({
              s3Object,
              customListValue: foundCustomListValue,
              eventTime: record?.eventTime || "",
              ctx,
            }));
      } else if (foundDefaultValue) {
        await this.handleDefaultImport({
          s3Object,
          importValue: foundDefaultValue,
          eventTime: record?.eventTime || "",
          ctx,
        });
      } else {
        await this.handleInvalidFile(s3Object, record?.eventTime || "", ctx);
      }
    } catch (error) {
      ctx.logger.error(`ERROR sftp invoke for object ${s3Object?.object.key}`, error);
      await this.handleInvalidFile(s3Object, record?.eventTime || "", ctx);
    }
  }

  getIsMappingRules(parseData: unknown, ctx: IContext): boolean {
    try {
      return !!parseData?.[0]?.find((item: string) => _.toLower(item).trim().startsWith(SET));
    } catch (e) {
      ctx.logger.warn("Error get is mapping rules file", e);
      return false;
    }
  }

  getIsMappingRulesColumnsMatchesFieldID(
    parseData: unknown,
    ctx: IContext,
    customFields: IField[],
  ): boolean {
    try {
      return !!parseData?.[0]?.find(
        (item: string) => !!customFields.some((field) => field.property === item),
      );
    } catch (e) {
      ctx.logger.warn("Error check matching mapping rules column name", e);
      return false;
    }
  }

  async getParseData(
    ctx: IContext,
    s3Object: S3Object | undefined,
    additionalParams: { retryCount: number; escape?: string },
  ): Promise<unknown> {
    const { retryCount, ...rest } = additionalParams;
    try {
      if (!ctx.params?.s3UtilsV2) {
        throw new Error("ctx.params.s3UtilsV2 should not be empty");
      }

      const bucket = s3Object?.bucket.name;

      const fileData: { Body: Buffer } = (await Utils.retry(
        async () =>
          await ctx.params!.s3UtilsV2!.readFile(
            bucket || "",
            formatString(s3Object?.object?.key || ""),
          ),
        () => true,
        3,
      )) as { Body: Buffer };
      // @ts-expect-error TS18048
      return await parser(encode(decode(fileData.Body, "utf8", { stripBOM: true }), "utf8"), {
        trim: true,
        relax: true,
        relax_column_count: true,
        delimiter: ",",
        skip_empty_lines: true,
        ...rest,
      });
    } catch (e) {
      let errMessage = "Failed parsing file";
      ctx.logger.error("Error parse file from S3", {
        error: e,
        bucketName: s3Object?.bucket.name,
        s3: s3Object,
      });

      if (e instanceof Error && e.message.includes(notExistErr)) {
        errMessage = e.message;
      }

      if (
        typeof e === "object" &&
        e !== null &&
        "code" in e &&
        e.code === "CSV_NON_TRIMABLE_CHAR_AFTER_CLOSING_QUOTE" &&
        !retryCount
      ) {
        ctx.logger.warn("Retry attempt to parse file with additional params");
        return await this.getParseData(ctx, s3Object, { escape: "\\", retryCount: 1 });
      }

      return new Error(errMessage);
    }
  }

  async handleCustomListImport({
    customListValue,
    ctx,
    eventTime,
    s3Object,
  }: {
    ctx: IContext;
    customListValue: IField;
    eventTime: string;
    s3Object: S3Object | undefined;
  }) {
    const splittedKey = s3Object?.object.key.split("/");
    const orgID = splittedKey?.[0] || "";
    const keyName = splittedKey?.[1] || "";

    const ext = getExtension(keyName);
    if (!["csv", "txt"].includes(ext)) {
      return await this.handleInvalidFile(s3Object, eventTime, ctx);
    }
    const newFileName = formatString(keyName.replace(`.${ext}`, `-${eventTime}.${ext}`));

    const fileName = new URLSearchParams(`name=${s3Object?.object.key}`).get("name");
    const deactivateExistingItems = getDeactivateFlagFromFileName(ctx, fileName!);
    ctx.logger.info(
      `Start handling custom import with deactivateExistingItems ${deactivateExistingItems} for orgID: ${orgID}`,
      newFileName,
    );

    try {
      const urlFileName: string =
        new URLSearchParams(`name=${s3Object?.object.key}`).get("name") || "";

      const s3BucketName = s3Object?.bucket.name;
      const importService = importFactory[SftpImportTypes.CUSTOM_LIST];
      await importService.verify({
        ctx,
        fileName: urlFileName,
        bucketName: s3BucketName || "",
        orgID,
        fieldID: customListValue.ID,
        eventTime,
        deactivateExistingItems,
      });
    } catch (err) {
      ctx.logger.error("Failed to handle custom list import", err);
      const dest = [orgID, SftpDirectories.FAILED, newFileName].join("/");
      await Promise.all([
        Service.replaceS3File({
          bucket: s3Object?.bucket.name || "",
          source: s3Object?.object.key,
          destination: dest,
          ctx,
        }),
        new MongoSftp(ctx).create(
          {
            date: eventTime,
            fileName: newFileName,
            hasError: false,
            errorFilePath: null,
            originalFilePath: dest,
            status: SftpFileStatus.ERROR,
            type: SftpFileType.CUSTOM,
            importLogicType: getImportLogicType(keyName),
          },
          orgID,
        ),
      ]);
      throw err;
    }
  }

  async handleDefaultImport({
    s3Object,
    importValue,
    eventTime,
    ctx,
  }: {
    ctx: IContext;
    eventTime: string;
    importValue: { name: string };
    s3Object: S3Object | undefined;
  }) {
    const splittedKey = s3Object?.object.key.split("/");
    const orgID = splittedKey?.[0] || "";
    const keyName = splittedKey?.[1] || "";
    const ext = getExtension(keyName);

    ctx.logger.info(`Start handling default import for orgID: ${orgID}`, keyName);

    if (orgID.startsWith("delegate-") || orgID.startsWith("import-")) {
      return;
    }

    const isValidName = await Service.isValidFileName(keyName, orgID, ctx);

    if (!isValidName) {
      ctx.logger.warn(`Not valid name in default import orgID = ${orgID}`, keyName);
      return;
    }

    const importService: ImportFunc = importFactory[importValue.name] as ImportFunc;

    if (!importService) {
      ctx.logger.warn(`${importValue.name} does not exist in import factory`);
      await Service.replaceS3File({
        bucket: s3Object?.bucket.name || "",
        source: s3Object?.object.key,
        destination: [
          orgID,
          SftpDirectories.FAILED,
          keyName.replace(`.${ext}`, `-${eventTime}.${ext}`),
        ].join("/"),
        ctx,
      });

      await this.handleInvalidFile(s3Object, eventTime, ctx);
      return;
    }

    const fileName = new URLSearchParams(`name=${s3Object?.object.key}`).get("name");

    await importService.verify({
      ctx,
      fileName: fileName || "",
      bucketName: s3Object?.bucket.name,
      orgID,
      eventTime,
    });
  }

  static async isValidFileName(keyName: string, orgID: string, ctx: IContext): Promise<boolean> {
    // find in root file with same name if fileName contains error

    const s3: AWS.S3 = new ctx.params!.S3!({ region: ctx?.config?.region }) as AWS.S3;

    const config = await API.getSFTPConfig(ctx);

    const orgFiles = await API.getOrgFiles({ s3, Bucket: config.serverUrl, orgID });

    if (keyName.includes(".error")) {
      const pendingImportFileExist = await Service.findPendingFile({
        orgID,
        fileName: keyName,
        ctx,
        searchParam: ".error",
        orgFiles,
      });

      if (pendingImportFileExist) {
        ctx.logger.info("Pending error file found", pendingImportFileExist);
        return false;
      }
    }

    if (keyName.includes(".validation-error")) {
      const pendingImportFileExist = await Service.findPendingFile({
        orgID,
        fileName: keyName,
        ctx,
        searchParam: ".validation-error",
        orgFiles,
      });

      if (pendingImportFileExist) {
        ctx.logger.info("Pending validation error file found", pendingImportFileExist);
        return false;
      }
    }

    if (keyName.includes(".approver-error")) {
      const pendingImportFileExist = await Service.findPendingFile({
        orgID,
        fileName: keyName,
        ctx,
        searchParam: ".approver-error",
        orgFiles,
      });
      if (pendingImportFileExist) {
        ctx.logger.info("Pending approver error file found", pendingImportFileExist);
        return false;
      }
    }

    if (keyName.includes(".order-card-error")) {
      const pendingImportFileExist = await Service.findPendingFile({
        orgID,
        fileName: keyName,
        ctx,
        searchParam: ".order-card-error",
        orgFiles,
      });

      if (pendingImportFileExist) {
        ctx.logger.info("Pending order card error file found", pendingImportFileExist);
        return false;
      }
    }

    if (keyName.includes(".cards-error")) {
      const pendingImportFileExist = await Service.findPendingFile({
        orgID,
        fileName: keyName,
        ctx,
        searchParam: ".cards-error",
        orgFiles,
      });

      if (pendingImportFileExist) {
        ctx.logger.info("Pending cards error file found", pendingImportFileExist);
        return false;
      }
    }

    if (keyName.includes(".errored-rows")) {
      const pendingImportFileExist = await Service.findPendingFile({
        orgID,
        fileName: keyName,
        ctx,
        searchParam: ".errored-rows",
        orgFiles,
      });

      if (pendingImportFileExist) {
        ctx.logger.info("Pending errored-rows file found", pendingImportFileExist);
        return false;
      }
    }
    return true;
  }

  async handleMappingRules({
    s3Object,
    mappingRuleField,
    eventTime,
    ctx,
  }: {
    ctx: IContext;
    eventTime: string;
    mappingRuleField: IField;
    s3Object: S3Object | undefined;
  }) {
    const splittedKey = s3Object?.object.key.split("/");
    const orgID = splittedKey?.[0] || "";
    const keyName = splittedKey?.[1] || "";
    const ext = getExtension(keyName);

    ctx.logger.info(`Start handling mapping rules import for orgID: ${orgID}`, keyName);

    if (keyName.includes(".csv.errored-rows")) {
      const pendingImportFileExist = await Service.findPendingFile({
        orgID,
        fileName: keyName,
        ctx,
        searchParam: ".csv.errored-rows",
      });

      if (pendingImportFileExist) {
        ctx.logger.info("Pending import file exist", pendingImportFileExist);
        return;
      }
    }

    const importService = importFactory[SftpImportTypes.MAPPING_RULES];
    const fileName = new URLSearchParams(`name=${s3Object?.object.key}`).get("name") || "";
    const bucketName = s3Object?.bucket.name;
    const deactivateExistingItems = getDeactivateFlagFromFileName(ctx, fileName);
    try {
      if (!s3Object?.object.key.includes(ERROR)) {
        await Service.copyS3File({
          bucket: s3Object?.bucket.name || "",
          source: s3Object?.object.key || "",
          destination: s3Object?.object.key || "",
          ctx,
        });
      }
      await importService.verify({
        ctx,
        fileName,
        bucketName: bucketName || "",
        orgID,
        ruleID: mappingRuleField.mappingRuleID || "",
        eventTime,
        deactivateExistingItems,
      });
    } catch (err) {
      ctx.logger.warn("No mappingRuleField in handleMappingRules", err);

      const s3: AWS.S3 = new ctx.params!.S3!({ region: ctx.config.region }) as AWS.S3;
      const dest = [
        orgID,
        SftpDirectories.FAILED,
        keyName.replace(`.${ext}`, `-${eventTime}.${ext}`),
      ].join("/");
      const copyFileName = formatString(
        (s3Object?.object.key || "").replace(`.${ext}`, `${COPY}.${ext}`),
      );

      await Service.replaceS3File({
        bucket: s3Object?.bucket.name || "",
        source: s3Object?.object.key,
        destination: dest,
        ctx,
      });

      const copyFileExists: boolean = await ctx.params!.s3UtilsV2!.fileExists(
        bucketName || "",
        copyFileName,
      );

      if (copyFileExists) {
        await s3
          .deleteObject({
            Bucket: bucketName || "",
            Key: copyFileName,
          })
          .promise();
      }
      return await new MongoSftp(ctx).create(
        {
          date: eventTime,
          fileName: keyName.replace(`.${ext}`, `-${eventTime}.${ext}`),
          hasError: false,
          errorFilePath: null,
          originalFilePath: dest,
          status: SftpFileStatus.ERROR,
          type: SftpFileType.CUSTOM,
          importLogicType: getImportLogicType(keyName),
        },
        orgID,
      );
    }
  }

  async handleInvalidFile(s3Object: S3Object | undefined, eventTime: string, ctx: IContext) {
    // we couldn`t match this file
    // move file to failed folder
    const splittedKey = s3Object?.object.key.replace("list-field/", "").split("/");
    const orgID = splittedKey?.[0] || "";
    const keyName = splittedKey?.[1] || "";
    const formattedName = formatString(keyName);
    const ctxClone = _.clone(ctx);

    if (ctxClone.user) {
      ctxClone.user.orgID = orgID;
    } else {
      ctx.logger.error("No ctx user");
    }

    ctx.logger.info(`Handling invalid import for orgID: ${orgID}`, formattedName);

    const ext = getExtension(formattedName);

    try {
      const fileName = formattedName.replace(`.${ext}`, `-${eventTime}.${ext}`);
      await new MongoSftp(ctxClone).create(
        {
          date: eventTime,
          fileName,
          hasError: false,
          errorFilePath: null,
          originalFilePath: [orgID, SftpDirectories.FAILED, fileName].join("/"),
          status: SftpFileStatus.UNKNOWN_TYPE,
          type: SftpFileType.UNKNOWN,
          importLogicType: getImportLogicType(keyName),
        },
        orgID,
      );
    } catch (err) {
      ctx.logger.error("Create failed item err", err);
    }

    try {
      await Service.replaceS3File({
        bucket: s3Object?.bucket.name || "",
        source: formatString(s3Object?.object.key || ""),
        destination: [
          orgID,
          SftpDirectories.FAILED,
          formattedName.replace(`.${ext}`, `-${eventTime}.${ext}`),
        ].join("/"),
        ctx,
      });
    } catch (err) {
      ctx.logger.error("Replace to FAILED folder err", { err, formattedName, s3Object });
    }
  }

  static async copyS3File({
    bucket,
    source,
    destination,
    ctx,
  }: {
    bucket: string;
    ctx: IContext;
    destination: string;
    source: string;
  }) {
    const s3: AWS.S3 = new ctx.params!.S3!({ region: ctx.config.region }) as AWS.S3;

    const ext = getExtension(destination);
    const fileName = formatString(destination.replace(`.${ext}`, `${COPY}.${ext}`));

    await s3
      .copyObject({
        Bucket: bucket,
        CopySource: `${bucket}/${source}`,
        Key: fileName,
      })
      .promise();
  }

  static async deleteS3File(bucket: string, source: string, ctx: IContext) {
    const s3: AWS.S3 = new ctx.params!.S3!({ region: ctx.config.region }) as AWS.S3;
    await s3
      .deleteObject({
        Bucket: bucket,
        Key: source,
      })
      .promise();
  }

  static async replaceS3File({
    bucket,
    source,
    destination,
    ctx,
    eventTime,
  }: {
    bucket: string;
    ctx: IContext;
    destination: string;
    eventTime?: string;
    source?: string;
  }) {
    const s3: AWS.S3 = new ctx.params!.S3!({ region: ctx.config.region }) as AWS.S3;
    let fileName = destination;

    if (eventTime && !fileName.includes(eventTime)) {
      const ext = getExtension(fileName);
      fileName = formatString(fileName.replace(`.${ext}`, `-${eventTime}.${ext}`));
    }

    await s3
      .copyObject({
        Bucket: bucket,
        CopySource: `${bucket}/${source}`,
        Key: fileName,
      })
      .promise();

    return await s3
      .deleteObject({
        Bucket: bucket || "",
        Key: source || "",
      })
      .promise();
  }

  static async findPendingFile({
    orgID,
    fileName,
    ctx,
    searchParam = ".error",
    orgFiles,
  }: {
    ctx: IContext;
    fileName: string;
    orgID: string;
    orgFiles?: AWS.S3.ObjectList;
    searchParam?: string;
  }) {
    let files: AWS.S3.ObjectList = [];
    if (orgFiles) {
      files = orgFiles;
    } else {
      const s3: AWS.S3 = new ctx.params!.S3!({ region: ctx.config.region }) as AWS.S3;

      const config = await API.getSFTPConfig(ctx);

      files = (await API.getOrgFiles({ s3, Bucket: config.serverUrl, orgID })) as AWS.S3.ObjectList;
    }

    const nameWithoutExtension = removeExtension(`${orgID}/${fileName.replace(searchParam, "")}`);

    return files.find((item) => removeExtension(item.Key || "") === nameWithoutExtension);
  }

  static async findPendingErrorFile({
    orgID,
    fileName,
    ctx,
    prefix = ERROR,
  }: {
    ctx: IContext;
    fileName: string;
    orgID: string;
    prefix?: string;
  }) {
    const s3: AWS.S3 = new ctx.params!.S3!({ region: ctx?.config.region }) as AWS.S3;

    const config = await API.getSFTPConfig(ctx);

    const orgFiles = await API.getOrgFiles({ s3, Bucket: config.serverUrl, orgID });
    const nameWithoutExtension = removeExtension(`${orgID}/${fileName}`);
    return orgFiles
      .filter((item) => item.Key!.includes(`${prefix}.`))
      .find((el) => removeExtension(el.Key!.replace(prefix, "")) === nameWithoutExtension);
  }

  static async removeValidationErrorFile({
    bucket,
    fileName,
    ctx,
    suffix = "validation-error",
  }: {
    bucket: string;
    ctx: IContext;
    fileName: string;
    suffix?: string;
  }) {
    const s3: AWS.S3 = new ctx.params!.S3!({ region: ctx.config.region }) as AWS.S3;
    const [orgID, keyName = ""] = fileName.split("/");
    const ext = getExtension(keyName);
    const newFileName = formatString(keyName.replace(`.${ext}`, `.${suffix}.csv`));

    const errorFileExists: boolean = await ctx.params!.s3UtilsV2!.fileExists(
      bucket,
      `${orgID}/${newFileName}`,
    );

    if (errorFileExists) {
      await s3
        .deleteObject({
          Bucket: bucket,
          Key: `${orgID}/${newFileName}`,
        })
        .promise();
    }
    return;
  }

  async removeExpiredFiles(expiredDays = 90, lambdaContext: Lambda.ILambdaContext) {
    if (!Number.isNaN(expiredDays)) {
      const ctx = this.createCIDContext(lambdaContext);
      const mongo = new MongoSftp(ctx);
      await mongo.deleteByExpireDays(expiredDays);
    }
  }
}
