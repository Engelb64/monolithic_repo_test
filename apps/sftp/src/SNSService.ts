import { CIDError, Utils, type IContext } from "@core/common";
import { MicroService } from "@core/service";

import { CostCenters } from "./ImportCostCenters";
import { CustomListItems } from "./ImportCustomListItems";
import { ImportMappingRules } from "./ImportMappingRules";
import { UsersImport } from "./ImportUsers";
import { SftpDirectories, SftpFileStatus, SftpFileType, SftpImportEvents } from "./interfaces";
import { MongoSftp } from "./MongoSftp";
import { COPY, INTERNAL_VERIFY, Service } from "./service";
import { formatString, getExtension, getImportLogicType } from "./utils";

const ERROR_ROWS = ".csv.errored-rows";

export class SNSService extends MicroService {
  params: any;

  constructor(packageJSON: any, params?: any) {
    super(packageJSON);
    this.params = params;
  }

  async invoke(event, lambdaContext) {
    const ctx: IContext = this.createCIDContext(lambdaContext);
    const SNS = event.Records[0].Sns;

    if (!SNS.TopicArn.includes("eventbus-sftp-event")) return;

    const messageID = SNS.MessageId;
    if (messageID) {
      ctx.logger.set("requestid", messageID);
    } else {
      ctx.logger.set("requestid", Utils.newID());
    }
    const eventObject = JSON.parse(SNS.Message);
    const orgID = eventObject.key;

    ctx.requestID = messageID;
    ctx.params = this.params;
    ctx.user = {
      ID: "SFTP_SERVICE",
      loginID: "sftp-service@centerid.com",
      orgID,
    } as any;

    const requestMeta = this.getRequestMeta(event);
    ctx.logger.set({ requestmeta: requestMeta });
    ctx.calledBy = requestMeta.calledBy;
    switch (eventObject.action) {
      case SftpImportEvents.IMPORT_CUSTOM_LIST: {
        try {
          ctx.logger.info(`Handle sns event ${SftpImportEvents.IMPORT_CUSTOM_LIST}`, eventObject);
          return await CustomListItems.importListItems({
            ctx,
            fileName: eventObject.fileName,
            fieldID: eventObject.fieldID,

            orgID,
            bucket: eventObject.bucket,
            eventTime: eventObject.eventTime,

            importListItemsWithVisibilityRules: eventObject.importListItemsWithVisibilityRules,
            deactivateExistingItems: eventObject.deactivateExistingItems,
          });
        } catch (err) {
          ctx.logger.error(`Sns event ${SftpImportEvents.IMPORT_CUSTOM_LIST} failed`, err);
          return;
        }
      }
      case SftpImportEvents.IMPORT_CUSTOM_LIST_COMPLETED: {
        try {
          const ext = getExtension(eventObject.fileName);
          const [_, fileName] = eventObject.fileName.split("/");
          const newFileName = formatString(
            fileName.replace(`.${ext}`, `-${eventObject.eventTime}.${ext}`),
          );

          ctx.logger.info(
            `Handle sns event ${SftpImportEvents.IMPORT_CUSTOM_LIST_COMPLETED} for file`,
            newFileName,
          );
          // add processed file here
          const dest = [orgID, SftpDirectories.PROCESSED, newFileName].join("/");
          return await Promise.all([
            Service.replaceS3File({
              bucket: eventObject.bucket,
              source: eventObject.fileName,
              destination: dest,
              ctx,
            }),
            new MongoSftp(ctx).create(
              {
                date: eventObject.eventTime,
                fileName: newFileName,
                hasError: false,
                errorFilePath: null,
                originalFilePath: dest,
                status: SftpFileStatus.SUCCESS,
                type: SftpFileType.CUSTOM,
                importLogicType: getImportLogicType(fileName),
              },
              orgID,
            ),
          ]);
        } catch (err) {
          ctx.logger.error(
            `Sns event ${SftpImportEvents.IMPORT_CUSTOM_LIST_COMPLETED} failed`,
            err,
          );
          return;
        }
      }
      case SftpImportEvents.IMPORT_CUSTOM_LIST_FAILED: {
        try {
          const ext = getExtension(eventObject.fileName);
          const [importOrgID, fileName] = eventObject.fileName.split("/");
          const newFileName = formatString(
            fileName.replace(`.${ext}`, `-${eventObject.eventTime}.${ext}`),
          );

          ctx.logger.info(
            `Handle sns event ${SftpImportEvents.IMPORT_CUSTOM_LIST_FAILED} for file`,
            newFileName,
          );
          // add failed file here
          const dest = [importOrgID, SftpDirectories.FAILED, newFileName].join("/");
          return await Promise.all([
            Service.replaceS3File({
              bucket: eventObject.bucket,
              source: eventObject.fileName,
              destination: dest,
              ctx,
            }),
            new MongoSftp(ctx).create(
              {
                date: eventObject.eventTime,
                fileName: newFileName,
                hasError: false,
                errorFilePath: null,
                originalFilePath: dest,
                status: SftpFileStatus.ERROR,
                type: SftpFileType.CUSTOM,
                importLogicType: getImportLogicType(fileName),
              },
              importOrgID,
            ),
          ]);
        } catch (err) {
          ctx.logger.error(`Sns event ${SftpImportEvents.IMPORT_CUSTOM_LIST_FAILED} failed`, err);
          return;
        }
      }
      case SftpImportEvents.IMPORT_USERS: {
        try {
          ctx.logger.info(
            `Handle sns event ${SftpImportEvents.IMPORT_USERS} for file`,
            eventObject.fileName,
          );
          await Service.removeValidationErrorFile({
            bucket: eventObject.bucket,
            fileName: eventObject.fileName,
            ctx,
            suffix: "approver-error",
          });
          await Service.removeValidationErrorFile({
            bucket: eventObject.bucket,
            fileName: eventObject.fileName,
            ctx,
            suffix: "validation-error",
          });
          return await UsersImport.import({
            ctx,
            fileName: eventObject.fileName,
            bucket: eventObject.bucket,
            orgID,
            eventTime: eventObject.eventTime,
          });
        } catch (err) {
          ctx.logger.error(`SNS event ${SftpImportEvents.IMPORT_USERS} failed`, {
            error: err,
            fileName: eventObject.fileName,
          });

          try {
            const [, keyName] = eventObject.fileName.split("/");
            const formattedFileName = formatString(keyName);
            const ext = getExtension(formattedFileName);
            const timestampedFileName = formattedFileName.replace(
              `.${ext}`,
              `-${eventObject.eventTime}.${ext}`,
            );
            const originalDest = `${orgID}/${SftpDirectories.FAILED}/${timestampedFileName}`;
            const hasActiveImportError =
              (err as { body: string })?.body ===
              "There is an active import in your organization. Please try again in a few minutes.";

            const validationErrors = ["error", "approver-error", "validation-error"].map((suffix) =>
              Service.removeValidationErrorFile({
                bucket: eventObject.bucket,
                fileName: eventObject.fileName,
                ctx,
                suffix,
              }),
            );

            await Promise.all([
              Service.replaceS3File({
                bucket: eventObject.bucket,
                source: formatString(eventObject.fileName),
                destination: originalDest,
                ctx,
              }),
              ...validationErrors,
              new MongoSftp(ctx).create(
                {
                  date: eventObject.eventTime,
                  fileName: timestampedFileName,
                  hasError: false,
                  errorFilePath: "",
                  originalFilePath: originalDest,
                  status: hasActiveImportError
                    ? SftpFileStatus.ACTIVE_IMPORT_ERROR
                    : SftpFileStatus.ERROR,
                  type: SftpFileType.USERS,
                  importLogicType: getImportLogicType(formattedFileName),
                },
                orgID,
              ),
            ]);
          } catch (processingError) {
            ctx.logger.error("Error while handling failed SNS import event", {
              error: CIDError.exposeErrorProperties(processingError),
            });
          }
        }
        break;
      }
      case SftpImportEvents.IMPORT_USERS_COMPLETED: {
        try {
          ctx.logger.info(
            `Handle sns event ${SftpImportEvents.IMPORT_USERS_COMPLETED}`,
            eventObject,
          );

          const [_, keyName] = eventObject.fileName.split("/");

          if (eventObject.status === "failed") {
            await handleFailedUserImport({ eventObject, keyName, ctx, orgID });
          } else if (eventObject.status === "completed") {
            await handleCompletedUserImport({ eventObject, keyName, ctx, orgID });
          }

          await removeDelegateAndImportErrors(eventObject, ctx);
          return;
        } catch (err) {
          ctx.logger.error(`Sns event ${SftpImportEvents.IMPORT_USERS_COMPLETED} failed`, err);
          return;
        }
      }
      case SftpImportEvents.IMPORT_USERS_FAILED: {
        try {
          ctx.logger.info(`Handle sns event ${SftpImportEvents.IMPORT_USERS_FAILED}`, eventObject);
          await Promise.all([
            Service.removeValidationErrorFile({
              bucket: eventObject.bucket,
              fileName: eventObject.fileName,
              ctx,
            }),
            Service.removeValidationErrorFile({
              bucket: eventObject.bucket,
              fileName: eventObject.fileName,
              ctx,
              suffix: "approver-error",
            }),
            Service.removeValidationErrorFile({
              bucket: eventObject.bucket,
              fileName: eventObject.fileName,
              ctx,
              suffix: "validation-error",
            }),
          ]);
          const [__, keyName] = eventObject.fileName.split("/");
          const ext = getExtension(keyName);
          const dest = [
            orgID,
            SftpDirectories.FAILED,
            keyName.replace(`.${ext}`, `-${eventObject.eventTime}.${ext}`),
          ].join("/");
          // add failed file here
          return await Promise.all([
            Service.replaceS3File({
              bucket: eventObject.bucket,
              source: formatString(eventObject.fileName),
              destination: dest,
              ctx,
            }),
            new MongoSftp(ctx).create(
              {
                date: eventObject.eventTime,
                fileName: keyName.replace(`.${ext}`, `-${eventObject.eventTime}.${ext}`),
                hasError: false,
                errorFilePath: null,
                originalFilePath: dest,
                status: SftpFileStatus.ERROR,
                type: SftpFileType.USERS,
                importLogicType: getImportLogicType(keyName),
              },
              orgID,
            ),
          ]);
        } catch (err) {
          ctx.logger.error(`Sns event ${SftpImportEvents.IMPORT_USERS_FAILED} failed`, err);
          return;
        }
      }
      case SftpImportEvents.IMPORT_MAPPING_RULES: {
        try {
          ctx.logger.info(`Handle sns event ${SftpImportEvents.IMPORT_MAPPING_RULES}`, eventObject);
          return await ImportMappingRules.import({
            ctx,
            fileName: eventObject.fileName,
            bucket: eventObject.bucket,
            orgID,
            ruleID: eventObject.ruleID,
            eventTime: eventObject.eventTime,
            deactivateExistingItems: eventObject.deactivateExistingItems,
          });
        } catch (err) {
          ctx.logger.error(`Sns event ${SftpImportEvents.IMPORT_MAPPING_RULES} failed`, err);
          return;
        }
      }
      case SftpImportEvents.IMPORT_MAPPING_RULES_COMPLETED: {
        try {
          const [importOrgID, keyName] = eventObject.fileName.split("/");
          const ext = getExtension(eventObject.fileName);
          const copyFileName = formatString(
            eventObject.fileName.replace(`.${ext}`, `${COPY}.${ext}`),
          );
          const verifyFile = formatString(
            eventObject.fileName.replace(`.${ext}`, `-${INTERNAL_VERIFY}.${ext}`),
          );

          ctx.logger.info(
            `Handle sns event ${SftpImportEvents.IMPORT_MAPPING_RULES_COMPLETED}`,
            keyName,
          );

          await deleteVerifyFile(eventObject, verifyFile, ctx);

          if (eventObject.status === "failed") {
            await handleFailedMappingRulesImport({
              eventObject,
              importOrgID,
              keyName,
              ext,
              copyFileName,
              ctx,
            });
          } else if (eventObject.status === "completed") {
            await handleCompletedMappingRulesImport({
              eventObject,
              importOrgID,
              keyName,
              ext,
              copyFileName,
              ctx,
            });
          }

          return;
        } catch (err) {
          ctx.logger.error(
            `Sns event ${SftpImportEvents.IMPORT_MAPPING_RULES_COMPLETED} failed`,
            err,
          );
          return;
        }
      }
      case SftpImportEvents.IMPORT_MAPPING_RULES_FAILED: {
        try {
          const [importOrgID, keyName] = eventObject.fileName.split("/");
          const ext = getExtension(eventObject.fileName);
          const verifyFile = formatString(
            eventObject.fileName.replace(`.${ext}`, `-${INTERNAL_VERIFY}.${ext}`),
          );

          ctx.logger.info(
            `Handle sns event ${SftpImportEvents.IMPORT_MAPPING_RULES_FAILED}`,
            keyName,
          );

          await Service.deleteS3File(eventObject.bucket, verifyFile, ctx).catch((err) =>
            ctx.logger.error("Failed to remove verify file", err),
          );

          if (eventObject.fileName.includes(COPY)) {
            const copyFileName = formatString(
              eventObject.fileName.replace(`${COPY}.${ext}`, `.${ext}`),
            );

            await Service.deleteS3File(eventObject.bucket, copyFileName, ctx);
          }

          if (eventObject.fileName.includes(ERROR_ROWS)) {
            const dest = [
              importOrgID,
              SftpDirectories.FAILED,
              keyName.replace(`${ERROR_ROWS}.${ext}`, `-${eventObject.eventTime}.error.${ext}`),
            ].join("/");
            await Promise.all([
              Service.replaceS3File({
                bucket: eventObject.bucket,
                source: eventObject.fileName,
                destination: dest,
                ctx,
              }),
              new MongoSftp(ctx).create(
                {
                  date: eventObject.eventTime,
                  fileName: keyName.replace(
                    `${ERROR_ROWS}.${ext}`,
                    `-${eventObject.eventTime}.error.${ext}`,
                  ),
                  hasError: false,
                  errorFilePath: null,
                  originalFilePath: dest,
                  status: SftpFileStatus.ERROR,
                  type: SftpFileType.CUSTOM,
                  importLogicType: getImportLogicType(keyName),
                },
                importOrgID,
              ),
            ]);
          } else {
            const copyFileName = formatString(
              eventObject.fileName.replace(`.${ext}`, `${COPY}.${ext}`),
            );

            await Service.deleteS3File(eventObject.bucket, copyFileName, ctx);
            await Promise.all([
              Service.replaceS3File({
                bucket: eventObject.bucket,
                source: eventObject.fileName,
                destination: [importOrgID, SftpDirectories.FAILED, keyName].join("/"),
                ctx,
                eventTime: eventObject.eventTime,
              }),
              new MongoSftp(ctx).create(
                {
                  date: eventObject.eventTime,
                  fileName: keyName.replace(`.${ext}`, `-${eventObject.eventTime}.${ext}`),
                  hasError: false,
                  errorFilePath: null,
                  originalFilePath: [
                    importOrgID,
                    SftpDirectories.FAILED,
                    keyName.replace(`.${ext}`, `-${eventObject.eventTime}.${ext}`),
                  ].join("/"),
                  status: SftpFileStatus.ERROR,
                  type: SftpFileType.CUSTOM,
                  importLogicType: getImportLogicType(keyName),
                },
                importOrgID,
              ),
            ]);
          }
          return;
        } catch (err) {
          ctx.logger.error(`Sns event ${SftpImportEvents.IMPORT_MAPPING_RULES_FAILED} failed`, err);
          return;
        }
      }
      case SftpImportEvents.IMPORT_COST_CENTERS: {
        try {
          ctx.logger.info(`Handle sns event ${SftpImportEvents.IMPORT_COST_CENTERS}`, eventObject);
          const fileName = eventObject.fileName.includes("errored-rows")
            ? eventObject.fileName.replace(".errored-rows.csv", ".csv")
            : eventObject.fileName;
          ctx.logger.info("Cost centers file name", fileName);
          return await CostCenters.import({
            ctx,
            fileName,
            bucket: eventObject.bucket,
            orgID,
            eventTime: eventObject.eventTime,
          });
        } catch (err) {
          ctx.logger.error(`Sns event ${SftpImportEvents.IMPORT_COST_CENTERS} failed`, err);
          return;
        }
      }
      case SftpImportEvents.IMPORT_COST_CENTERS_FAILED: {
        try {
          ctx.logger.info(
            `Handle sns event ${SftpImportEvents.IMPORT_COST_CENTERS_FAILED}`,
            eventObject,
          );

          await Service.removeValidationErrorFile({
            bucket: eventObject.bucket,
            fileName: eventObject.fileName,
            ctx,
            suffix: "errored-rows",
          });

          const [__, keyName] = eventObject.fileName.split("/");
          // add failed file here
          const ext = getExtension(keyName);
          const dest = [
            orgID,
            SftpDirectories.FAILED,
            keyName.replace(`.${ext}`, `-${eventObject.eventTime}.${ext}`),
          ].join("/");
          return await Promise.all([
            Service.replaceS3File({
              bucket: eventObject.bucket,
              source: formatString(eventObject.fileName),
              destination: dest,
              ctx,
              eventTime: eventObject.eventTime,
            }),
            new MongoSftp(ctx).create(
              {
                date: eventObject.eventTime,
                fileName: keyName.replace(`.${ext}`, `-${eventObject.eventTime}.${ext}`),
                hasError: false,
                errorFilePath: null,
                originalFilePath: dest,
                status: SftpFileStatus.ERROR,
                type: SftpFileType.COST_CENTERS,
                importLogicType: getImportLogicType(keyName),
              },
              orgID,
            ),
          ]);
        } catch (err) {
          ctx.logger.error(`Sns event ${SftpImportEvents.IMPORT_COST_CENTERS_FAILED} failed`, err);
          return;
        }
      }
      case SftpImportEvents.IMPORT_COST_CENTERS_COMPLETED: {
        try {
          ctx.logger.info(
            `Handle sns event ${SftpImportEvents.IMPORT_COST_CENTERS_COMPLETED}`,
            eventObject,
          );

          const [_, keyName] = eventObject.fileName.split("/");
          const ext = getExtension(keyName);

          if (eventObject.status === "failed") {
            await handleFailedCostCentersImport({ eventObject, keyName, ext, ctx, orgID });
          } else if (eventObject.status === "completed") {
            await handleCompletedCostCentersImport({ eventObject, keyName, ext, ctx, orgID });
          }

          return;
        } catch (err) {
          ctx.logger.error(
            `Sns event ${SftpImportEvents.IMPORT_COST_CENTERS_COMPLETED} failed`,
            err,
          );
          return;
        }
      }
      default: {
        ctx.logger.warn("Unknown sftp sns action", eventObject.action);
        return;
      }
    }
  }
}

async function handleFailedUserImport({
  eventObject,
  keyName,
  ctx,
  orgID,
}: {
  ctx: IContext;
  eventObject;
  keyName: string;
  orgID: string;
}): Promise<void> {
  const existingErrorFile = await Service.findPendingErrorFile({
    orgID,
    fileName: keyName,
    ctx,
    prefix: eventObject.cardErrorFileExist ? ".cards-error" : ".error",
  });

  const [, errorKeyName = ""] = existingErrorFile!.Key!.split("/");

  const errorExt = getExtension(errorKeyName);
  const ext = getExtension(keyName);

  await Utils.wait(3000);

  const originalDest = [
    orgID,
    SftpDirectories.PROCESSED,
    keyName.replace(`.${ext}`, `-${eventObject.eventTime}.${ext}`),
  ].join("/");

  const errorDest = [
    orgID,
    SftpDirectories.FAILED,
    errorKeyName.replace(
      eventObject.cardErrorFileExist ? `.cards-error.${errorExt}` : `.error.${errorExt}`,
      `-${eventObject.eventTime}.error.${errorExt}`,
    ),
  ].join("/");

  await Promise.all([
    Service.replaceS3File({
      bucket: eventObject.bucket,
      source: formatString(eventObject.fileName),
      destination: originalDest,
      ctx,
    }),
    Service.replaceS3File({
      bucket: eventObject.bucket,
      source: existingErrorFile?.Key,
      destination: errorDest,
      ctx,
    }),
    new MongoSftp(ctx).create(
      {
        date: eventObject.eventTime,
        fileName: keyName.replace(`.${ext}`, `-${eventObject.eventTime}.${ext}`),
        hasError: true,
        errorFilePath: errorDest,
        originalFilePath: originalDest,
        status: SftpFileStatus.ERROR,
        type: SftpFileType.USERS,
        importLogicType: getImportLogicType(keyName),
      },
      orgID,
    ),
  ]);
}

async function handleCompletedUserImport({
  eventObject,
  keyName,
  ctx,
  orgID,
}: {
  ctx: IContext;
  eventObject;
  keyName: string;
  orgID: string;
}): Promise<void> {
  const ext = getExtension(keyName);
  const dest = [
    orgID,
    SftpDirectories.PROCESSED,
    keyName.replace(`.${ext}`, `-${eventObject.eventTime}.${ext}`),
  ].join("/");

  await Promise.all([
    Service.replaceS3File({
      bucket: eventObject.bucket,
      source: formatString(eventObject.fileName),
      destination: dest,
      ctx,
    }),
    new MongoSftp(ctx).create(
      {
        date: eventObject.eventTime,
        fileName: keyName.replace(`.${ext}`, `-${eventObject.eventTime}.${ext}`),
        hasError: false,
        errorFilePath: null,
        originalFilePath: dest,
        status: SftpFileStatus.SUCCESS,
        type: SftpFileType.USERS,
        importLogicType: getImportLogicType(keyName),
      },
      orgID,
    ),
    Service.removeValidationErrorFile({
      bucket: eventObject.bucket,
      fileName: eventObject.fileName,
      ctx,
      suffix: "error",
    }),
    Service.removeValidationErrorFile({
      bucket: eventObject.bucket,
      fileName: eventObject.fileName,
      ctx,
      suffix: "approver-error",
    }),
    Service.removeValidationErrorFile({
      bucket: eventObject.bucket,
      fileName: eventObject.fileName,
      ctx,
      suffix: "validation-error",
    }),
  ]);
}

async function removeDelegateAndImportErrors(eventObject, ctx) {
  await Promise.all([
    Service.removeValidationErrorFile({
      bucket: eventObject.bucket,
      fileName: `delegate-${eventObject.fileName}`,
      ctx,
      suffix: "error",
    }),
    Service.removeValidationErrorFile({
      bucket: eventObject.bucket,
      fileName: `import-${eventObject.fileName}`,
      ctx,
      suffix: "error",
    }),
  ]);
}

async function deleteVerifyFile(eventObject, verifyFile, ctx) {
  await Service.deleteS3File(eventObject.bucket, verifyFile, ctx).catch((err) =>
    ctx.logger.error("Failed to remove verify file", err),
  );
}

async function handleFailedMappingRulesImport({
  copyFileName,
  ctx,
  eventObject,
  ext,
  importOrgID,
  keyName,
}: {
  copyFileName: string;
  ctx: IContext;
  eventObject;
  ext: string;
  importOrgID: string;
  keyName: string;
}): Promise<void> {
  await Service.replaceS3File({
    bucket: eventObject.bucket,
    source: copyFileName,
    destination: [importOrgID, SftpDirectories.PROCESSED, keyName].join("/"),
    ctx,
    eventTime: eventObject.eventTime,
  });

  await Service.deleteS3File(eventObject.bucket, eventObject.fileName, ctx);

  try {
    await Service.deleteS3File(eventObject.bucket, copyFileName, ctx);
  } catch {
    ctx.logger.error("Failed to remove copy file");
  }

  const existingErrorFile = await Service.findPendingErrorFile({
    orgID: importOrgID,
    fileName: keyName,
    ctx,
    prefix: ERROR_ROWS,
  });

  return existingErrorFile?.Key
    ? handleErrorFilePresent({
        ctx,
        eventObject,
        existingErrorFile,
        ext,
        importOrgID,
        keyName,
      })
    : createMongoSftpRecord({
        ctx,
        errorFilePath: null,
        eventObject,
        ext,
        fileName: keyName,
        hasError: false,
        importOrgID,
        status: SftpFileStatus.ERROR,
      });
}

async function handleCompletedMappingRulesImport({
  copyFileName,
  ctx,
  eventObject,
  ext,
  importOrgID,
  keyName,
}: {
  copyFileName: string;
  ctx: IContext;
  eventObject;
  ext: string;
  importOrgID: string;
  keyName: string;
}): Promise<void> {
  await Service.deleteS3File(eventObject.bucket, eventObject.fileName, ctx);
  await Service.replaceS3File({
    bucket: eventObject.bucket,
    source: copyFileName,
    destination: [importOrgID, SftpDirectories.PROCESSED, keyName].join("/"),
    ctx,
    eventTime: eventObject.eventTime,
  });

  await createMongoSftpRecord({
    eventObject,
    fileName: keyName,
    ext,
    importOrgID,
    hasError: false,
    errorFilePath: null,
    status: SftpFileStatus.SUCCESS,
    ctx,
  });
}

async function handleErrorFilePresent({
  ctx,
  eventObject,
  existingErrorFile,
  ext,
  importOrgID,
  keyName,
}: {
  ctx: IContext;
  eventObject;
  existingErrorFile;
  ext: string;
  importOrgID: string;
  keyName: string;
}): Promise<void> {
  const [, errorKeyName = ""] = existingErrorFile.Key.split("/");
  ctx.logger.info("Error file exists", errorKeyName);
  const errorExt = getExtension(errorKeyName);

  await Utils.wait(3000);

  const errorPath = [
    importOrgID,
    SftpDirectories.FAILED,
    errorKeyName.replace(
      `${ERROR_ROWS}.${errorExt}`,
      `-${eventObject.eventTime}.error.${errorExt}`,
    ),
  ].join("/");

  await Service.replaceS3File({
    bucket: eventObject.bucket,
    source: existingErrorFile.Key,
    destination: errorPath,
    ctx,
  });

  await createMongoSftpRecord({
    eventObject,
    fileName: keyName,
    ext,
    importOrgID,
    hasError: true,
    errorFilePath: errorPath,
    status: SftpFileStatus.ERROR,
    ctx,
  });
}

async function createMongoSftpRecord({
  eventObject,
  fileName,
  ext,
  importOrgID,
  hasError,
  errorFilePath,
  status,
  ctx,
}) {
  await new MongoSftp(ctx).create(
    {
      date: eventObject.eventTime,
      fileName: fileName.replace(`.${ext}`, `-${eventObject.eventTime}.${ext}`),
      hasError,
      errorFilePath,
      originalFilePath: [
        importOrgID,
        SftpDirectories.PROCESSED,
        fileName.replace(`.${ext}`, `-${eventObject.eventTime}.${ext}`),
      ].join("/"),
      status,
      type: SftpFileType.CUSTOM,
      importLogicType: getImportLogicType(fileName),
    },
    importOrgID,
  );
}

async function handleFailedCostCentersImport({
  ctx,
  eventObject,
  ext,
  keyName,
  orgID,
}: {
  ctx: IContext;
  eventObject;
  ext: string;
  keyName: string;
  orgID: string;
}): Promise<void> {
  const existingErrorFile = await Service.findPendingErrorFile({
    orgID,
    fileName: keyName,
    ctx,
    prefix: ".errored-rows",
  });

  const [, errorKeyName = ""] = existingErrorFile!.Key!.split("/");
  const errorExt = getExtension(errorKeyName);

  await Utils.wait(3000);

  const dest = [
    orgID,
    SftpDirectories.PROCESSED,
    keyName.replace(`.${ext}`, `-${eventObject.eventTime}.${ext}`),
  ].join("/");

  const errorDest = [
    orgID,
    SftpDirectories.FAILED,
    errorKeyName.replace(
      `.errored-rows.${errorExt}`,
      `-${eventObject.eventTime}.error.${errorExt}`,
    ),
  ].join("/");

  await Promise.all([
    Service.replaceS3File({
      bucket: eventObject.bucket,
      source: formatString(eventObject.fileName),
      destination: dest,
      ctx,
    }),
    Service.replaceS3File({
      bucket: eventObject.bucket,
      source: existingErrorFile?.Key,
      destination: errorDest,
      ctx,
    }),
    new MongoSftp(ctx).create(
      {
        date: eventObject.eventTime,
        fileName: keyName.replace(`.${ext}`, `-${eventObject.eventTime}.${ext}`),
        hasError: true,
        errorFilePath: errorDest,
        originalFilePath: dest,
        status: SftpFileStatus.ERROR,
        type: SftpFileType.COST_CENTERS,
        importLogicType: getImportLogicType(keyName),
      },
      orgID,
    ),
  ]);
}

async function handleCompletedCostCentersImport({
  ctx,
  eventObject,
  ext,
  keyName,
  orgID,
}: {
  ctx: IContext;
  eventObject;
  ext: string;
  keyName: string;
  orgID: string;
}): Promise<void> {
  const dest = [
    orgID,
    SftpDirectories.PROCESSED,
    keyName.replace(`.${ext}`, `-${eventObject.eventTime}.${ext}`),
  ].join("/");

  await Promise.all([
    Service.replaceS3File({
      bucket: eventObject.bucket,
      source: formatString(eventObject.fileName),
      destination: dest,
      ctx,
    }),
    Service.removeValidationErrorFile({
      bucket: eventObject.bucket,
      fileName: eventObject.fileName,
      ctx,
      suffix: "errored-rows",
    }),
    new MongoSftp(ctx).create(
      {
        date: eventObject.eventTime,
        fileName: keyName.replace(`.${ext}`, `-${eventObject.eventTime}.${ext}`),
        hasError: false,
        errorFilePath: null,
        originalFilePath: dest,
        status: SftpFileStatus.SUCCESS,
        type: SftpFileType.COST_CENTERS,
        importLogicType: getImportLogicType(keyName),
      },
      orgID,
    ),
  ]);
}
