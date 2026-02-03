import _ from "lodash";

import { Organizations, Users, type IOrganization } from "@core/center-sdk";
import type { IUserWelcomeEmail, TImportUsersResponse } from "@core/center-sdk/src/users/types";
import { Utils as CIDUtils, type IContext, type IUser } from "@core/common";
import { ApiResponse } from "@core/service";

import { Emails } from "../imports/emails";
import { OrderCardsProcess } from "../imports/orderCardsProcess";
import { JobRunner } from "../jobRunner";
import {
  IMPORT_DA_RANGE_STEP,
  IMPORT_TMC_RANGE_STEP,
  IMPORT_USERS_RANGE_STEP,
  LAMBDA_REQUEST_TIMEOUT,
  Utils,
} from "../utils";
import { ImportJobSteps, JobStatus, ScheduledJobType, type IImportJob } from "../validators";

export class ImportUsers {
  static async updateOperations(ctx, importJob, operations) {
    return Utils.updateJobStatus(ctx, importJob, {
      orgID: importJob.orgID,
      key: importJob.key,
      data: {
        operations,
      },
    });
  }

  static injectApproverID(tmcUsers: IUser[], usersToUpdate: Record<string, IUser>): IUser[] {
    return tmcUsers.map((item) => {
      const updatedUser = usersToUpdate[item.ID];

      if (updatedUser?.defaultApprover) {
        return {
          ...item,
          defaultApprover: updatedUser.defaultApprover,
        };
      }

      return item;
    });
  }

  static async invoke(ctx: IContext, job: IImportJob) {
    const importJob = _.cloneDeep(job);
    try {
      if (job.type !== ScheduledJobType.importUsers) {
        throw ApiResponse.invalidParameter("Invalid job type");
      }
      if (job.orgID !== ctx.user.orgID) {
        throw ApiResponse.invalidRequest("Request have incorrect orgID");
      }

      ctx.logger.info(`Importer invoked job ${job.type} subType ${job.subType}`);
      const operations = importJob.data?.operations;
      // @ts-expect-error TS2339
      const { fileName, deactivateExistingItems, bucket } = importJob.data;
      if (!operations || !Array.isArray(operations) || !operations.length) {
        ctx.logger.error('Missing parameter "operations"', importJob.ID);
        throw ApiResponse.invalidParameter("Invalid job data");
      }
      let usersDataForUpdate: Record<string, any> = {};
      const compareUserChanges = (data: any, key?: string) => {
        for (const keyData in data) {
          const newValue = key ? { [key]: data[keyData] } : { ...data[keyData] };
          usersDataForUpdate[keyData] = _.has(usersDataForUpdate, keyData)
            ? { ...usersDataForUpdate[keyData], ...newValue }
            : { ...newValue };
        }
      };

      for (const operation of operations) {
        try {
          let result;
          switch (operation.name) {
            case ImportJobSteps.importUsers: {
              operation.status = JobStatus.active;
              await ImportUsers.updateOperations(ctx, importJob, operations);
              const rangeStep = IMPORT_USERS_RANGE_STEP;
              result = {};
              const range = { from: 0, to: rangeStep };
              const { requestedByUser } = importJob;

              const request: any = CIDUtils.getLambdaServiceRequest(
                "users",
                3,
                0,
                "PUT",
                "/v3.0/import",
                ctx,
              );

              request.options = { httpOptions: { timeout: LAMBDA_REQUEST_TIMEOUT } };
              // hint: range includes first but not includes last element
              request.body = {
                fileName,
                deactivateExistingItems,
                bucket,
                range,
                requestedByUser,
              };

              try {
                const {
                  welcomeEmailsUsersList,
                  costCentersObject,
                  cardsData,
                  updateTmcUsers,
                  ...rest
                } = (await request.send()) as TImportUsersResponse;
                result = {
                  ...result,
                  ...rest,
                  cardsData: { ...result.cardsData, ...cardsData },
                  updateTmcUsers: updateTmcUsers || [],
                };
                if (!_.isEmpty(costCentersObject))
                  await ImportUsers.updateCostCenters(ctx, costCentersObject);
                const usersForUpdate = await ImportUsers.sendWelcomeEmailsBatch(
                  ctx,
                  welcomeEmailsUsersList,
                );
                compareUserChanges(usersForUpdate);
              } catch (err) {
                // @ts-expect-error TS2339
                if (err?.statusCode == 400 && err?.body?.totalRows) {
                  const {
                    welcomeEmailsUsersList,
                    costCentersObject,
                    cardsData,
                    updateTmcUsers,
                    ...rest
                    // @ts-expect-error TS2339
                  } = err.body as TImportUsersResponse;
                  result = {
                    ...result,
                    ...rest,
                    cardsData: { ...result.cardsData, ...cardsData },
                    updateTmcUsers: updateTmcUsers || [],
                  };
                  if (!_.isEmpty(costCentersObject))
                    await ImportUsers.updateCostCenters(ctx, costCentersObject);
                  const usersForUpdate = await ImportUsers.sendWelcomeEmailsBatch(
                    ctx,
                    welcomeEmailsUsersList,
                  );
                  compareUserChanges(usersForUpdate);
                } else {
                  ctx.logger.error(
                    `Skip process ${ImportJobSteps.importUsers} on range ${range.from} - ${range.to} `,
                    err,
                  );
                  const rest = { totalRows: 0 };
                  result = {
                    ...result,
                    ...rest,
                  };
                }
              }

              const { totalRows } = result;
              if (totalRows < rangeStep) break;
              let currentRange = rangeStep;
              let nextRange = currentRange + rangeStep;

              do {
                JobRunner.resetHeartBeat();
                try {
                  const request: any = CIDUtils.getLambdaServiceRequest(
                    "users",
                    3,
                    0,
                    "PUT",
                    "/v3.0/import",
                    ctx,
                  );
                  request.options = { httpOptions: { timeout: LAMBDA_REQUEST_TIMEOUT } };
                  // hint: range includes first but not includes last element
                  request.body = {
                    fileName,
                    deactivateExistingItems,
                    bucket,
                    range: { from: currentRange, to: nextRange },
                  };
                  const {
                    welcomeEmailsUsersList,
                    costCentersObject,
                    cardsData,
                    updateTmcUsers = [],
                    ...rest
                  } = await request.send();
                  result = {
                    ...result,
                    ...rest,
                    cardsData: { ...result.cardsData, ...cardsData },
                    updateTmcUsers: [...result.updateTmcUsers, ...updateTmcUsers],
                  };
                  if (!_.isEmpty(costCentersObject))
                    await ImportUsers.updateCostCenters(ctx, costCentersObject);
                  const usersForUpdate = await ImportUsers.sendWelcomeEmailsBatch(
                    ctx,
                    welcomeEmailsUsersList,
                  );
                  compareUserChanges(usersForUpdate);
                  currentRange = nextRange;
                  nextRange = currentRange + rangeStep;
                } catch (err) {
                  ctx.logger.error(
                    `Import ${ImportJobSteps.importUsers} error on range ${currentRange} - ${nextRange}: `,
                    err,
                  );
                  currentRange = nextRange;
                  nextRange = currentRange + rangeStep;

                  // @ts-expect-error TS2339
                  if (err?.statusCode == 400 && err?.body?.totalRows) {
                    const {
                      welcomeEmailsUsersList,
                      costCentersObject,
                      cardsData,
                      updateTmcUsers = [],
                      ...rest
                      // @ts-expect-error TS2339
                    } = err.body;
                    result = {
                      ...result,
                      ...rest,
                      cardsData: { ...result.cardsData, ...cardsData },
                      updateTmcUsers: [...result.updateTmcUsers, ...updateTmcUsers],
                    };
                    if (!_.isEmpty(costCentersObject))
                      await ImportUsers.updateCostCenters(ctx, costCentersObject);
                    const usersForUpdate = await ImportUsers.sendWelcomeEmailsBatch(
                      ctx,
                      welcomeEmailsUsersList,
                    );
                    compareUserChanges(usersForUpdate);
                  } else {
                    ctx.logger.error(
                      `Skip process ${ImportJobSteps.importUsers} on range ${currentRange} - ${nextRange} `,
                      err,
                    );
                  }
                }
              } while (totalRows >= currentRange);
              break;
            }
            case ImportJobSteps.processDelegates: {
              operation.status = JobStatus.active;
              await ImportUsers.updateOperations(ctx, importJob, operations);

              const request: any = CIDUtils.getLambdaServiceRequest(
                "users",
                3,
                0,
                "PUT",
                "/v3.0/importdelegates",
                ctx,
              );
              request.options = { httpOptions: { timeout: LAMBDA_REQUEST_TIMEOUT } };
              request.body = {
                fileName,
                bucket,
              };
              result = await request.send();
              break;
            }
            case ImportJobSteps.importDefaultApprover: {
              operation.status = JobStatus.active;
              await ImportUsers.updateOperations(ctx, importJob, operations);
              const rangeStep = IMPORT_DA_RANGE_STEP;
              result = {};
              const range = { from: 0, to: rangeStep };

              const request: any = CIDUtils.getLambdaServiceRequest(
                "policies",
                3,
                0,
                "PUT",
                "/v3.0/import/defaultapprover/{filename}",
                ctx,
              );
              request.options = { httpOptions: { timeout: LAMBDA_REQUEST_TIMEOUT } };
              request.pathParams = { filename: fileName };
              request.body = { bucket, range };

              try {
                const { defaultApproversObject, rolesObject, ...rest } = await request.send();
                compareUserChanges(defaultApproversObject, "defaultApprover");
                compareUserChanges(rolesObject, "roles");
                result = {
                  ...result,
                  ...rest,
                };
              } catch (err) {
                ctx.logger.error("importDefaultApprover first request error: ", err);
                // @ts-expect-error TS2339
                if (err?.body && typeof err.body === "string") {
                  // @ts-expect-error TS2339
                  err.body = CIDUtils.parseIfJSON(err.body);
                }
                // @ts-expect-error TS18046
                if (err.statusCode == 400 && err.body?.errorMessage?.totalRows) {
                  // @ts-expect-error TS18046
                  const { defaultApproversObject, rolesObject, ...rest } = err.body.errorMessage;
                  compareUserChanges(defaultApproversObject, "defaultApprover");
                  compareUserChanges(rolesObject, "roles");
                  result = {
                    ...result,
                    ...rest,
                  };
                  // @ts-expect-error TS18046
                } else if (err.statusCode == 400 && err.body?.totalRows) {
                  // @ts-expect-error TS18046
                  const { defaultApproversObject, rolesObject, ...rest } = err.body;
                  compareUserChanges(defaultApproversObject, "defaultApprover");
                  compareUserChanges(rolesObject, "roles");
                  result = {
                    ...result,
                    ...rest,
                  };
                } else {
                  ctx.logger.error(
                    `Skip process ${ImportJobSteps.importDefaultApprover} on range ${range.from} - ${range.to} `,
                    err,
                  );
                  const rest = { totalRows: 0 };
                  result = {
                    ...result,
                    ...rest,
                  };
                }
              }

              const { totalRows } = result;
              if (totalRows < rangeStep) break;
              let currentRange = rangeStep;
              let nextRange = currentRange + rangeStep;

              do {
                JobRunner.resetHeartBeat();
                try {
                  const request: any = CIDUtils.getLambdaServiceRequest(
                    "policies",
                    3,
                    0,
                    "PUT",
                    "/v3.0/import/defaultapprover/{filename}",
                    ctx,
                  );
                  request.options = { httpOptions: { timeout: LAMBDA_REQUEST_TIMEOUT } };
                  request.pathParams = { filename: fileName };
                  request.body = { bucket, range: { from: currentRange, to: nextRange } };

                  const { defaultApproversObject, rolesObject, ...rest } = await request.send();
                  compareUserChanges(defaultApproversObject, "defaultApprover");
                  compareUserChanges(rolesObject, "roles");
                  result = {
                    ...result,
                    ...rest,
                  };

                  currentRange = nextRange;
                  nextRange = currentRange + rangeStep;
                } catch (err) {
                  currentRange = nextRange;
                  nextRange = currentRange + rangeStep;
                  ctx.logger.error(
                    `Import Default Approver error on range ${currentRange} - ${nextRange}: `,
                    err,
                  );
                  // @ts-expect-error TS2339
                  if (err?.body && typeof err.body === "string") {
                    // @ts-expect-error TS2339
                    err.body = CIDUtils.parseIfJSON(err.body);
                  }
                  // @ts-expect-error TS2339
                  if (err?.statusCode == 400 && err?.body?.errorMessage?.totalRows) {
                    // @ts-expect-error TS2339
                    const { defaultApproversObject, rolesObject, ...rest } = err.body.errorMessage;
                    compareUserChanges(defaultApproversObject, "defaultApprover");
                    compareUserChanges(rolesObject, "roles");
                    result = {
                      ...result,
                      ...rest,
                    };
                  } else {
                    ctx.logger.error(
                      `Skip process ${ImportJobSteps.importDefaultApprover} on range ${currentRange} - ${nextRange} `,
                      err,
                    );
                  }
                }
              } while (totalRows >= currentRange);
              break;
            }
            case ImportJobSteps.createTmcUsers: {
              const org: IOrganization = (await Organizations.getOrganization(
                importJob.orgID,
                ctx,
              )) as IOrganization;
              if (_.isEmpty(org) || !org?.partnerFields?.spotnana) {
                operation.status = JobStatus.noOperation;
                await ImportUsers.updateOperations(ctx, importJob, operations);
                break;
              }
              let orgUsers = await Users.getAllInOrgPrivate(ctx, {
                archived: false,
              });
              orgUsers = orgUsers.filter((user) => _.isEmpty(user.integrationInfo?.spotnana));
              if (orgUsers.length) {
                orgUsers = ImportUsers.injectApproverID(orgUsers, usersDataForUpdate);
                operation.status = JobStatus.active;
                await ImportUsers.updateOperations(ctx, importJob, operations);
                result = {};
                const chunks = _.chunk(_.cloneDeep(orgUsers), IMPORT_TMC_RANGE_STEP);
                //delete orgUsers;
                for (const [index, chunk] of chunks.entries()) {
                  try {
                    const request: any = CIDUtils.getLambdaServiceRequest(
                      "travel",
                      3,
                      0,
                      "POST",
                      "/v3.0/tmc/users/private",
                      ctx,
                    );
                    request.options = { httpOptions: { timeout: LAMBDA_REQUEST_TIMEOUT } };
                    request.queryParams = { skipevent: true };
                    request.body = { org, users: chunk };
                    const response = await request.send();
                    compareUserChanges(response);
                    result = { ...result, ...response };
                  } catch (err) {
                    const currentRange = IMPORT_TMC_RANGE_STEP * index;
                    const nextRange = IMPORT_TMC_RANGE_STEP * (index + 1);
                    ctx.logger.error(
                      `Skip process ${ImportJobSteps.createTmcUsers} on range ${currentRange} - ${nextRange} `,
                      err,
                    );
                  }
                }
              } else {
                operation.status = JobStatus.noOperation;
                await ImportUsers.updateOperations(ctx, importJob, operations);
              }
              break;
            }
            case ImportJobSteps.updateTmcUsers: {
              const org: IOrganization = (await Organizations.getOrganization(
                importJob.orgID,
                ctx,
              )) as IOrganization;
              const updateTmcUsers = operations.find(
                (item) => item.name === ImportJobSteps.importUsers,
              )?.response?.updateTmcUsers;

              if (!updateTmcUsers?.length || _.isEmpty(org) || !org?.partnerFields?.spotnana) {
                operation.status = JobStatus.noOperation;
                await ImportUsers.updateOperations(ctx, importJob, operations);
                break;
              }

              operation.status = JobStatus.active;
              await ImportUsers.updateOperations(ctx, importJob, operations);
              JobRunner.resetHeartBeat();
              result = {};
              const chunks = _.chunk(updateTmcUsers, IMPORT_TMC_RANGE_STEP);
              for (const [index, chunk] of chunks.entries()) {
                try {
                  const request: any = CIDUtils.getLambdaServiceRequest(
                    "travel",
                    3,
                    0,
                    "POST",
                    "/v3.0/tmc/users/bulk/private",
                    ctx,
                  );
                  request.options = { httpOptions: { timeout: LAMBDA_REQUEST_TIMEOUT } };
                  request.queryParams = { orgid: importJob.orgID };
                  request.body = {
                    users: ImportUsers.injectApproverID(chunk as IUser[], usersDataForUpdate),
                  };
                  const response = await request.send();
                  result = { ...result, ...response };
                } catch (err) {
                  const currentRange = IMPORT_TMC_RANGE_STEP * index;
                  const nextRange = IMPORT_TMC_RANGE_STEP * (index + 1);
                  ctx.logger.error(
                    `Skip process ${ImportJobSteps.createTmcUsers} on range ${currentRange} - ${nextRange} `,
                    err,
                  );
                }
              }
              break;
            }
            case ImportJobSteps.updateUsersData: {
              operation.status = JobStatus.active;
              await ImportUsers.updateOperations(ctx, importJob, operations);
              if (_.isEmpty(usersDataForUpdate)) {
                operation.status = JobStatus.noOperation;
                await ImportUsers.updateOperations(ctx, importJob, operations);
              } else {
                const usersArray = [];
                for (const userID in usersDataForUpdate) {
                  // @ts-expect-error TS2345
                  usersArray.push({ ...usersDataForUpdate[userID], ID: userID });
                }
                await CIDUtils.forEachBatch(
                  usersArray,
                  async (items) => {
                    try {
                      const request: any = CIDUtils.getLambdaServiceRequest(
                        "users",
                        3,
                        0,
                        "PUT",
                        "/v3.0/bulk/private",
                        ctx,
                      );
                      request.options = { httpOptions: { timeout: LAMBDA_REQUEST_TIMEOUT } };
                      request.body = { users: items };
                      const resp = await request.send();
                      result = `Updated ${usersArray.length} users`;
                    } catch (err) {
                      ctx.logger.error(
                        `Error when update users on step ${ImportJobSteps.updateUsersData}: `,
                        err,
                      );
                      result = `Updated ${usersArray.length} users with error`;
                    }
                  },
                  100,
                );
              }
              break;
            }
            case ImportJobSteps.orderCards: {
              usersDataForUpdate = {};
              const cardsData = operations.find((item) => item.name === ImportJobSteps.importUsers)
                ?.response?.cardsData;

              if (cardsData && Object.keys(cardsData).length) {
                await CIDUtils.wait(1000);
                operation.status = JobStatus.active;
                operation.progress = {
                  ordered: 0,
                  errored: 0,
                  total: Object.keys(cardsData).length || 0,
                };
                await ImportUsers.updateOperations(ctx, importJob, operations);
                const cardResult: any = await OrderCardsProcess.go(
                  ctx,
                  cardsData,
                  importJob.orgID,
                  importJob,
                  fileName,
                  bucket,
                );
                if (cardResult?.usersCardResult) {
                  const { hasError, downloadURI, usersCardResult } = cardResult;
                  compareUserChanges(usersCardResult);
                  result = { hasError, downloadURI };
                } else {
                  result = cardResult;
                }
              } else {
                operation.status = JobStatus.noOperation;
                await ImportUsers.updateOperations(ctx, importJob, operations);
              }
              break;
            }
            case ImportJobSteps.updateCardsData: {
              operation.status = JobStatus.active;
              await ImportUsers.updateOperations(ctx, importJob, operations);
              if (_.isEmpty(usersDataForUpdate)) {
                operation.status = JobStatus.noOperation;
                await ImportUsers.updateOperations(ctx, importJob, operations);
              } else {
                const usersArray = [];
                for (const userID in usersDataForUpdate) {
                  // @ts-expect-error TS2345
                  usersArray.push({ ...usersDataForUpdate[userID], ID: userID });
                }

                await CIDUtils.forEachBatch(
                  usersArray,
                  async (items) => {
                    try {
                      const request: any = CIDUtils.getLambdaServiceRequest(
                        "users",
                        3,
                        0,
                        "PUT",
                        "/v3.0/bulk/private",
                        ctx,
                      );
                      request.options = { httpOptions: { timeout: LAMBDA_REQUEST_TIMEOUT } };
                      request.body = { users: items };
                      const resp = await request.send();
                    } catch (err) {
                      ctx.logger.error(
                        `Error when update users on step ${ImportJobSteps.updateUsersData}: `,
                        err,
                      );
                    }
                  },
                  100,
                );
                result = `Updated cards for ${usersArray.length} users`;
              }
              break;
            }
            case ImportJobSteps.processEmail: {
              const cardsOperation = operations.find(
                (item) => item.name === ImportJobSteps.orderCards,
              );
              // @ts-expect-error TS18048
              if (cardsOperation.status !== JobStatus.noOperation && !importJob.data.bucket) {
                result = await Emails.go(ctx, importJob, operation.userID);
              } else {
                operation.status = JobStatus.noOperation;
                await ImportUsers.updateOperations(ctx, importJob, operations);
              }
              break;
            }
            default:
              break;
          }

          // Wait for update job via SNS
          await CIDUtils.wait(1000);
          if (result) {
            operation.response = result;
            operation.status =
              result?.hasError || result?.downloadURI
                ? JobStatus.completeWithWarning
                : JobStatus.complete;
            await ImportUsers.updateOperations(ctx, importJob, operations);
          } else {
            if (operation.status !== JobStatus.noOperation) {
              throw ApiResponse.invalidRequest(
                { errorMessage: `No result for operation "${operation.name}"` },
                true,
              );
            }
          }
        } catch (e) {
          ctx.logger.error(`Failed ${operation.name}: `, e);
          await CIDUtils.wait(1000);
          // @ts-expect-error TS2339
          let error = e?.errorMessage || e;
          let status = JobStatus.failed;
          // @ts-expect-error TS18046
          if (e.statusCode === 400) {
            // @ts-expect-error TS18046
            error = CIDUtils.parseIfJSON(e.body)?.errorMessage || CIDUtils.parseIfJSON(e.body);
            // @ts-expect-error TS18046
            status = e.hasError || e.downloadURI ? JobStatus.completeWithWarning : JobStatus.failed;
          }
          operation.response = error;
          operation.status = status;
          await ImportUsers.updateOperations(ctx, importJob, operations);
          if (status === JobStatus.failed) {
            ctx.logger.error(`Skip operation ${operation.name}`, e);
          }
        }
      }

      // Wait for update job via SNS
      await CIDUtils.wait(1000);
      ctx.logger.info(`Success import job ID ${importJob.key}`, importJob);
      const hasError = operations.some((op) =>
        [JobStatus.failed, JobStatus.completeWithWarning].includes(op.status),
      );
      await Utils.updateJobStatus(ctx, importJob, {
        orgID: importJob.orgID,
        key: importJob.key,
        status: hasError ? JobStatus.completeWithWarning : JobStatus.complete,
      });
    } catch (e) {
      ctx.logger.error("Import users process failed: ", {
        error: e,
        job: importJob,
      });
      const cb = async (users: any[] = []) => {
        for (const user of users) {
          if (user.cardOrdering && user.cardOrdering?.status === "pending") {
            const event = { ID: user.ID, cardOrdering: { status: "failed" } };
            await Utils.writeEvent(ctx, "user", "cardOrderingStatus", job.orgID, event);
          }
        }
      };
      // @ts-expect-error TS2345
      await OrderCardsProcess.getOrDoForAllUsersInOrg(ctx, cb);

      await CIDUtils.wait(1000);
      await Utils.updateJobStatus(ctx, job, {
        orgID: job.orgID,
        key: job.key,
        status: JobStatus.failed,
        // @ts-expect-error TS2339
        error: e?.errorMessage || e,
      });
      throw ApiResponse.serverError();
    }
  }

  static async updateCostCenters(ctx, costCentersObject) {
    if (costCentersObject) {
      const request: any = CIDUtils.getLambdaServiceRequest(
        "costcenters",
        3,
        0,
        "PUT",
        "/v3.0/bulk",
        ctx,
      );
      request.options = { httpOptions: { timeout: LAMBDA_REQUEST_TIMEOUT } };
      request.queryParams = { skipevent: true };
      request.body = costCentersObject;
      await request.send();
    }
  }

  static async sendWelcomeEmailsBatch(ctx: IContext, welcomeEmailsUsersList: IUserWelcomeEmail[]) {
    try {
      const request: any = CIDUtils.getLambdaServiceRequest(
        `emails`,
        3,
        0,
        "POST",
        "/v3.0/welcomeemaillist/private",
        ctx,
      );
      request.options = { httpOptions: { timeout: LAMBDA_REQUEST_TIMEOUT } };
      request.queryParams = { orgid: ctx.user.orgID };
      request.checkOrg = true;
      request.body = welcomeEmailsUsersList;
      const response = await request.send();
      let usersForUpdate = {};
      if (Array.isArray(response)) {
        response.forEach(({ userForUpdate, error }, i) => {
          if (userForUpdate) {
            const { ID, ...fieldsForUpdate } = userForUpdate;
            usersForUpdate = {
              ...usersForUpdate,
              [ID]: {
                ...fieldsForUpdate,
              },
            };
          }
          if (error) {
            ctx.logger.warn(
              `Failed sending email to user ${welcomeEmailsUsersList?.[i]?.user?.loginID}`,
              error,
            );
          }
        });
      }
      return usersForUpdate;
    } catch (err) {
      ctx.logger.error("Error in callWelcomeEmailService", { error: err });
      throw ApiResponse.fromError(err);
    }
  }
}
