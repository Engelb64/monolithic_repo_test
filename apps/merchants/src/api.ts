import type { SQSRecord } from "aws-lambda";
import * as _ from "lodash";

import {
  parseMerchantNameAndLocation,
  type IMerchant,
  type TPostMerchantQuery,
} from "@core/center-sdk";
import {
  ApiResponse,
  CIDError,
  RoleCode,
  Utils,
  type Api,
  type IApiResponse,
  type IContext,
} from "@core/common";
import { Trace } from "@core/logger";
import { allMCCs, MCCGroups, type ValidMCC } from "@core/merchants-sdk";
import { LambdaApi, Validators } from "@core/service";

import packageJSON from "../package.json";
import { DEFAULT_SIZE_LIMIT, MongoMerchant } from "./MongoMerchant";
import {
  checkLogo,
  getMechantRuleMatch as getMerchantRuleMatch,
  removeUriQueryParams,
  updateLogo,
} from "./service";

export class API extends LambdaApi {
  constructor(dependencies) {
    super(packageJSON, dependencies);

    /**
     * Endpoint handlers
     */
    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS

    this.on("GET", "/v3.0", API.getMerchants.bind(API));
    this.on("POST", "/v3.0/search", API.queryMerchants.bind(API));
    this.on("POST", "/v3.0", API.createNewMerchant.bind(API));
    this.on("GET", "/v3.0/{merchantID}", API.getMerchantByID.bind(API));
    this.on("GET", "/v3.0/{merchantID}/private", API.getMerchantByIDPrivate.bind(API));
    this.on("GET", "/v3.0/mcc", API.getMCCList.bind(API));
    this.on("GET", "/v3.0/mcc/{mcc}", API.getMCC.bind(API));
    this.on("GET", "/v3.0/mcc/groups", API.getMCCGroups.bind(API));
  }

  async onQueuedMessageEvent(record: SQSRecord, ctx: IContext): Promise<IApiResponse> {
    // Process a few messages at a time as configured in BatchSize in the AWS::Lambda::EventSourceMapping resource
    ctx.logger.verbose("Processing the record:", record);
    const messageId = record.messageId ?? null;
    const msgBody = record.body;
    const body = typeof msgBody === "string" ? JSON.parse(msgBody) : msgBody;

    const eventSourceARN = record.eventSourceARN ?? null;
    if (!eventSourceARN) {
      ctx.logger.error("No event source ARN in the record", { record });
      return ApiResponse.invalidRequest("No event source ARN in the record");
    }
    const messageID = messageId;
    if (messageID) {
      ctx.logger.set("requestid", messageID);
    }
    ctx.requestID = messageID;
    const wrappedEnvelopedBody = body.body ?? null;
    const envelopedBody = _.isString(wrappedEnvelopedBody)
      ? JSON.parse(wrappedEnvelopedBody)
      : wrappedEnvelopedBody;
    switch (true) {
      case eventSourceARN.includes("merchant-logo-update"):
        ctx.logger.verbose("Processing mongo merchant logo update", { body: envelopedBody });
        return await updateLogo(ctx, envelopedBody);
      default:
        ctx.logger.error("Unknown queue source", { record });
    }
    return ApiResponse.notFound();
  }

  static async createNewMerchant(request: Api.IRequest, ctx: IContext) {
    const orgID = _.get(ctx, "user.orgID");
    if (!orgID) {
      return ApiResponse.invalidRequest("Caller doesn't have org ID.");
    }

    const body = request.requestBody as { merchantName?: string };

    const errors: unknown[] = Validators.SchemaValidator.validate(
      body,
      ctx.params?.OpenAPI.definitions.PostMerchant,
    );
    if (errors?.length) {
      ctx.logger.error("invalid parameter(s) passed to create merchant", { error: errors });
      return ApiResponse.invalidParameter("requestBody");
    }

    if (_.isEmpty(body.merchantName)) {
      ctx.logger.error("merchantName parameter is empty.");
      return ApiResponse.invalidParameter("merchantName is empty");
    }

    const friendlyName = body.merchantName || "";

    const regexContainsLetterOrNumber = /[a-zA-Z\d]/;
    if (!regexContainsLetterOrNumber.test(friendlyName)) {
      ctx.logger.error("merchantName parameter must contain at least one letter or number.");
      return ApiResponse.invalidParameter(
        "merchantName parameter must contain at least one letter or number.",
      );
    }

    const merchantData = parseMerchantNameAndLocation(friendlyName);

    const mongoMerchant = new MongoMerchant(ctx);

    const ruleMatch = await getMerchantRuleMatch(ctx, merchantData);
    const merchant = ruleMatch?.ID
      ? await mongoMerchant.getMerchantByID(ruleMatch.ID)
      : await mongoMerchant.getMerchantByName(merchantData.name);

    if (merchant) {
      await checkLogo(ctx, merchant);
      return ApiResponse.ok(merchant.ID);
    }

    // add a new merchant
    const newMerchant = await mongoMerchant.createMerchantIfMissing({
      ID: Utils.newID(),
      name: friendlyName,
      notes: `orgID:${ctx.user.orgID}, userID:${ctx.user.ID} \n`,
      searchable: false,
      keywords: [],
      mcc: null,
    });
    // Temporary disable plaid call
    // if (ctx.params?.MerchantLogoUpdateClient) {
    //   await ctx.params.MerchantLogoUpdateClient.send(newMerchant);
    // }

    ctx.logger.verbose("New merchant created", { newMerchant });
    return ApiResponse.ok(newMerchant.ID);
  }

  static async queryMerchants(request: Api.IRequest, ctx: IContext) {
    const body = request.requestBody as TPostMerchantQuery;

    const errors = Validators.SchemaValidator.validate(
      body,
      ctx.params?.OpenAPI.definitions.PostMerchantQuery,
    );
    if (!_.isEmpty(errors)) {
      ctx.logger.error("invalid parameter(s) passed to merchant query", { error: errors });
      return ApiResponse.invalidParameter("requestBody");
    }

    const limit = _.toNumber(request.queryParams?.limit) || DEFAULT_SIZE_LIMIT;
    const createIfNotFound = request.queryParams?.create_if_not_found === "true";

    const { nameAndLocation, merchantCategoryCode } = body;
    const merchantData = parseMerchantNameAndLocation(nameAndLocation, merchantCategoryCode);

    const ruleMatch = await getMerchantRuleMatch(ctx, merchantData);

    let merchant: IMerchant | null = null;

    const mongoMerchant = new MongoMerchant(ctx);
    if (ruleMatch?.ID) {
      merchant = await mongoMerchant.getMerchantByID(ruleMatch.ID);
      if (!merchant) {
        // There should never be an ID returned from a rule that does not correspond to a merchant record.
        // Log/trace it so we can fix this.
        const errStr = "DB Corrupted: Merchant rule matched ID but no merchant recorded was found";
        const errData = { merchantData, nameResponse: ruleMatch, possibleID: ruleMatch.ID };
        Trace.exception(new CIDError(errStr), { extra: errData });
        ctx.logger.error(errStr, { error: errData });
      }
    }

    const friendlyMcc = merchantCategoryCode;
    const friendlyName = merchantData.submerchantName || merchantData.name;

    if (!merchant) {
      merchant = await mongoMerchant.getMerchantByName(friendlyName);
    }

    if (!merchant && createIfNotFound) {
      const newMerchant: IMerchant = {
        ID: Utils.newID(),
        name: friendlyName,
        notes: `orgID:${ctx.user.orgID}, userID:${ctx.user.ID} \n`,
        searchable: false,
        keywords: [],
        mcc: friendlyMcc ?? null,
      };
      merchant = await mongoMerchant.createMerchantIfMissing(newMerchant);
    }

    const merchants: IMerchant[] = [];
    if (merchant) {
      ctx.logger.verbose("Found existing merchant", { merchant });
      await checkLogo(ctx, merchant, nameAndLocation);
      merchants.push(merchant);
    }

    // Stop pagedCollection from seeing the offset/limit arguments because these are already
    // accounted for by the ElasticSearch query above
    // @ts-expect-error this needs to be looked at
    const noQueryParamsUri = removeUriQueryParams(request.requestURI);

    return ApiResponse.pagedCollection(noQueryParamsUri, merchants, limit, ctx);
  }

  static async getMerchants(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const mccCode = request.queryParams?.mcc;
    const prefix = request.queryParams?.prefix;
    const limit = _.toNumber(request.queryParams?.limit) || DEFAULT_SIZE_LIMIT;
    const bookingType = request.queryParams?.bookingType;

    const keywords = decodeURIComponent(request.queryParams?.keywords ?? "")
      .split(",")
      .filter(Boolean);

    // Prevent non-Center users from scraping all merchants
    const searchAll = request.queryParams?.search_all === "true";
    if (searchAll && !ctx.user.roles.includes(RoleCode.CR)) {
      throw ApiResponse.forbidden();
    }

    const offset = decodeURIComponent(request.queryParams?.offset ?? "");

    ctx.logger.verbose("invoking getMerchants");

    const mongoMerchant = new MongoMerchant(ctx);

    const response = await mongoMerchant.findMerchants({
      offset,
      limit,
      mcc: mccCode,
      prefix,
      searchAll,
      keywords,
      bookingType,
    });

    return ApiResponse.formatPagedCollection(
      request.requestURI ?? "",
      false,
      response.items,
      response?.offset ?? "",
      limit,
      response.totalCount,
      response.backOffset,
    );
  }

  static async getMerchantByID(request: Api.IRequest, ctx: IContext) {
    return API.getMerchantByIDPrivate(request, ctx);
  }

  static async getMerchantByIDPrivate(request: Api.IRequest, ctx: IContext) {
    ctx.logger.verbose("Invoking get Merchant by ID");
    const { merchantID } = request.pathParams ?? {};
    if (!merchantID) {
      throw ApiResponse.invalidParameter("merchantID");
    }

    try {
      const mongoMerchant = new MongoMerchant(ctx);
      const merchant = await mongoMerchant.getMerchantByID(merchantID);
      if (merchant) {
        ctx.logger.verbose("Found existing merchant", { merchant });
        await checkLogo(ctx, merchant);
        return ApiResponse.ok(merchant);
      }
    } catch (err) {
      ctx.logger.error(`Error attempting to find merchant with ID ${merchantID}`, { error: err });
    }

    throw ApiResponse.notFound(`Merchant ${merchantID} not found.`);
  }

  static getMCCGroups(_request: Api.IRequest, _ctx: IContext) {
    return ApiResponse.ok(MCCGroups);
  }

  static getMCCList(_request: Api.IRequest, _ctx: IContext) {
    return ApiResponse.ok(allMCCs);
  }

  static getMCC(request: Api.IRequest, _ctx: IContext) {
    const { mcc } = request.pathParams ?? {};
    if (!mcc) {
      throw ApiResponse.invalidParameter("mcc");
    }
    const mccRecord = allMCCs[mcc as ValidMCC];
    if (!mccRecord) {
      throw ApiResponse.notFound();
    }
    return ApiResponse.ok(mccRecord);
  }
}
