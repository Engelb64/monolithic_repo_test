/**
 * Name:            api.ts
 * Copyright:       Copyright 2015 - 2022 Center ID, All Rights Reserved
 * Description:     This file contains a class named API. the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME OR MODIFY THIS FILE!
 * Usage:
 *                  1. In the class constructor, use the on() method to register your route handlers.
 *                  2. Create one or more methods to handle the API requests registered in step 1.
 *                  3. Specify path path parameter names in curly braces. They are used for route handler matching
 *                     as well as to populate named parameters in the request.pathParams.
 */
import type { SQSRecord } from "aws-lambda/trigger/sqs";
import _ from "lodash";

import {
  DistanceModeType,
  Expenses,
  SUBMITTED_STATUSES,
  Users,
  UtilsService,
  type IExpense,
  type ISmartReceiptsRecord,
} from "@core/center-sdk";
import {
  AccessChecker,
  ApiResponse,
  AWSUtils,
  ContentType,
  getContentExtension,
  Permissions,
  RoleCode,
  Utils,
  type Api,
  type IApiResponse,
  type IContext,
  type IDependencies,
} from "@core/common";
import { getDBClient } from "@core/dynamodb";
import { LambdaApi, Validators } from "@core/service";

import packageJSON from "../package.json";
import { ReceiptGenerator } from "./ReceiptGenerator";
import { Service, type GetThumbnailURIResponse } from "./Service";
import {
  MAPSCREENSHOT_FEATURE,
  SMART_RECEIPT_FEATURE,
  ThumbnailSizeDetails,
  type GetThumbnailUrisType,
  type IImageInfo,
  type MoveAllToBinRequestType,
  type MultiEntityUserOrgs,
  type PostSwapRequestBodyType,
} from "./types";

export class API extends LambdaApi {
  constructor(dependencies: IDependencies) {
    super(packageJSON, dependencies);

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS

    this.on("GET", "/v3.0/deletionuri", this.getDeletionUri.bind(this));
    this.on("DELETE", "/v3.0/deletereceipts", this.deleteReceipts.bind(this));
    this.on("GET", "/v3.0/imageuris", this.getImageUris.bind(this));
    this.on("POST", "/v3.0/thumbnails", this.getThumbnailUris.bind(this));
    // @ts-expect-error this needs to be looked at
    this.on("GET", "/v3.0/uploaduri", this.getUploadUri.bind(this));
    this.on("PUT", "/v3.0/movealltobin_private", this.moveAllToBin.bind(this));
    this.on("POST", "/v3.0/swap", this.swap.bind(this));

    this.on("POST", "/v3.0/smartreceipts", this.createSmartReceipt.bind(this));
  }

  async onQueuedMessageEvent(record: SQSRecord, ctx: IContext): Promise<IApiResponse> {
    // Process a few messages at a time as configured in BatchSize in the AWS::Lambda::EventSourceMapping resource
    ctx.logger.info("Processing the record:", record);
    const messageID = record.messageId ?? null;
    const msgBody = record.body ?? "";
    const body = typeof msgBody === "string" ? JSON.parse(msgBody) : msgBody;
    if (!msgBody) return ApiResponse.invalidRequest("No message body");

    const eventSourceARN = record.eventSourceARN ?? null;
    if (messageID) {
      ctx.logger.set("requestid", messageID);
    }
    ctx.requestID = messageID;
    const wrappedEnvelopedBody = body ?? null;
    const envelopedBody: ISmartReceiptsRecord = _.isString(wrappedEnvelopedBody)
      ? JSON.parse(wrappedEnvelopedBody)
      : wrappedEnvelopedBody;
    if (eventSourceARN.includes("automation-generator")) {
      //TODO - change to verbose after testing
      ctx.logger.info("Processing receipts-automation-generator message", {
        body: envelopedBody,
      });

      const isSmartReceiptEnabled = await Service.getSmartReceiptFlagValue({
        ctx,
        orgID: envelopedBody.orgID,
        userID: envelopedBody.userID,
        toggle: "configure-smart-receipts-generation",
      });

      return isSmartReceiptEnabled
        ? await API.generateSmartReceipt(ctx, envelopedBody)
        : ApiResponse.noContent();
    }
    ctx.logger.error("Unknown queue source", { record });
    return ApiResponse.notFound();
  }

  async createSmartReceipt(request: Api.IRequest, ctx: IContext) {
    const TABLE_NAME = "receipts-automation";
    const { expenseID, orgID } = request.requestBody;

    try {
      const smartReceiptRecord = await getDBClient(ctx).get<ISmartReceiptsRecord>(TABLE_NAME, {
        PK: `EXPENSEID#${expenseID}`,
        SK: `ORGID#${orgID}`,
      });
      if (!smartReceiptRecord) return ApiResponse.notFound();

      await API.generateSmartReceipt(ctx, smartReceiptRecord);
      const { userID } = smartReceiptRecord;
      const path: string = Service.getFilePrefix(orgID!, userID!, expenseID);
      const receiptUri = `cid-${ctx.env}-receipts-9915f5a4-f0c7-4fc6-885d-d6f48db6bb1e/${path}${SMART_RECEIPT_FEATURE}-${expenseID}.png`;
      return ApiResponse.ok({ receiptUri });
    } catch (generationError) {
      ctx.logger.error("generateSmartReceipt error", { generationError });
      throw generationError;
    }
  }

  private static async generateSmartReceipt(
    ctx: IContext,
    smartReceiptRecord: ISmartReceiptsRecord,
  ): Promise<IApiResponse> {
    const receiptHTML = ReceiptGenerator.generateReceiptHTML(ctx, smartReceiptRecord);

    const content = await UtilsService.createFromHTML({
      ctx,
      html: receiptHTML,
      type: "png",
      screenshotElement: "body",
    });

    const { userID, expenseID, orgID } = smartReceiptRecord;
    if (!userID || !orgID) {
      throw new Error("No userID or orgID provided, cannot attach smart receipt");
    }

    const bucket = `cid-${ctx.env}-receipts-9915f5a4-f0c7-4fc6-885d-d6f48db6bb1e`;
    const s3 = AWSUtils.createS3(ctx);
    const path: string = Service.getFilePrefix(orgID, userID, expenseID);
    ctx.logger.verbose(`putting , ${receiptHTML} to s3`);

    try {
      await s3
        .putObject({
          Bucket: bucket,
          Key: `${path}${SMART_RECEIPT_FEATURE}-${expenseID}.png`,
          Body: content,
          ContentType: ContentType.png,
        })
        .promise();
      return ApiResponse.noContent();
    } catch (error) {
      ctx.logger.error("S3.putObject unexpected error.", { error });
      throw error;
    }
  }

  private static getUserIDParam(ctx: IContext, request: Api.IRequest): string | null | undefined {
    const userID = request.queryParams?.userid;

    return (userID && ctx.user.ID === userID) ||
      AccessChecker.callerHasAccess(ctx.user, {
        roles: [RoleCode.FM, RoleCode.EA],
        permissions: [Permissions.expenses.edit],
      })
      ? userID
      : null;
  }

  private static getUserID(ctx: IContext, request: Api.IRequest): string {
    // accept (and prefer) query param if appropriate for current user role
    const userID = API.getUserIDParam(ctx, request);
    return userID || ctx.user.ID;
  }

  private static hasAccess(
    ctx: IContext,
    { userID, expense }: { expense?: IExpense; userID?: string },
  ): boolean {
    // CR has full access, FM and EA have access withing their org
    if (
      AccessChecker.callerHasAccess(ctx.user, {
        roles: [RoleCode.FM, RoleCode.EA, RoleCode.insightsViewer],
        permissions: [Permissions.expenses.read, Permissions.expenses.edit],
      })
    ) {
      return true;
    }

    if (userID) {
      return ctx.user.ID === userID;
    }
    if (expense) {
      return ctx.user.ID === expense.userID;
    }

    return false;
  }

  async getDeletionUri(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    await LambdaApi.applyUserContext(request, ctx);

    let userID: string;

    const fileID = request.queryParams?.fileid;
    const expenseID = request.queryParams?.expenseid;

    if (!fileID) throw ApiResponse.parameterRequired("fileid");

    if (expenseID) {
      ctx.logger.verbose("Validating provided expenseID...");

      //Make sure the expense exists, and get the userID from it. We know it will be valid.
      //This way the client doesn't need to specify the user ID.
      const expense: IExpense = await Expenses.getByID(ctx, {
        expenseID,
        orgID: ctx.user.orgID,
      });
      if (!expense) throw ApiResponse.notFound("Expense doesn't exist.");
      const { userID: expenseUserID } = expense;
      userID = expenseUserID;
    } else {
      ctx.logger.verbose("Validating provided userID...");

      //No expense ID was specified, so we need to know which user this is for.
      //If we can load the user, then we know the userID is valid.

      userID = API.getUserID(ctx, request);
      const user = await Users.getByID_private(userID, ctx);
      if (!user) throw ApiResponse.notFound("User doesn't exist.");
    }

    if (expenseID)
      ctx.logger.verbose(
        `Getting singed URL to delete file ${fileID} from  expense ${expenseID}...`,
      );
    else ctx.logger.verbose(`Getting singed URL to delete unattached file ${fileID}...`);

    const result = await Service.getDeletionURI(ctx, fileID);
    return ApiResponse.ok(result);
  }

  async deleteReceipts(request: Api.IRequest, ctx: IContext) {
    await LambdaApi.applyUserContext(request, ctx);
    const expenseID = request.queryParams?.expenseid;
    const mapScreenshot = _.isEqual(_.get(request, "queryParams.mapscreenshot", "false"), "true");

    if (!expenseID) {
      throw ApiResponse.parameterRequired("expenseid");
    }
    const expense: IExpense = await Expenses.getByID(ctx, {
      expenseID,
      orgID: ctx.user.orgID,
    });
    if (!expense) {
      throw ApiResponse.notFound("Expense doesn't exist.");
    }

    const numDeleted = await Service.deleteRequestedReceipts(ctx, {
      orgID: ctx.user.orgID,
      userID: expense.userID,
      expenseID,
      mapScreenshot,
    });
    if (!numDeleted) {
      ctx.logger.verbose("No receipts found to be deleted", { params: request.queryParams });
    }

    return ApiResponse.noContent();
  }

  async getImageUris(request: Api.IRequest, ctx: IContext) {
    await LambdaApi.applyUserContext(request, ctx);
    const paginated: boolean = request.queryParams!.paginated === "true";
    const expenseID: string | undefined = request.queryParams?.expenseid;
    const fileID: string | undefined = request.queryParams?.fileid;
    const getMeta = !!request.queryParams!.meta; //WARNING! Any non empty string (e.g. "false") will result in metadata being returned in response
    const onlyCount: boolean = Utils.asBool(request.queryParams?.onlycount);
    const getMapScreenshot: boolean = _.isEqual(
      _.get(request, "queryParams.getmapscreenshot", "false"),
      "true",
    );

    let expense: IExpense | undefined;

    let userID = API.getUserIDParam(ctx, request);
    if (expenseID && !userID) {
      // let caller specify userID to save a call to expenses service
      //Make sure the expense exists, and get the userID from it. We know it will be valid.
      //This way the client doesn't need to specify the user ID.
      expense = await Expenses.getByID(ctx, {
        expenseID,
        orgID: ctx.user.orgID,
        skipInjection: true,
      });
      if (!expense) throw ApiResponse.notFound("Expense doesn't exist.");
      const { userID: expenseUserID } = expense;
      userID = expenseUserID;
    } else if (!userID) {
      // if expenseid and userID are not provided, fall back to userID of caller
      userID = ctx.user.ID;
    }

    if (!API.hasAccess(ctx, { userID, expense })) {
      throw ApiResponse.notFound();
    }

    const hasMultiEntityFeatureFlag = ctx.user.hasToggle("multiEntity");

    let multiUsers: MultiEntityUserOrgs[] = [];

    if (hasMultiEntityFeatureFlag && !expenseID) {
      multiUsers = await Service.getMultiEntityUserOrgs(ctx);
      ctx.logger.verbose("Multi-entity response result", { multiUsers });
    }

    if (expenseID) ctx.logger.verbose(`Getting items attached to expense ${expenseID}...`);
    else ctx.logger.verbose("Getting unattached items...");

    let imageInfo: IImageInfo[] = [];

    if (multiUsers.length > 1) {
      for (const user of multiUsers) {
        const info = await Service.getImageURIs(ctx, {
          orgID: user.orgID,
          userID: user.userID,
          expenseID,
          genOriginalLink: !onlyCount,
          genThumbnailLinks: !onlyCount,
          getMeta,
          getMapScreenshot,
          getThumbnailAsData: false,
        });
        imageInfo = [...imageInfo, ...info];
      }
    } else {
      imageInfo = await Service.getImageURIs(ctx, {
        orgID: ctx.user.orgID,
        userID,
        expenseID,
        genOriginalLink: !onlyCount,
        genThumbnailLinks: !onlyCount,
        getMeta,
        getMapScreenshot,
        getThumbnailAsData: false,
      });
    }

    if (!onlyCount && !getMapScreenshot) {
      imageInfo = (imageInfo as IImageInfo[]).filter(
        (imageInfoItem) => !imageInfoItem.fileID?.includes(MAPSCREENSHOT_FEATURE),
      );
    }

    const allowSRView = await Service.getSmartReceiptFlagValue({
      ctx,
      toggle: "configure-smart-receipts-view",
    });

    imageInfo = Service.organizeSmartReceipts(imageInfo as IImageInfo[], allowSRView);

    if (onlyCount) {
      const count = imageInfo.length;
      ctx.logger.verbose("Returning image info length...", { count });
      return ApiResponse.ok({ count });
    }

    //If the user requested a specific file ID, then return just that.
    if (fileID) {
      const match = imageInfo.find((info) => info.fileID === fileID);
      imageInfo = match ? [match] : [];
    }

    if (paginated) {
      let limit = Number.parseInt(request?.queryParams?.limit ?? "");
      if (Number.isNaN(limit)) limit = 25;
      if (limit > 1000) limit = 1000;
      if (limit < 1) limit = 1;

      (imageInfo as IImageInfo[]).forEach((e) => {
        e["ID"] = e.fileID;
      });

      return ApiResponse.pagedCollection(
        // @ts-expect-error this needs to be looked at
        request.requestURI,
        imageInfo,
        limit,
        ctx,
      );
    }

    ctx.logger.verbose("Returning image info...", { imageInfo });

    return ApiResponse.ok(imageInfo);
  }

  async getThumbnailUris(request: Api.IRequest, ctx: IContext) {
    const body = request.requestBody as GetThumbnailUrisType;
    const errors = Validators.SchemaValidator.validate(
      body,
      ctx.params!.OpenAPI.definitions.PostThumbnailsRequestBody,
    );
    if (errors.length !== 0) {
      throw ApiResponse.invalidRequest(errors[0].message as string);
    }
    const { expenses } = body;

    const allowSRView = await Service.getSmartReceiptFlagValue({
      ctx,
      toggle: "configure-smart-receipts-view",
    });

    // Split this up into batches so we don't use up so many S3 connections that AWS starts hanging up.
    const batchResults: GetThumbnailURIResponse[] = [];
    for (const expensesBatch of _.chunk(expenses, 10)) {
      const promises = expensesBatch.map(
        ({ expenseID, userID, getMapScreenshot, getThumbnailAsData }) => {
          if (!API.hasAccess(ctx, { userID })) {
            return { expenseID, thumbnailURI: null };
          }

          return Service.getThumbnailURI(ctx, {
            allowViewSR: allowSRView,
            userID,
            expenseID,
            getMapScreenshot: getMapScreenshot === true,
            getThumbnailAsData: getThumbnailAsData === true,
            // We currently expect all thumbnails in this request to be the medium size
            thumbnailSize: ThumbnailSizeDetails.med,
          });
        },
      );
      batchResults.push(...(await Promise.all(promises)));
    }

    const thumbnailURIs = batchResults.reduce((acc, res) => {
      acc[res.expenseID] = res.thumbnailURI;
      return acc;
    }, {});

    return ApiResponse.ok(thumbnailURIs);
  }

  async swap(request: Api.IRequest, ctx: IContext) {
    try {
      await LambdaApi.applyUserContext(request, ctx);

      const errors = Validators.SchemaValidator.validate(
        request.requestBody,
        ctx.params!.OpenAPI.definitions.PostSwapRequestBody,
      );
      if (errors.length !== 0) throw ApiResponse.invalidRequest(errors[0].message as string);

      const { inputPath, targetPath, contentType } = request.requestBody as PostSwapRequestBodyType;

      const result = await Service.swapReceipts(ctx, { contentType, inputPath, targetPath });

      return ApiResponse.ok(result);
    } catch (err) {
      // CV3-20082 sometimes race condition with spender-agent
      // @ts-expect-error this needs to be looked at
      if (err.statusCode == 404) {
        // @ts-expect-error this needs to be looked at
        return ApiResponse.notFound(err.message as string);
      } else {
        ctx.logger.error("Swap error", { error: err });
        return ApiResponse.serverError();
      }
    }
  }

  async getUploadUri(request: Api.IRequest, ctx: IContext) {
    const allowedReceiptContentTypes = new Set<string>([
      ContentType.pdf,
      ContentType.jpg,
      ContentType.png,
      ContentType.gif,
      ContentType.json,
      "image/jpg", // Android bug fixed 2025-03-12 sends this incorrect value
    ]);

    try {
      await LambdaApi.applyUserContext(request, ctx);

      let userID: string;

      const isTmcReceipt = _.isEqual(_.get(request, "queryParams.istmcreceipt", "false"), "true");
      const isMapScreenshot = _.isEqual(
        _.get(request, "queryParams.mapscreenshot", "false"),
        "true",
      );

      // Note: Do not modify contentType before checking allowed, as it can break HMAC signing
      // if we change it from what the client expects.
      const contentType = request.queryParams?.contenttype;
      if (!contentType) throw ApiResponse.parameterRequired("contenttype");
      const extension = getContentExtension(contentType);
      if (!allowedReceiptContentTypes.has(contentType) || !extension) {
        throw ApiResponse.invalidRequest("Unsupported content type.");
      }

      const expenseID: string | undefined = request.queryParams?.expenseid;
      if (expenseID) {
        ctx.logger.verbose("Validating provided expenseID...");

        //Make sure the expense exists, and get the userID from it. We know it will be valid.
        //This way the client doesn't need to specify the user ID.
        const expense = await Expenses.getByID(ctx, {
          expenseID,
          orgID: ctx.user.orgID,
        });
        if (!expense) throw ApiResponse.notFound("Expense doesn't exist.");
        // Additional check for userID // Fix for CV3-8389
        if (!expense.userID) {
          ctx.logger.error(`userID is undefined for expense ${expenseID}`, { expense });
          throw ApiResponse.serverError();
        }
        const { userID: expenseUserID, isMileage, fields, status } = expense;
        userID = expenseUserID;
        if (isMapScreenshot && SUBMITTED_STATUSES.includes(status)) {
          throw ApiResponse.invalidRequest(`Cannot add map screenshot to ${status} expense`);
        }

        // TODO: Remove this when all mobile users are switched to the version with mileage support CV3-18389
        if (
          ctx.client?.userAgent?.isNative &&
          !ctx.user.hasToggle(`${ctx.client.userAgent.os?.name.toLowerCase()}.mileage.gmaps`) &&
          isMileage &&
          fields?.mileage?.distanceMode === DistanceModeType.Calculated
        ) {
          ctx.logger.error("Can not add a receipt to ‘calculate by route’ mileage expense");
          const errorMessage =
            ctx.client.userAgent.os?.name.toLowerCase() === "android"
              ? "This new feature is not yet available on Android and will be added in a future release."
              : "This field was created with a new version of the app. Upgrade to the latest version to edit this field.";
          throw ApiResponse.upgradeRequired(errorMessage);
        }
      } else {
        ctx.logger.verbose("Validating provided userID...");

        //No expense ID was specified, so we need to know which user this is for.
        //If we can load the user, then we know the userID is valid.
        userID = API.getUserID(ctx, request);
        const user = await Users.getByID_private(userID, ctx);
        if (!user) throw ApiResponse.notFound("User doesn't exist.");
      }
      let fileName: string;
      let fileID = request.queryParams?.fileid;
      const path: string = Service.getFilePrefix(ctx.user.orgID, userID, expenseID);

      if (isMapScreenshot) {
        await Service.deleteRequestedReceipts(ctx, {
          orgID: ctx.user.orgID,
          userID,
          expenseID,
          mapScreenshot: true,
        });
      }

      if (fileID) {
        if (Service.hasIllegalCharacters(fileID)) {
          fileID = encodeURIComponent(fileID);
        }
        //Use the filename passed in.
        fileName = `${path}${fileID}`;
      } else {
        //Generate a new file name.
        fileName = `${path}${Utils.newID()}.${extension}`;
      }

      if (expenseID) {
        if (isTmcReceipt) {
          fileName = `${path}tmc-expense-${expenseID}.${extension}`;
        }
        ctx.logger.verbose(
          `Getting singed URL to upload file ${fileName} attached to expense ${expenseID}...`,
        );
      } else {
        ctx.logger.verbose(`Getting singed URL to upload unattached file ${fileName}...`);
      }

      const result = await Service.getUploadURI(ctx, { fileName, contentType, isMapScreenshot });

      return ApiResponse.ok(result);
    } catch (err) {
      return ApiResponse.isUnexpectedError(err) ? ApiResponse.serverError(err) : err;
    }
  }

  async moveAllToBin(request: Api.IRequest, ctx: IContext) {
    const { orgID, expenseID, userID } = request.requestBody as MoveAllToBinRequestType;

    // Validate
    if (!orgID) throw ApiResponse.parameterRequired("orgID");
    if (!expenseID) throw ApiResponse.parameterRequired("expenseID");
    if (!userID) throw ApiResponse.parameterRequired("userID");

    await Service.moveAllReceiptsToReceiptBin(ctx, { orgID, userID, expenseID });

    return ApiResponse.noContent();
  }
}
