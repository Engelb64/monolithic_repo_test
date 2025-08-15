import _ from "lodash";

import { Utils as CIDUtils, RoleCode, Time, type IContext } from "@core/common";
import { startCSVImportToCSVErrorFilePipeline } from "@core/import-csv";
import { ApiResponse } from "@core/service";

import { Utils } from "../utils";
import { ImportJobSteps, JobStatus, type ICardsResult, type IImportJob } from "../validators";

export class OrderCardsProcess {
  static getBucketName(ctx) {
    const DBEnv = ctx.env.toLowerCase();
    return `cid-${DBEnv}-import-files-3431a703-8001-43f0-b9b1-2fb563b0ba9f`;
  }

  static async getOrDoForAllUsersInOrg(ctx, callback = null, onlyActive = true) {
    const allUsersInOrg = new Map();

    const request = CIDUtils.getLambdaServiceRequest("users", 3, 0, "GET", "/v3.0/private", ctx);
    request.queryParams = {
      archived: !onlyActive,
    };

    const users = await request.send();
    ctx.logger.info("Users retrieved.", users.length);

    if (callback) {
      // @ts-expect-error TS2349
      await callback(users);
    } else {
      users?.forEach((item) => {
        allUsersInOrg.set(item.ID, {
          ID: item.ID,
          firstName: item.firstName,
          lastName: item.lastName,
          emailAddress: item.emailAddress,
          orgID: item.orgID,
          billingAddress: item.billingAddress,
          cardOrdering: item.cardOrdering,
        });
      });
    }
    return allUsersInOrg;
  }

  static async getUsersInfo(ctx, IDs) {
    const users = new Map();
    if (!ctx.user.roles.includes(RoleCode.FM)) {
      ctx.user.roles.push(RoleCode.FM);
    }
    const request = CIDUtils.getLambdaServiceRequest("users", 3, 0, "POST", "/v3.0/batch", ctx);
    request.body = {
      keys: IDs,
    };

    const response = await request.send();
    response?.forEach((item) => {
      users.set(item.ID, {
        ID: item.ID,
        firstName: item.firstName,
        lastName: item.lastName,
        emailAddress: item.emailAddress,
        orgID: item.orgID,
        billingAddress: item.billingAddress,
        cardOrdering: item.cardOrdering,
        roles: item.roles,
      });
    });
    return users;
  }

  static async getCardsByUserIDs(ctx, IDs: string) {
    if (!ctx.user.roles.includes(RoleCode.FM)) {
      ctx.user.roles.push(RoleCode.FM);
    }
    const request: any = CIDUtils.getLambdaServiceRequest("cards", 3, 0, "GET", "/v3.0", ctx);
    request.queryParams = {
      userids: IDs,
    };
    const response = await request.send();
    return response;
  }

  private static async generateErrorFile(ctx, fileName, erroredCards, externalBucket?: string) {
    try {
      let rawsWithErrors = 0;
      let maxCountErr = 1;
      const bucket = externalBucket || OrderCardsProcess.getBucketName(ctx);
      const errFileName = `${fileName.replace(".csv", "")}.error.csv`;
      const errorFileExists = await ctx.params.s3UtilsV2.fileExists(
        bucket,
        externalBucket ? errFileName : `users/${errFileName}`,
      );
      const readFile = errorFileExists ? errFileName : fileName;
      const csvFileReadable = ctx.params.s3UtilsV2.readFileStream(
        bucket,
        externalBucket ? readFile : `users/${readFile}`,
      );

      const keyErrFile = externalBucket
        ? `${fileName.replace(".csv", "")}.order-card-error.csv`
        : `users/cards-without-headers${fileName.replace(".csv", "")}.error.csv`;
      const { stream: writingToS3stream, promise } = ctx.params.s3UtilsV2.uploadStream(
        bucket,
        keyErrFile,
        "application/csv",
      );

      const processor = async (record: any, raw: string) => {
        OrderCardsProcess.preprocessRecord(record);
        let recordErrCount = 0;
        if (record?.error && !_.includes(record.error, "no error")) {
          recordErrCount = _.isArray(record?.error) ? record.error.length : 1;
        }

        const errorObjForRow = erroredCards.find(
          (item) => item?.user?.toLowerCase() === record.emailAddress,
        );
        if (errorObjForRow) {
          if (errorObjForRow?.body) {
            rawsWithErrors++;
            if (maxCountErr < recordErrCount + 1) maxCountErr = recordErrCount + 1;
            const errorString = errorObjForRow.body.includes(",")
              ? `"${errorObjForRow.body}"`
              : errorObjForRow.body;
            return [errorString];
          }
          if (errorObjForRow?.message) {
            rawsWithErrors++;
            if (maxCountErr < recordErrCount + 1) maxCountErr = recordErrCount + 1;
            return [OrderCardsProcess.generateErrorString(errorObjForRow.message)];
          }
        }
        return recordErrCount > 0 ? null : ["no error"];
      };

      // @ts-expect-error TS2345
      await startCSVImportToCSVErrorFilePipeline(csvFileReadable, writingToS3stream, processor, {
        transformHeaders: (headers) => {
          try {
            return OrderCardsProcess.normalizeHeaderCasing(headers);
          } catch (error) {
            ctx.logger.error("Import Users: normalizeHeaderCasing threw an error", error);
            return headers;
          }
        },
        passThroughAllRecords: true,
        transformRaw: (raw) => {
          const recordData = raw.split(",");
          const index = recordData.findIndex((item) => _.isEqual(item.trim(), "no error"));
          if (index > -1) {
            recordData.splice(index, 1);
            raw = recordData.join(",") + "\n";
          }
          return raw;
        },
      });
      await promise;

      if (rawsWithErrors > 0) {
        const downloadURI = await OrderCardsProcess.addErrorHeaders(
          ctx,
          keyErrFile,
          readFile,
          maxCountErr,
          externalBucket,
        );
        return downloadURI;
      }

      return "";
    } catch (e) {
      // @ts-expect-error TS2339
      if (e?.code?.startsWith("CSV")) {
        ctx.logger.error("Invalid item format", e);
        // @ts-expect-error TS2339
        throw ApiResponse.invalidRequest(`Invalid item format at line ${e.lines}`);
      }
      ctx.logger.error("Error during generating error file", e);
      throw e;
    }
  }

  static generateErrorString(errorString) {
    const error = errorString.toLowerCase();
    const finalErrorString = error[0].toUpperCase() + error.slice(1);
    return finalErrorString.includes(",") ? `"${finalErrorString}"` : finalErrorString;
  }

  static preprocessRecord(record) {
    record.emailAddress = record.emailAddress?.toLowerCase();
  }

  static normalizeHeaderCasing(headers: string[]): string[] {
    const headerMap = {};
    ["emailAddress"].forEach((column) => (headerMap[column.toLowerCase()] = column));

    return headers.map((header) => {
      const headerLowerCased = header.toLowerCase();

      if (headerMap.hasOwnProperty(headerLowerCased)) {
        return headerMap[headerLowerCased];
      }

      return header;
    });
  }

  // eslint-disable-next-line max-params
  static async addErrorHeaders(
    ctx: IContext,
    errFileKey: string,
    fileName: string,
    maxCountErr: number,
    externalBucket?: string,
  ): Promise<string> {
    try {
      if (!ctx.params?.s3UtilsV2) {
        throw new Error("ctx.params.s3UtilsV2 should not be empty");
      }

      const updatedFileName = fileName.includes(".error.csv")
        ? fileName.replace(".error.csv", "")
        : fileName.replace(".csv", "");
      const key = externalBucket
        ? `${updatedFileName}.cards-error.csv`
        : `users/cards-${updatedFileName}.error.csv`;
      const bucket = externalBucket || OrderCardsProcess.getBucketName(ctx);

      const csvFileErrReadable = ctx.params.s3UtilsV2.readFileStream(bucket, errFileKey);

      const { stream: writingToS3stream, promise } = ctx.params.s3UtilsV2.uploadStream(
        bucket,
        key,
        "application/csv",
      );
      await startCSVImportToCSVErrorFilePipeline(
        // @ts-expect-error TS2345
        csvFileErrReadable,
        writingToS3stream,
        async () => null,
        {
          passThroughAllRecords: true,
          transformHeaders: (headers) => {
            try {
              let headersList: unknown[] = OrderCardsProcess.normalizeHeaderCasing(headers);
              // @ts-expect-error TS2345
              headersList = headersList.filter((header) => !_.includes(header, "error"));
              //Set error into headers
              const errFields = Array.from({ length: maxCountErr }).fill("error");
              headersList = [...headersList, ...errFields];
              return headersList;
            } catch (error) {
              ctx.logger.error("Import Cards: addErrorHeaders threw an error", error);
              return headers;
            }
          },
        },
      );
      await promise;
      if (fileName.includes(".error.csv")) await ctx.params.s3UtilsV2.deleteFile(bucket, fileName);
      await ctx.params.s3UtilsV2.deleteFile(bucket, errFileKey);
      // @ts-expect-error TS2322
      return ctx.params.s3UtilsV2.getSignedUrl(bucket, "getObject", key);
    } catch (err) {
      // @ts-expect-error TS2339
      if (err?.code?.startsWith("CSV")) {
        ctx.logger.error("Invalid item format", err);
        // @ts-expect-error TS2339
        throw ApiResponse.invalidRequest(`Invalid item format at line ${err.lines}`);
      }
      ctx.logger.error("Error when add error headers: ", err);
      throw err;
    }
  }

  // It happens that the order of cards is successful, but the response is failed by timeout
  // (due to a failure in the system, or a comdata response).
  // To avoid losing cards, we need this handler.
  static async checkOrderCardTimeoutError(
    ctx: IContext,
    err: any,
    items: { cardLimit: number | string; userID: string }[],
    usersCardResult: object,
    cardsResult: ICardsResult,
  ) {
    // Additional waiting for the correct response from cards service
    await CIDUtils.wait(10000);
    const usersErrorReportObj = {};
    // Get cards by cardholderIDs
    const userIDs: string = items?.map((item) => item?.userID)?.join();
    const cards = await OrderCardsProcess.getCardsByUserIDs(ctx, userIDs);
    // Time (10 minutes from current) per filter
    const filterDate = new Date();
    filterDate.setMinutes(filterDate.getMinutes() - 10);
    // check card for users
    for (const { userID } of items) {
      const cardForUser = cards?.items?.find(
        (card) =>
          card?.cardholderID === userID &&
          card?.statusCode === "IssuedInactive" &&
          Time.toISOString(filterDate) <= card?.timeStamp,
      );
      // update user data
      if (_.isEmpty(cardForUser)) {
        usersCardResult[userID] = {
          cardOrdering: { status: JobStatus.failed },
        };
        cardsResult.erroredCards.push({ ...err, body: "Error when adding card to user.", userID });
        usersErrorReportObj[userID] = JobStatus.failed;
      } else {
        usersCardResult[cardForUser?.cardholderID] = {
          cards: [cardForUser?.ID],
          cardOrdering: { status: JobStatus.complete },
        };
        cardsResult.newCards.push(cardForUser);
        usersErrorReportObj[cardForUser?.cardholderID] = JobStatus.complete;
      }
    }
    ctx.logger.info("Users result after timeout error:", usersErrorReportObj);
  }

  static async updateCardJobStatus(
    ctx: IContext,
    jobData: IImportJob,
    cardsResult: ICardsResult,
    total: number,
  ) {
    // @ts-expect-error TS18048
    const { operations } = jobData.data;
    const operation = operations.find((operation) => operation.name === ImportJobSteps.orderCards);
    operation.progress = {
      ordered: cardsResult.newCards.length,
      errored: cardsResult.erroredCards.length,
      total,
    };
    await CIDUtils.wait(1000);
    await Utils.updateJobStatus(
      ctx,
      { orgID: jobData.orgID },
      {
        orgID: jobData.orgID,
        key: jobData.key,
        data: {
          operations,
        },
      },
    );
  }

  static async go(
    ctx: IContext,
    cardsData: Record<
      string,
      { cardLimit: number; cardLock?: string; limitFrequency?: string; templateID?: string }
    >,
    orgID: string,
    jobData: IImportJob,
    fileName: string,
    externalBucket?: string,
  ) {
    try {
      ctx.logger.info(`Card ordering for org id = ${orgID}`);
      const usersRequestedCards = cardsData
        ? Object.keys(cardsData).map((key) => ({
            userID: key,
            cardLimit: cardsData[key]?.cardLimit,
            cardLock: cardsData[key]?.cardLock,
            limitFrequency: cardsData[key]?.limitFrequency,
            templateID: cardsData[key]?.templateID,
          }))
        : [];

      const users = await OrderCardsProcess.getUsersInfo(ctx, Object.keys(cardsData));
      ctx.logger.info(`Found ${users.size} users in org ${orgID}`);
      if (!users.size) {
        ctx.logger.warn(`Failed getting users in org ${orgID}`);
        return "No users found";
      }
      const cardsResult: ICardsResult = {
        newCards: [],
        erroredCards: [],
        hasError: false,
        downloadURI: "",
      };

      let usersCardResult = {};
      await CIDUtils.forEachBatch(
        usersRequestedCards,
        async (items) => {
          const reqBody = [];
          items?.forEach(({ userID, cardLimit, cardLock, limitFrequency, templateID }) => {
            const userInfo = users.get(userID);
            if (userInfo) {
              if (userInfo.billingAddress) {
                const isNullBillingAddress = Object.keys(userInfo.billingAddress).every((item) => {
                  return userInfo.billingAddress[item] === null;
                });
                if (isNullBillingAddress) {
                  delete userInfo.billingAddress;
                } else {
                  Object.keys(userInfo.billingAddress).forEach((item) => {
                    if (userInfo.billingAddress[item] === null) {
                      userInfo.billingAddress[item] = "";
                    }
                  });
                }
              }
              const body = {
                ...userInfo,
                cardLimit,
                cardLock: cardLock || undefined,
                limitFrequency: limitFrequency || undefined,
                templateID: templateID || undefined,
              };
              // @ts-expect-error TS2345
              reqBody.push(body);
            } else {
              cardsResult.erroredCards.push({ user: userID, message: "Failed getting user" });
            }
          });
          ctx.logger.verbose("Body for /v3.0/bulk request", reqBody);
          if (!reqBody.length) {
            ctx.logger.error("Empty request for card ordering");
            throw new Error("Empty request for card ordering");
          }

          const request: any = CIDUtils.getLambdaServiceRequest(
            "cards",
            3,
            0,
            "POST",
            "/v3.0/bulk",
            ctx,
          );
          request.options = { httpOptions: { timeout: 30000 } };
          request.body = reqBody;
          request.queryParams = { orgid: orgID, includecardsobj: true, skipevent: true };
          try {
            const { result, errors, usersCardObject } = await request.send();

            if (usersCardObject) usersCardResult = { ...usersCardResult, ...usersCardObject };
            result?.length && cardsResult.newCards.push(...result);
            errors?.length && cardsResult.erroredCards.push(...errors);

            result.forEach((card) => {
              usersCardResult[card.cardholderID] = {
                cards: usersCardResult[card.cardholderID],
                cardOrdering: { status: JobStatus.complete },
              };
            });
            errors.forEach((err) => {
              usersCardResult[err.userID] = {
                cards: usersCardResult[err.userID],
                cardOrdering: { status: JobStatus.failed },
              };
            });

            await OrderCardsProcess.updateCardJobStatus(
              ctx,
              jobData,
              cardsResult,
              Object.keys(cardsData).length,
            );
          } catch (err) {
            ctx.logger.error("Error when adding cards to users: ", { err, items });
            // @ts-expect-error TS2339
            if (err?.message?.includes("Connection timed out")) {
              await OrderCardsProcess.checkOrderCardTimeoutError(
                ctx,
                err,
                items,
                usersCardResult,
                cardsResult,
              );
              await OrderCardsProcess.updateCardJobStatus(
                ctx,
                jobData,
                cardsResult,
                Object.keys(cardsData).length,
              );
              return;
            } else {
              // @ts-expect-error TS2339
              if (!cardsResult?.erroredCards?.find((item) => item?.userID === reqBody[0]?.ID)) {
                const errorUsers = reqBody.map((user) => ({
                  // @ts-expect-error TS2698
                  ...err,
                  body: "Error when adding card to user.",
                  // @ts-expect-error TS2339
                  user: user?.emailAddress,
                  // @ts-expect-error TS2339
                  userID: user?.ID,
                }));
                cardsResult.erroredCards.push(...errorUsers);
              }
              for await (const user of reqBody) {
                // @ts-expect-error TS2339
                const event = { ID: user.ID, cardOrdering: { status: JobStatus.failed } };
                await Utils.writeEvent(ctx, "user", "cardOrderingStatus", orgID, event);
              }
              const usersCount = cardsResult?.erroredCards?.length + cardsResult?.newCards?.length;
              if (
                usersRequestedCards?.length === usersCount &&
                Object.keys(usersCardResult).length === 0
              ) {
                throw err;
              }
            }
          }
        },
        10,
      );
      ctx.logger.info(
        `Ordered ${cardsResult.newCards.length} cards, unsuccessfully - ${cardsResult.erroredCards.length} cards`,
      );
      ctx.logger.verbose("Results of card ordering", JSON.stringify(cardsResult));
      if (cardsResult?.erroredCards?.length) {
        cardsResult.hasError = true;
        cardsResult.downloadURI = await OrderCardsProcess.generateErrorFile(
          ctx,
          fileName,
          cardsResult.erroredCards,
          externalBucket,
        );
        // create error file and return downloadURI as well
      }
      return {
        hasError: cardsResult?.hasError,
        downloadURI: cardsResult?.downloadURI,
        usersCardResult,
      };
    } catch (err) {
      ctx.logger.error("Failed Users Import with error: ", err);
      throw err;
    }
  }
}
