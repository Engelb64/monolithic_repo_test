import _ from "lodash";

import { Jobs, NOT_REVIEWED_STATUSES, Users } from "@core/center-sdk";
import type { IContext, IUser } from "@core/common";
import { startCSVImportToCSVErrorFilePipeline } from "@core/import-csv";
import { ConditionOperator, LogicalOperator } from "@core/rule-builder";
import { ApiResponse } from "@core/service";

import { Expenses } from "./Expenses";
import { ImportCSV } from "./ImportCSV";
import { Rules, RuleType, type IPolicyRuleRecord } from "./rules";
import { Utils as LocalUtils } from "./utils";

const USERS_FILE_COLUMNS = ["emailAddress", "defaultApprover"];

export class ImportDefaultApprover {
  static async importUsersDefaultApprover({
    ctx,
    orgID,
    fileName,
    externalBucket,
    range,
  }: {
    ctx: IContext;
    fileName: string;
    orgID: string;
    externalBucket?: string;
    range?: { from: number; to: number };
  }) {
    try {
      if (!ctx.params?.s3UtilsV2) {
        throw new Error("ctx.params.s3UtilsV2 should not be empty");
      }

      const isEffectiveDefaultApproverEnabled = await ctx.params?.featureFlags?.getFlagValue(
        { organization: { key: orgID } },
        "release-effective-approver",
      );

      const bucket = externalBucket || ImportCSV.getBucketName(ctx);
      const extension = fileName.split(".").pop();
      const errFileName = `${fileName.replace(`.${extension}`, "")}.error.csv`;
      const errorFileExists = await ctx.params.s3UtilsV2.fileExists(
        bucket,
        externalBucket ? errFileName : `users/${errFileName}`,
      );
      const readFile = errorFileExists ? errFileName : fileName;
      const csvFileReadable = ctx.params.s3UtilsV2.readFileStream(
        bucket,
        externalBucket ? readFile : `users/${readFile}`,
      );
      let rowsWithErrors = 0;
      let rowCount = 0;
      let importErrRows = 0;
      let maxCountErr = 1;

      const usersObj = await ImportDefaultApprover.getAllUsersForOrg(ctx);

      const defaultApproversObject = {};
      const rolesObject = {};
      if (_.size(usersObj)) {
        const keyErrFile = externalBucket
          ? `${fileName.replace(`.${extension}`, "")}.approver-error.csv`
          : `users/${fileName.replace(".csv", "")}.approver-error.csv`;
        const { stream: writingToS3stream, promise } = ctx.params.s3UtilsV2.uploadStream(
          bucket,
          keyErrFile,
          "application/csv",
        );
        await startCSVImportToCSVErrorFilePipeline(
          // @ts-expect-error TS2345
          csvFileReadable,
          writingToS3stream,
          async (record) => {
            try {
              ImportDefaultApprover.preprocessRecord(record);
              let recordErrCount = 0;
              if (record?.error && !_.includes(record.error, "no error")) {
                recordErrCount = _.isArray(record?.error) ? record.error.length : 1;
              }
              const existErr = recordErrCount > 0;
              rowCount += 1;
              const errors: unknown[] = [];
              if (
                !!record.defaultApprover &&
                (!range || (rowCount >= range.from && rowCount < range.to))
              ) {
                const user = usersObj[record.emailAddress?.toLocaleLowerCase()];
                const defaultApprover = usersObj[record.defaultApprover];
                const defaultApproverID = defaultApprover?.ID;
                const defaultApproverFullName = `${defaultApprover?.firstName} ${defaultApprover?.lastName}`;
                const ruleID = user?.defaultApprover?.ruleID;
                const isEARole = defaultApprover?.roles?.includes("EA");
                if (_.isNil(user?.ID)) {
                  errors.push("The user by emailAddress was not found in the system");
                }
                if (_.isNil(defaultApproverID)) {
                  errors.push("The user by defaultApprover email was not found in the system");
                }

                if (!errors.length) {
                  if (user?.defaultApprover?.ID === defaultApproverID) {
                    if (!isEARole) {
                      rolesObject[defaultApproverID] = [...(defaultApprover?.roles || []), "EA"];
                    }

                    ctx.logger.verbose(`Do not need to update a default approver for ${user?.ID}`);
                    return ["no error"];
                  }

                  let updateDAError: unknown[] = [];
                  if (isEffectiveDefaultApproverEnabled) {
                    defaultApproversObject[user.ID] = {
                      ID: defaultApproverID,
                      name: defaultApproverFullName,
                    };
                  } else {
                    if (user?.defaultApprover?.ID) {
                      updateDAError = await ImportDefaultApprover.updateExistingRule({
                        ctx,
                        orgID,
                        user,
                        defaultApprover: {
                          ID: defaultApproverID,
                          fullName: defaultApproverFullName,
                        },
                        defaultApproversObject,
                      });
                    } else {
                      updateDAError = ruleID
                        ? await ImportDefaultApprover.updateExistingRule({
                            ctx,
                            orgID,
                            user,
                            defaultApprover: {
                              ID: defaultApproverID,
                              fullName: defaultApproverFullName,
                            },
                            defaultApproversObject,
                          })
                        : await ImportDefaultApprover.createNewRule({
                            ctx,
                            orgID,
                            userID: user.ID,
                            defaultApprover: {
                              ID: defaultApproverID,
                              fullName: defaultApproverFullName,
                            },
                            ruleID: null,
                            defaultApproversObject,
                          });
                    }
                  }

                  if (!isEARole && !updateDAError.length) {
                    rolesObject[defaultApproverID] = [...(defaultApprover?.roles || []), "EA"];
                  }

                  errors.push(...updateDAError);
                }
              }
              if (errors?.length > 0) {
                if (maxCountErr < recordErrCount + errors.length)
                  maxCountErr = recordErrCount + errors.length;
                if (!existErr) importErrRows += 1;
                rowsWithErrors += 1;
                return errors;
              }
              if (maxCountErr < recordErrCount) maxCountErr = recordErrCount;
              return existErr ? null : ["no error"];
            } catch (error) {
              ctx.logger.error("Import: failed (Unrecognized error) for the record", {
                error,
                record,
              });
              rowsWithErrors += 1;
              return ["Failed (Unrecognized error)"];
            }
          },
          {
            transformHeaders: (headers) => {
              try {
                return ImportDefaultApprover.normalizeHeaderCasing(headers);
              } catch (error) {
                ctx.logger.error("Import Users: normalizeHeaderCasing threw an error", { error });
                return headers;
              }
            },
            passThroughAllRecords: true,
            transformRaw: (raw) => {
              //Delete "no error" column
              let innerRaw = raw;
              const recordData = innerRaw.split(",");
              const index = recordData.findIndex((item) => _.isEqual(item.trim(), "no error"));
              if (index > -1) {
                recordData.splice(index, 1);
                innerRaw = recordData.join(",") + "\n";
              }
              return innerRaw;
            },
          },
        );

        await promise;

        if (rowsWithErrors > 0) {
          const downloadURI = await ImportDefaultApprover.addErrorHeaders({
            ctx,
            errFileKey: keyErrFile,
            fileName,
            maxCountErr,
            externalBucket,
          });
          return {
            rowCount: rowCount - rowsWithErrors,
            totalRows: rowCount,
            hasError: true,
            importErrRows,
            downloadURI,
            defaultApproversObject,
            rolesObject,
          };
        }
        await ctx.params.s3UtilsV2.deleteFile(bucket, keyErrFile);
      }
      return {
        rowCount,
        totalRows: rowCount,
        importErrRows,
        hasError: false,
        downloadURI: null,
        defaultApproversObject,
        rolesObject,
      };
    } catch (e) {
      // @ts-expect-error TS2339
      if (e?.code?.startsWith("CSV")) {
        ctx.logger.error("Invalid item format", { error: e });
        // @ts-expect-error TS2339
        throw ApiResponse.invalidRequest(`Invalid item format at line ${e.lines}`);
      }
      ctx.logger.error("Error import users Default Approver file: ", { error: e });
      // @ts-expect-error TS18046
      throw ApiResponse.invalidRequest(e.message || e.errorMessage);
    }
  }

  static async addErrorHeaders({
    ctx,
    errFileKey,
    fileName,
    maxCountErr,
    externalBucket,
  }: {
    ctx: IContext;
    errFileKey: string;
    fileName: string;
    maxCountErr: number;
    externalBucket?: string;
  }): Promise<string> {
    try {
      if (!ctx.params?.s3UtilsV2) {
        throw new Error("ctx.params.s3UtilsV2 should not be empty");
      }

      const bucket = externalBucket || ImportCSV.getBucketName(ctx);
      const extension = fileName.split(".").pop();
      const key = externalBucket
        ? `${fileName.replace(`.${extension}`, "")}.error.csv`
        : `users/${fileName.replace(".csv", "")}.error.csv`;
      const csvFileErrReadable = ctx.params.s3UtilsV2.readFileStream(bucket, errFileKey);
      const { stream: writingToS3stream, promise } = ctx.params.s3UtilsV2.uploadStream(
        bucket,
        key,
        "application/csv",
      );
      await startCSVImportToCSVErrorFilePipeline(
        // @ts-expect-error TS2322
        csvFileErrReadable,
        writingToS3stream,
        () => Promise.resolve(null),
        {
          passThroughAllRecords: true,
          transformHeaders: (headers) => {
            try {
              let headersList = ImportDefaultApprover.normalizeHeaderCasing(headers);
              headersList = headersList.filter((header) => !_.includes(header, "error"));
              //Set error into headers
              const errFields: string[] = Array.from({ length: maxCountErr }).fill(
                "error",
              ) as string[];
              headersList = [...headersList, ...errFields];
              return headersList;
            } catch (error) {
              ctx.logger.error("Import Default Approver: addErrorHeaders threw an error", {
                error,
              });
              return headers;
            }
          },
        },
      );
      await promise;
      await ctx.params.s3UtilsV2.deleteFile(bucket, errFileKey);
      // @ts-expect-error TS18048
      return ctx.params.s3UtilsV2.getSignedUrl(bucket, "getObject", key);
    } catch (e) {
      // @ts-expect-error TS2339
      if (e?.code?.startsWith("CSV")) {
        ctx.logger.error("Invalid item format", { error: e });
        // @ts-expect-error TS2339
        throw ApiResponse.invalidRequest(`Invalid item format at line ${e.lines}`);
      }
      ctx.logger.error("Error when add error headers: ", { error: e });
      throw e;
    }
  }

  static getRuleObject({
    userID,
    defaultApproverID,
    ruleID,
  }: {
    ctx: IContext;
    defaultApproverID: string;
    orgID: string;
    userID: string;
    ruleID?: string;
  }): Partial<IPolicyRuleRecord> {
    return {
      description: `Set default approver for user ${userID}`,
      evaluation: {
        conditions: [
          {
            property: "userID",
            value: userID,
            operator: ConditionOperator.EQ,
          },
        ],
        if: LogicalOperator.All,
        actions: [
          {
            approver: {
              ID: defaultApproverID,
            },
            operator: "setApproverToSpecificUser",
          },
        ],
      },
      type: RuleType.defaultApprovalRouting,
      // @ts-expect-error TS2322
      ID: ruleID || null,
    };
  }

  static async createNewRule({
    ctx,
    orgID,
    userID,
    defaultApprover,
    ruleID,
    defaultApproversObject,
  }: {
    ctx: IContext;
    defaultApprover: { ID: string; fullName: string };
    defaultApproversObject: object;
    orgID: string;
    ruleID: string | null;
    userID: string;
  }): Promise<string[]> {
    const errors: string[] = [];
    try {
      const rule: Partial<IPolicyRuleRecord> = ImportDefaultApprover.getRuleObject({
        ctx,
        orgID,
        userID,
        defaultApproverID: defaultApprover.ID,
        ruleID: ruleID!,
      });
      let retry = 0;
      for (; retry < 10; retry++) {
        const success = await Rules.create({
          ctx,
          body: rule as IPolicyRuleRecord,
          policyID: null,
          orgID,
          skipEvent: true,
        });
        if (success) {
          defaultApproversObject[userID] = {
            ID: defaultApprover.ID,
            name: defaultApprover.fullName,
            ruleID: success?.ID,
          };
          break;
        }
        ctx.logger.verbose(`Conditional check failed ${retry + 1}/10 times.`);
      }

      if (retry === 10) {
        errors.push("Error creating default user rule");
      }
    } catch (err) {
      ctx.logger.error("Error creating default user rule", { error: err });
      errors.push("Error creating default user rule");
    }
    return errors;
  }

  static async updateExistingRule({
    ctx,
    orgID,
    user,
    defaultApprover,
    defaultApproversObject,
  }: {
    ctx: IContext;
    defaultApprover: { ID: string; fullName: string };
    defaultApproversObject: object;
    orgID: string;
    user: IUser;
  }): Promise<string[]> {
    const errors = [];
    const rule: IPolicyRuleRecord = await Rules.getByID(
      orgID,
      user?.defaultApprover?.ruleID || "",
      ctx,
    );
    if (rule) {
      const updateRule = ImportDefaultApprover.getRuleObject({
        ctx,
        orgID,
        userID: user.ID,
        defaultApproverID: defaultApprover.ID,
        ruleID: rule.ID,
      });
      const updates = Rules.getUpdates(rule, updateRule);

      if (updates) {
        await Rules.update({
          ctx,
          orgID,
          rule,
          updates,
          skipEvent: true,
        });
      }

      defaultApproversObject[user.ID] = {
        ID: defaultApprover.ID,
        name: defaultApprover.fullName,
        ruleID: user?.defaultApprover?.ruleID,
      };

      if (rule.type === RuleType.defaultApprovalRouting) {
        const userID = Rules.getTargetUserIDFromApprovalRule(rule);
        const expenses = await Expenses.getIDsByUserID({
          userID,
          ctx,
          statuses: NOT_REVIEWED_STATUSES,
        });
        if (expenses.length > 0) {
          LocalUtils.clearUsersCache(orgID);
          await Jobs.startExpensePolicyRunJob(expenses, ctx);
        }
      }
    } else {
      const creationError = await ImportDefaultApprover.createNewRule({
        ctx,
        orgID,
        userID: user.ID,
        defaultApprover,
        ruleID: user?.defaultApprover?.ruleID || null,
        defaultApproversObject,
      });
      // @ts-expect-error TS2345
      errors.push(...creationError);
    }
    return errors;
  }

  static preprocessRecord(record) {
    record.emailAddress = record.emailAddress?.toLowerCase();
    record.defaultApprover = record.defaultApprover?.toLowerCase();
  }

  static normalizeHeaderCasing(headers: string[]): string[] {
    const headerMap = {};
    USERS_FILE_COLUMNS.forEach((column) => (headerMap[column.toLowerCase()] = column));

    return headers.map((header) => {
      const headerLowerCased = header.toLowerCase();

      if (headerLowerCased in headerMap) {
        return headerMap[headerLowerCased];
      }

      return header;
    });
  }

  static async getAllUsersForOrg(ctx: IContext): Promise<object> {
    try {
      const users = (await Users.getAllInOrgPrivate(ctx, {
        archived: false,
        properties: ["ID", "emailAddress", "firstName", "lastName", "defaultApprover", "roles"],
      })) as Pick<
        IUser,
        "ID" | "emailAddress" | "firstName" | "lastName" | "defaultApprover" | "roles"
      >[];
      ctx.logger.verbose("Users retrieved.", { length: users.length });
      const usersObj = {};
      for (const user of users) {
        usersObj[user.emailAddress?.toLocaleLowerCase()] = user;
      }
      return usersObj;
    } catch (e) {
      ctx.logger.error("Failed to get users", { error: e });
      throw e;
    }
  }
}
