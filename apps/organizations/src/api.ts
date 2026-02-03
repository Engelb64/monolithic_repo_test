/**
 * Name:			api.ts
 * Copyright:	   Copyright 2015 - 2017 Center ID, All Rights Reserved
 * Description:	 This file contains a class named API. the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:		   DO NOT RENAME OR MODIFY THIS FILE!
 * Usage:
 *				  1. In the class constructor, use the on() method to register your route handlers.
 *				  2. Create one or more methods to handle the API requests registered in step 1.
 *				  3. Specify path path parameter names in curly braces. They are used for route handler matching
 *					 as well as to populate named parameters in the request.pathParams.
 */
import type { SNSEvent, SQSRecord } from "aws-lambda";
import _ from "lodash";

import type { ICardProgram, ICardProgramInstance } from "@core/cards-sdk";
import {
  OrgStatus,
  ScheduleCadence,
  type IDwollaFields,
  type IOrganization,
  type IOrgPartners,
  type IStatementArrivedMessage,
} from "@core/center-sdk";
import {
  ApiResponse,
  FeatureTogglesV2,
  isUUID,
  RoleCode,
  Time,
  Utils,
  type Api,
  type IClientVersions,
  type IContext,
} from "@core/common";
import { isDBEventItem, type IDBEventItem } from "@core/dynamodb";
import { LambdaApi, Validators } from "@core/service";
import { QueueType, type SQSClient } from "@core/sqs";

import packageJSON from "../package.json";
import AuthProviderHelper from "./AuthProviderHelper";
import CardPrograms from "./CardPrograms";
import ChatbotHelper from "./ChatbotHelper";
import { DwollaEventHandlerFactory } from "./dwollaEventHandler";
import { Mongo } from "./mongo";
import { OrgUtils } from "./orgUtils";
import travelPartners from "./travelPartners.json";

export class API extends LambdaApi {
  checkOrg = false;

  constructor(dependencies: any) {
    super(packageJSON, dependencies);

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS

    this.on("DELETE", "/v3.0/{organizationID}", API.deleteOrg.bind(this));

    this.on("GET", "/v3.0", API.getOrgs.bind(this));
    this.on("GET", "/v3.0/{organizationID}/private", API._getOrgByID.bind(this));
    this.on("GET", "/v3.0/basicinfo/{organizationID}", API.getBasicOrgInfoByID.bind(this));
    this.on("GET", "/v3.0/{organizationID}", API.getOrgByID.bind(this));

    this.on("GET", "/v3.0/googlemapsapikey", API.getGoogleMapsApiKey.bind(this));

    this.on("POST", "/v3.0", API.createOrg.bind(this));
    this.on("POST", "/v3.0/search/{accountCode}/private", API._queryOrgsByAccountCode.bind(this));
    this.on("POST", "/v3.0/search/orgs/private", API._queryOrgs.bind(this));
    this.on("PUT", "/v3.0/{organizationID}", API.updateOrg.bind(this));
    this.on("PATCH", "/v3.0/{organizationID}/status", API.updateOrgStatus.bind(this));

    //KYC/AML
    this.on("PUT", "/v3.0/{organizationID}/verification", API.kycComplete.bind(this));

    //Endpoints to manage instances of card programs.
    this.on(
      "DELETE",
      "/v3.0/{organizationID}/cardprograms/{instanceID}",
      API.deleteCardProgramInstance.bind(this),
    );
    this.on("GET", "/v3.0/{organizationID}/cardprograms", API.getCardProgramInstances.bind(this));
    this.on("POST", "/v3.0/{organizationID}/cardprograms", API.addCardProgramInstance.bind(this));
    this.on(
      "PUT",
      "/v3.0/{organizationID}/cardprograms/{instanceID}",
      API.updateCardProgramInstanceExpiry.bind(this),
    );
    this.on(
      "PATCH",
      "/v3.0/{organizationID}/cardprograms/{instanceID}",
      API.updateCardProgramInstance.bind(this),
    );

    //this.on("PUT", "/v3.0/{organizationID}/cardprograms/{instanceID}/shippingaddress", API.updateShippingAddress);

    // Dwolla integration
    this.on("GET", "/v3.0/{organizationID}/dwolla", API.getDwollaCustomer.bind(this));
    this.on("POST", "/v3.0/{organizationID}/dwolla", API.addDwollaCustomer.bind(this));
    this.on(
      "PUT",
      "/v3.0/{organizationID}/dwolla/{fundingSourceID}",
      API.addDwollaFundingSource.bind(this),
    );
    this.on(
      "DELETE",
      "/v3.0/{organizationID}/dwolla/{fundingSourceID}",
      API.removeDwollaFundingSource.bind(this),
    );
    this.on("PATCH", "/v3.0/{organizationID}/dwolla", API.updateDwollaCustomer.bind(this));
    this.on("DELETE", "/v3.0/{organizationID}/dwolla", API.orphanDwollaCustomer.bind(this));

    // Multi Entity
    this.on("POST", "/v3.0/search/orgs/multientity/private", API._queryOrgsByIDs.bind(this));
  }

  private static getSource(userAgent = ""): keyof IClientVersions {
    if (userAgent.startsWith("CIDSpendEureka") && userAgent.includes("iOS")) {
      return "ios";
    } else if (userAgent.startsWith("CenterCard") && userAgent.includes("Android")) {
      return "android";
    } else {
      return "web";
    }
  }

  private static async _getGoogleMapsApiKey(
    ctx: IContext,
    src: keyof IClientVersions,
    userAgent: string,
  ): Promise<string> {
    const secretManager = new ctx.params!.SecretsManager!({
      region: ctx.config!.region,
    });
    ctx.logger.verbose(`return ${src} key for User-Agent: ${userAgent}`);

    try {
      const params = { SecretId: `cid-${ctx.env}-google-maps-locations` };
      const response = await secretManager.getSecretValue(params).promise();
      if (response.SecretString == null || response.SecretString == undefined) {
        throw new Error("getSecretValue response is null");
      }
      const apiKeys: IClientVersions = JSON.parse(response.SecretString);
      ctx.logger.verbose("Secret API key retrieved");
      return apiKeys[src]!;
    } catch (error) {
      ctx.logger.error("Failed to acquire or parse secret:", { error });
      throw error;
    }
  }

  static async getGoogleMapsApiKey(request: Api.IRequest, ctx: IContext): Promise<any> {
    try {
      const { headers = {} } = request;
      const userAgent = headers["User-Agent"];
      const src = API.getSource(userAgent);
      const apiKey = await API._getGoogleMapsApiKey(ctx, src, userAgent!);
      return ApiResponse.ok(apiKey);
    } catch (error) {
      ctx.logger.warn("Requested API Key not returned", { error });
      throw ApiResponse.serverError();
    }
  }

  async invokeEventBusEvent(event: SNSEvent, ctx: IContext): Promise<void> {
    const isRedirected = await Utils.redirectEvent(ctx, event);
    if (isRedirected) {
      return;
    }

    ctx.logger.verbose("invokeEventBusEvent START", { event });
    //Parse the message from the payload.
    const sns = event.Records[0]!.Sns;
    const messageID = sns.MessageId;
    if (messageID) {
      ctx.logger.set("requestid", messageID);
    }
    ctx.requestID = messageID;

    const message: IDBEventItem | IStatementArrivedMessage = _.isString(sns.Message)
      ? JSON.parse(sns.Message)
      : sns.Message;

    //
    //NOTE:
    //If the message has an entityType and eventType property, then we know it's an event bus event and
    //we should route it to the onEventBusEvent handler.
    //
    if (isDBEventItem(message)) {
      ctx.logger.verbose("Event bus event received. Determining if we need to act on it.", {
        message,
      });
      const { entityType, eventType, data, key } = message;
      await this.onEventBusEvent(entityType!, eventType, data, key, ctx);
      return;
    }

    ctx.logger.verbose("Process SNS message", { message });

    const { statementType, statementName, orgID, timeStamp } = message;

    // if message contains statemantType it is notification abount credit statement arriving
    if (statementType) {
      ctx.logger.verbose(`Credit statement ${statementType} arrived of org ${orgID}`);

      try {
        await Mongo.updateCreditStatement(ctx, {
          orgID,
          statementType,
          creditStatement: {
            statementName,
            timeStamp,
          },
        });
      } catch (error) {
        ctx.logger.error(
          "Mongodb error - organizations/api.ts/invokeEventBusEvent:updateCreditStatement",
          { error },
        );
        return;
      }
    }

    return;
  }

  async onEventBusEvent(
    entityType: string,
    eventType: string,
    data: any,
    orgID: string,
    ctx: IContext,
  ) {
    ctx.logger.verbose("event bus event received");
    ctx.logger.verbose(`event name ${entityType} && event type ${eventType}`);
    ctx.logger.verbose("event bus event data received", { data });

    switch (entityType) {
      case "organization": {
        const fundingSourceID = data.fundingSource?.id;

        switch (eventType) {
          case "addFundingSource": {
            try {
              await API.addFundingSource(orgID, fundingSourceID, ctx);
            } catch (ex) {
              ctx.logger.error("Failed to add Dwolla funding-source to org in MongoDB", {
                orgID,
                fundingSourceID,
                ex,
              });
            }

            break;
          }

          case "removeFundingSource": {
            try {
              await API.removeFundingSource(ctx, {
                orgID,
                fundingSourceID,
                isCenterInitiated: false,
              });
            } catch (ex) {
              ctx.logger.error("Failed to remove Dwolla funding-source from org in MongoDB", {
                orgID,
                fundingSourceID,
                ex,
              });
            }

            break;
          }
        }

        return;
      }

      default:
        return; // no-op
    }
  }

  isValidTopic(t) {
    return t.startsWith("dwolla-event-") && t.endsWith(".fifo");
  }

  protected async onQueuedMessageEvent(record: SQSRecord, ctx: IContext): Promise<ApiResponse> {
    const sqs: { Message: string; TopicArn: string } = JSON.parse(record.body);
    const topicArn = sqs.TopicArn?.split(":")[5];

    if (this.isValidTopic(topicArn)) {
      const reimbursementData = _.isString(sqs.Message) ? JSON.parse(sqs.Message) : sqs.Message;
      ctx.logger.verbose("Dwolla SQS Invoked on subscribed Org", { reimbursementData });
      if (reimbursementData?.organization?.isActive) {
        const params = reimbursementData.organization;
        if (!params.topic) {
          ctx.logger.error("Dwolla event topic is required!");
        }
        try {
          const handler = DwollaEventHandlerFactory.create(params.topic);
          return await handler.handle(reimbursementData, ctx);
        } catch (error) {
          if (error instanceof Error) {
            ctx.logger.error(error.message);
          }
        }
      }
      return ApiResponse.noContent();
    }
    return ApiResponse.serverError();
  }

  //Standard org endpoints.
  static async createOrg(request: Api.IRequest, ctx: IContext): Promise<any> {
    if (!ctx.user.hasRole(RoleCode.CR)) {
      throw ApiResponse.forbidden();
    }

    const orgID: string = Utils.newID();
    const body = request.requestBody;

    if (!body.name) throw ApiResponse.parameterRequired("name");
    if (body.name.length > 30)
      throw ApiResponse.invalidParameter("name cannot be longer than 30 chars");
    if (!body.currencyCode) throw ApiResponse.parameterRequired("currencyCode");
    if (body.orgID) throw ApiResponse.invalidParameter("orgID");

    const data: IOrganization = {
      ID: orgID,
      name: body.name,
      currencyCode: body.currencyCode,
      fiscalYearStartDate: Time.normalizeDateTime(body.fiscalYearStartDate)!,
      shippingAddress: body.shippingAddress,
      sandbox: body.sandbox ?? false,
      kycAMLComplete: false,
      status: OrgStatus.Active,
      createdOn: new Date().toISOString(),
      cardPrograms: [],
      timeZone: "America/Chicago",
      partnerFields: _.get(body, "partnerFields", {}),
    };

    if (body.verified) {
      data.kycAMLComplete = true;
    }

    try {
      await Mongo.createOrg(ctx, data);
    } catch (err) {
      ctx.logger.error("Mongodb error - organizations/api.ts/createOrg", {
        error: err,
      });
      throw ApiResponse.serverError();
    }

    let enableToggles: string[] = [];
    let disableToggles: string[] = [];

    try {
      const overwrittenToggles = await ctx.queryConfig!("new-org/overwritten-toggles.json");

      Object.keys(overwrittenToggles).forEach((item) => {
        if (overwrittenToggles[item]) {
          enableToggles.push(item);
        } else {
          disableToggles.push(item);
        }
      });
    } catch (err) {
      ctx.logger.verbose("Failed to fetch overwritten toggles", { error: err });
      enableToggles = [];
      disableToggles = [];
    }

    try {
      await FeatureTogglesV2.enableToggles(enableToggles, orgID, ctx);
      await FeatureTogglesV2.disableToggles(disableToggles, orgID, ctx);
    } catch (err) {
      ctx.logger.error(`Error while toggling features for new organization: ${orgID}`, {
        error: err,
      });
    }

    try {
      await AuthProviderHelper.createOrganization(ctx, orgID, data.name);
    } catch (error) {
      ctx.logger.error("Failed to create organization in AuthProvider", { error });
    }

    return ApiResponse.ok({ ID: orgID });
  }

  static async deleteOrg(request: Api.IRequest, ctx: IContext): Promise<any> {
    //Validate the input.
    const orgID = _.get(request, "pathParams.organizationID") as string;
    if (!orgID) return ApiResponse.parameterRequired("organizationID");

    // only CR can delete an org
    if (!ctx.user.hasRole(RoleCode.CR)) {
      throw ApiResponse.forbidden();
    }

    let org;

    try {
      org = await Mongo.getOrgByID(ctx, orgID);
    } catch (err) {
      ctx.logger.error("getOrgByID failed", { error: err });
      throw ApiResponse.serverError();
    }

    if (!org) {
      // name in use
      throw ApiResponse.notFound(`OrgID not found: ${orgID}`);
    }

    try {
      await Mongo.deleteOrg(ctx, orgID);
    } catch (err) {
      ctx.logger.error("Mongodb error - organizations/api.ts/deleteOrg", {
        error: err,
      });
      throw ApiResponse.serverError();
    }

    try {
      await AuthProviderHelper.deleteOrganization(ctx, orgID);
    } catch (error) {
      ctx.logger.error("Failed to delete organization in AuthProvider", { error });
    }

    return ApiResponse.noContent();
  }

  static async getOrgs(request: Api.IRequest, ctx: IContext) {
    const prefix: string = _.get(request, "queryParams.prefix", "").trim();
    const status: string = _.get(request, "queryParams.status", "").trim();
    const accountCode: string = _.get(request, "queryParams.accountcode", "").trim();
    const enriched: boolean = _.get(request, "queryParams.enriched") === "true";
    const tmc = _.get(request, "queryParams.tmc", "");

    // only CR can view all orgs
    let callerOrgOnly = false;
    if (!ctx.user.hasRole(RoleCode.CR)) {
      // non-CR cannot query
      const isQuery = prefix || status || accountCode || enriched || tmc;
      if (isQuery) throw ApiResponse.forbidden();

      callerOrgOnly = true;
    }

    if (enriched) {
      return API.getOrgsEnriched(request, ctx);
    }

    if (!_.isEmpty(status)) {
      const errors = Validators.SchemaValidator.validate(
        { status },
        ctx.params?.OpenAPI.definitions.Status,
      );
      if (errors.length !== 0) throw ApiResponse.invalidRequest(String(errors[0].message));
    }

    try {
      if (tmc) {
        const orgsWithTMC = await Mongo.getOrgsByTMC(ctx, tmc);
        if (orgsWithTMC.length > 0) {
          return ApiResponse.ok({ items: orgsWithTMC });
        } else {
          throw ApiResponse.notFound("No orgs found");
        }
      }
    } catch (err) {
      ctx.logger.error("Error getting organizations with TMC", { error: err });
      return ApiResponse.serverError();
    }
    if ((_.isString(prefix) && prefix.length > 0) || status || accountCode) {
      const limit = Number(_.get(request, "queryParams.limit", 25));
      const orgs = await Mongo.getOrgsByName(ctx, {
        name: prefix,
        limit,
        status: status as OrgStatus,
        accountCode,
      });

      if (orgs.length > 0) {
        return ApiResponse.ok({ items: orgs });
      } else {
        throw ApiResponse.notFound("No orgs found");
      }
    } else if (callerOrgOnly) {
      const singleOrgRequest = _.set(
        _.pick(request, ["headers"]),
        "pathParams.organizationID",
        ctx.user.orgID,
      );
      const singleOrgResponse = await API._getOrgByID(singleOrgRequest, ctx);
      return ApiResponse.pagedCollection(request.requestURI!, [singleOrgResponse.body], 25, ctx);
    } else {
      const orgs = await Mongo.getAllOrgs(ctx);
      return ApiResponse.pagedCollection(request.requestURI!, orgs, 25, ctx);
    }
  }

  // deprecated method
  static async getOrgsEnriched(request: Api.IRequest, ctx: IContext) {
    const prefix: string = _.get(request, "queryParams.prefix", "").trim();
    const status: string = _.get(request, "queryParams.status", "").trim();
    if (!_.isEmpty(status)) {
      const errors = Validators.SchemaValidator.validate(
        { status },
        ctx.params?.OpenAPI.definitions.Status,
      );
      if (errors.length !== 0) throw ApiResponse.invalidRequest(String(errors[0].message));
    }
    let offset: number = _.get(request, "queryParams.offset", 0);

    if (offset < 0) offset = 0;

    const limit = Number(_.get(request, "queryParams.limit", 25));
    const items: any[] = await Mongo.getOrgsByName(ctx, {
      name: prefix,
      limit,
      status: status as OrgStatus,
      skip: offset,
    });
    const total = items.length;
    for (const org of items) {
      org.counts = {
        users: await OrgUtils.getCountInOrg(ctx, { entity: "users", orgID: org.ID, path: "" }),
        costcenters: await OrgUtils.getCountInOrg(ctx, {
          entity: "costcenters",
          orgID: org.ID,
          path: "",
        }),
        generalledger: await OrgUtils.getCountInOrg(ctx, {
          entity: "generalledger",
          orgID: org.ID,
          path: "",
        }),
        expensetypes: await OrgUtils.getCountInOrg(ctx, {
          entity: "expenses",
          orgID: org.ID,
          path: "/expensetypes",
        }),
      };
    }
    const result = {
      total,
      items,
    };

    return ApiResponse.ok(result);
  }

  // private endpoint - no auth required
  static async _queryOrgs(request: Api.IRequest, ctx: IContext) {
    const status: string = _.get(request, "queryParams.status");
    if (!_.isEmpty(status)) {
      const errors = Validators.SchemaValidator.validate(
        { status },
        ctx.params?.OpenAPI.definitions.Status,
      );
      if (errors.length !== 0) throw ApiResponse.invalidRequest(String(errors[0].message));
    }

    let limit: number | undefined = Number(_.get(request, "queryParams.limit", 10));
    const skip = Number(_.get(request, "queryParams.skip", 0));
    const returnOrgIDsOnly = Utils.asBool(_.get(request, "queryParams.orgidsonly", "false"));
    if (limit === -1) limit = undefined; // limit -1 means to get all
    const data = await Mongo.getOrgsByName(ctx, {
      limit,
      status: status as OrgStatus,
      skip,
      isProjectingOnlyIDs: returnOrgIDsOnly,
    });
    if (data.length > 0) {
      return returnOrgIDsOnly ? ApiResponse.ok(data.map((e) => e.ID)) : ApiResponse.ok(data);
    } else {
      throw ApiResponse.notFound("Organizations found: " + data.length);
    }
  }

  // private endpoint - no auth required
  static async _queryOrgsByAccountCode(request: Api.IRequest, ctx: IContext) {
    const accountCode: string = _.get(request, "pathParams.accountCode");
    if (!accountCode) {
      throw ApiResponse.parameterRequired("accountCode");
    }

    const orgs = await Mongo.getOrgsByAccountCode(ctx, accountCode);
    if (orgs.length > 0) {
      return ApiResponse.ok(orgs[0]);
    } else {
      throw ApiResponse.notFound(accountCode);
    }
  }

  static async _getBasicOrgInfoByID(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<{ ID: string; name: string }> {
    const orgID = request.pathParams?.organizationID;
    if (!orgID) throw ApiResponse.parameterRequired("organizationID");
    try {
      const response: IOrganization | null = await Mongo.getOrgByID(ctx, orgID);
      if (!response) {
        throw ApiResponse.notFound(orgID);
      }
      const { ID, name } = response;
      return { ID, name };
    } catch (err) {
      ctx.logger.error(`Failed to fetch org name for ID: ${orgID}`, {
        error: err,
      });
      throw ApiResponse.serverError();
    }
  }

  /**
   * internal - no verification
   */
  static async _getOrgByID(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const orgID = request.pathParams?.organizationID;
    const tmc = _.get(request, "queryParams.tmc");
    let org: IOrganization;

    try {
      org = await Mongo.getOrgByID(ctx, orgID!);
    } catch (err) {
      ctx.logger.error("Mongodb error - organizations/api.ts/_getOrgByID", {
        error: err,
      });
      throw ApiResponse.serverError();
    }

    if (!org) {
      throw ApiResponse.notFound(orgID);
    }
    if (!org.status) {
      org.status = OrgStatus.Active;
    }

    const userAgent = request.headers?.["User-Agent"];
    const src = API.getSource(userAgent);
    const includeGoogleMapsApiKey = Utils.asBool(
      _.get(request, "queryParams.includegooglemapsapikey", src === "web" ? "false" : "true"),
    );
    if (includeGoogleMapsApiKey) {
      try {
        org.googleApiKey = await API._getGoogleMapsApiKey(ctx, src, userAgent!);
      } catch {
        ctx.logger.warn("unable to find google api key for org");
        throw ApiResponse.serverError();
      }
    }

    if (ctx.user.hasToggle("chatbot")) {
      try {
        org.chatbotConfig = await ChatbotHelper.getConfig(ctx);
      } catch {
        ctx.logger.warn("unable to find chatbot config for org");
        throw ApiResponse.serverError();
      }
    }

    const tmcs: IOrgPartners = _.get(org, "partnerFields", {});
    if (_.isNil(tmcs)) {
      return ApiResponse.ok(org);
    }

    const enrichedTMCs: IOrgPartners = {};
    const partnerPool = travelPartners[ctx.env];

    for (const [partnerName, partnerData] of Object.entries(tmcs)) {
      const travelPartner = partnerPool[partnerName];
      enrichedTMCs[partnerName] = travelPartner
        ? {
            // Comes from travelPartner.json
            icon: travelPartner.icon as string,
            ssoLink: travelPartner.ssoLink as string,
            label: travelPartner.label as string,
            urlPolicyiFrame: travelPartner.urlPolicyiFrame as string,
            // User input
            name: partnerData?.name as string,
            //@ts-expect-error - legacy error
            orgID: partnerData?.orgID as string,
            //@ts-expect-error - legacy error
            legalEntityID: partnerData?.legalEntityID as string,
          }
        : partnerData;
    }

    org.partnerFields = enrichedTMCs;
    if (org.partnerFields[tmc]) {
      const tmcOrg = await OrgUtils.getTmcOrg(ctx, tmc, org.ID);
      if (tmcOrg) {
        return ApiResponse.ok(tmcOrg);
      }
    }
    return ApiResponse.ok(org);
  }

  static async _queryOrgsByIDs(request: Api.IRequest, ctx: IContext) {
    const { orgIDs, properties } = request.requestBody;

    if (!orgIDs) throw ApiResponse.parameterRequired("orgIDs");
    if (!Array.isArray(orgIDs)) {
      throw ApiResponse.invalidRequest("orgIDs must be an array");
    }
    for (const orgID of orgIDs) {
      if (!isUUID(orgID)) {
        throw ApiResponse.invalidRequest("Values in orgIDs must be formatted as UUIDs");
      }
    }

    if (properties?.length && !properties.includes("ID")) {
      // Always add ID to requested props just in case
      properties.push("ID");
    }

    const orgs = await Mongo.getOrgsByIDs(ctx, orgIDs);
    if (orgs.length > 0) {
      if (properties) {
        return ApiResponse.ok(orgs.map((org) => _.pick(org, properties)));
      }
      return ApiResponse.ok(orgs);
    } else {
      throw ApiResponse.notFound("Organizations not found.");
    }
  }

  static async getBasicOrgInfoByID(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const { name, ID } = await API._getBasicOrgInfoByID(request, ctx);
    return ApiResponse.ok({ name, ID });
  }

  /**
   * public endpoint - verifies caller orgID
   */
  static async getOrgByID(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const orgID = _.get(request, "pathParams.organizationID") as string;
    if (ctx.user.orgID != orgID && !ctx.user.hasRole(RoleCode.CR)) {
      // must be CR to access org that is not yours
      throw ApiResponse.forbidden();
    }
    return API._getOrgByID(request, ctx);
  }

  //Card Program Instance endpoints. //
  static async addCardProgramInstance(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const body = request.requestBody;
    const accountCode = _.get(body, "comdataID.accountCode");
    const customerID = _.get(body, "comdataID.customerID");
    if (body.comdataID) {
      body.comdataID.accountCode = accountCode.trim();
      body.comdataID.customerID = customerID.trim();
    }
    const instanceID = body.comdataID
      ? `${body.comdataID.accountCode}|${body.comdataID.customerID}`
      : Utils.newID();
    const orgID = request.pathParams?.organizationID;
    if (ctx.user.orgID != orgID && !ctx.user.hasRole(RoleCode.CR)) {
      // must be CR to access org that is not yours
      throw ApiResponse.forbidden();
    }

    const validator = new CardProgramRequestValidator(ctx.params?.OpenAPI);
    await validator.validate(body);

    let org;

    try {
      org = await Mongo.getOrgByID(ctx, orgID!);
    } catch (err) {
      ctx.logger.error("getOrgByID failed", { error: err });
      throw ApiResponse.serverError();
    }

    if (!org) {
      ctx.logger.warn("Org not found", { orgID });
      throw ApiResponse.notFound(orgID);
    }

    if (!org.kycAMLComplete) {
      throw ApiResponse.invalidRequest("KYC/AML verification is not complete.");
    }

    if (accountCode) {
      const results = await Mongo.getOrgsByAccountCode(ctx, accountCode.trim());
      const existingOrg = results?.[0] || null;

      if (existingOrg) {
        throw ApiResponse.invalidParameter(
          `accountCode ${accountCode.trim()} already in use by ${existingOrg.name} (${
            existingOrg.ID
          })`,
        );
      }
    }

    if (customerID) {
      const results = await Mongo.getOrgsByCustomerID(ctx, customerID.trim());
      const existingOrg = results?.[0] || null;

      if (existingOrg) {
        throw ApiResponse.invalidParameter(
          `customerID ${customerID.trim()} already in use by ${existingOrg.name} (${
            existingOrg.ID
          })`,
        );
      }
    }

    // necessary for inter-lambda calls
    ctx.user.orgID = orgID!;
    const cardProgram: ICardProgram = await OrgUtils.getCardProgram(body.programID, ctx);

    if (
      (cardProgram.type === "credit" && !body.comdataID) ||
      (cardProgram.type !== "credit" && body.comdataID)
    ) {
      throw ApiResponse.invalidRequest(
        `A card program of type ${cardProgram.type} must ${
          body.comdataID ? "not" : ""
        } have comdataID in the request.`,
      );
    }

    const data: ICardProgramInstance = {
      //Base Card Program Instance Properties
      ID: instanceID,
      name: cardProgram.name,
      programID: cardProgram.ID,

      //Bank Setup Properties
      bankSetup: {
        error: undefined,
        infoEntered: false,
        name: undefined,
        pennyTransfersVerified: false,
      },

      //Card Program Enablement & Disablement Properties
      active: true,
      issueCards: true,
    };

    try {
      const req = Utils.getLambdaServiceRequest(
        "cards",
        3,
        0,
        "POST",
        "/v3.0/customerexpiration",
        ctx,
      );
      req.body = { accountCode, customerID };

      const response = await req.send().catch((err) => {
        ctx.logger.error("Failed to get expiration date from cards", { error: err });
        return null;
      });
      data["expirationYYMM"] = response.expirationYYMM;
    } catch (err) {
      ctx.logger.error("Failed to get expiration date from Comdata", { error: err });
    }

    if (body.comdataID) {
      if (body.defaultLimitProfile) {
        const pattern = /^[\d]{3}$/;
        if (!pattern.test(body.defaultLimitProfile)) {
          throw ApiResponse.invalidRequest(
            `The defaultLimitProfile ${body.defaultLimitProfile} is invalid. Should be a zero padded 3 digit number.`,
          );
        }
        data.defaultLimitProfile = body.defaultLimitProfile;
      }
      data.comdataID = body.comdataID;
    }

    try {
      await Mongo.addCardProgram(ctx, orgID!, data);
    } catch (err) {
      ctx.logger.error("Mongodb error - organizations/api.ts/addCardProgramInstance", {
        error: err,
      });
      throw ApiResponse.serverError();
    }

    try {
      const sqsClient: SQSClient = ctx.params!.CardReissuanceClient;

      await sqsClient.send({
        action: "create",
        params: { orgID, cardProgramID: instanceID },
      });
    } catch (err) {
      ctx.logger.error("Failed to send card reissuance message", { error: err });
    }

    return ApiResponse.ok({
      ID: instanceID,
      uri: `${ctx.config?.uris?.baseV2}/organizations/v3.0/${orgID}/cardprograms/${instanceID}`,
    });
  }

  static async updateCardProgramInstance(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<ApiResponse> {
    const rawInstanceID = request.pathParams?.instanceID;
    if (!rawInstanceID) {
      throw ApiResponse.invalidRequest("instanceID is required.");
    }

    const orgID = request.pathParams?.organizationID;
    if (!orgID) {
      throw ApiResponse.invalidRequest("organizationID is required.");
    }

    const instanceID = decodeURIComponent(rawInstanceID);
    const body = request.requestBody;

    if (!ctx.user.hasRole(RoleCode.CR)) {
      // only CR users can do that
      throw ApiResponse.forbidden();
    }

    const validator = new PartialUpdateCardProgramRequestValidator(ctx.params?.OpenAPI);
    await validator.validate(body);

    if (body.overwrittenAccFunding && !("isPrefunded" in body)) {
      throw ApiResponse.invalidRequest(
        "isPrefunded is required when overwrittenAccFunding is true.",
      );
    }

    const org = await Mongo.getOrgByID(ctx, orgID);

    if (!org) {
      throw ApiResponse.notFound(orgID);
    }

    const instance = org.cardPrograms.find((e) => e.ID === instanceID);

    if (!instance) {
      throw ApiResponse.invalidRequest("Invalid card program instance ID.");
    }

    const data = {
      ID: instanceID,
      overwrittenAccFunding: body.overwrittenAccFunding,
      isPrefunded: body.isPrefunded,
    };

    try {
      await Mongo.updateCardProgram(ctx, {
        orgID,
        cardProgramID: instanceID,
        updates: data,
      });
    } catch (err) {
      ctx.logger.error("Mongodb error - organizations/api.ts/deleteCardProgramInstance", {
        error: err,
      });
      throw ApiResponse.serverError();
    }

    return ApiResponse.noContent();
  }

  static async deleteCardProgramInstance(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<ApiResponse> {
    const rawInstanceID = request.pathParams?.instanceID;
    if (!rawInstanceID) {
      throw ApiResponse.invalidRequest("instanceID is required.");
    }

    const orgID = request.pathParams?.organizationID;
    if (!orgID) {
      throw ApiResponse.invalidRequest("organizationID is required.");
    }

    const instanceID = decodeURIComponent(rawInstanceID);

    if (!ctx.user.hasRole(RoleCode.CR)) {
      // only CR users can do that
      throw ApiResponse.forbidden();
    }

    const org = await Mongo.getOrgByID(ctx, orgID);
    if (!org) {
      throw ApiResponse.notFound(orgID);
    }

    const instance = org.cardPrograms.find((e) => e.ID === instanceID);
    if (!instance) {
      throw ApiResponse.invalidRequest("Invalid card program instance ID.");
    }

    try {
      await Mongo.deleteCardProgram(ctx, orgID, instanceID);
    } catch (err) {
      ctx.logger.error("Mongodb error - organizations/api.ts/deleteCardProgramInstance", {
        error: err,
      });
      throw ApiResponse.serverError();
    }

    return ApiResponse.noContent();
  }

  static async getCardProgramInstances(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const orgID = request.pathParams?.organizationID;

    if (ctx.user.orgID != orgID && !ctx.user.hasRole(RoleCode.CR)) {
      // must be CR to access org that is not yours
      throw ApiResponse.forbidden();
    }

    let cardPrograms;

    try {
      cardPrograms = await Mongo.getCardPrograms(ctx, orgID!);
    } catch (err) {
      ctx.logger.error("Mongodb error - organizations/api.ts/getCardProgramInstances", {
        error: err,
      });
      throw ApiResponse.serverError();
    }

    // shape them for v3.0 correctness
    const data = cardPrograms.map((cardProgram) => ({
      ID: cardProgram.ID,
      active: cardProgram.active,
      issueCards: cardProgram.issueCards,
      name: cardProgram.name,
      programID: cardProgram.programID,
      masterFundingAccountReferenceID: cardProgram.masterFundingAccountReferenceID,
      type: cardProgram.type,
      comdataID: cardProgram.comdataID,
      defaultLimitProfile: cardProgram.defaultLimitProfile,
    }));

    return ApiResponse.ok(data);
  }

  static async kycComplete(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    //EUR-2295
    const orgID = request.pathParams?.organizationID;

    if (!ctx.user.hasRole(RoleCode.CR)) {
      // must be CR to set KYC
      throw ApiResponse.forbidden();
    }

    try {
      await Mongo.kycComplete(ctx, orgID!);
    } catch (err) {
      ctx.logger.error("Mongodb error - organizations/api.ts/kycComplete", {
        error: err,
      });
      throw ApiResponse.serverError();
    }

    return ApiResponse.noContent();
  }

  static async updateOrg(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const orgID = request.pathParams?.organizationID;
    let skipEvent = _.get(request, "queryParams.skipevent");
    skipEvent = skipEvent ? Utils.asBool(skipEvent) : undefined;

    if (ctx.user.orgID != orgID && !ctx.user.hasRole(RoleCode.CR)) {
      // must be CR to access org that is not yours
      throw ApiResponse.forbidden();
    }

    if (!orgID) {
      ctx.logger.error("No organizationID posted!");
      throw ApiResponse.invalidRequest("No organizationID posted!");
    }

    if (!request.requestBody || _.keys(request.requestBody).length == 0) {
      ctx.logger.error("PUT contains no body");
      throw ApiResponse.invalidRequest("No body provided");
    }

    let org;

    try {
      org = await Mongo.getOrgByID(ctx, orgID);
    } catch (err) {
      ctx.logger.error("getOrgByID error - updateOrg", { error: err });
      throw ApiResponse.serverError();
    }

    if (!org) {
      throw ApiResponse.notFound(orgID);
    }

    if (request.requestBody.createdOn && request.requestBody.createdOn != org.createdOn) {
      ctx.logger.error("PUT contains new created date");
      throw ApiResponse.invalidRequest("Cannot change org creation date");
    }

    if (request.requestBody.timeZone) {
      try {
        if (OrgUtils.isValidTimeZone(request.requestBody.timeZone)) {
          ctx.logger.verbose("Setting a new time zone on the org");
        } else {
          // https://www.iana.org/time-zones
          ctx.logger.error("Wrong time zone format");
          throw ApiResponse.invalidRequest(
            "Wrong time zone format. See: https://en.wikipedia.org/wiki/List_of_tz_database_time_zones",
          );
        }
      } catch (err) {
        // Probably won't ever see this, but it can occur with process.env.TZ set to
        // something unexpected like '/usr/share/zoneinfo/America/Los_Angeles'
        ctx.logger.error(String(err), { error: err });
        throw ApiResponse.serverError();
      }
    }

    const body = request.requestBody;
    if (body.partnerFields) {
      if (typeof body.partnerFields !== "object") {
        throw ApiResponse.invalidRequest("partnerFields must be an object");
      }
      const partnerFields = org.partnerFields ? _.cloneDeep(org.partnerFields) : {};
      const partnerFldsErr: string[] = [];
      for (const partnerName in body.partnerFields) {
        const partnerInfo = body.partnerFields[partnerName];
        const orgPartnerInfo = partnerFields[partnerName];

        if (partnerName === "dwolla") {
          if (!!partnerInfo && !!orgPartnerInfo?.customerID) {
            ["isDailyScheduleAllowed", "isNextDayPaymentAllowed"].forEach((f) => {
              if (f in partnerInfo) {
                orgPartnerInfo[f] = partnerInfo[f];
              }
            });
          }

          if (
            partnerInfo?.paymentSchedule?.cadence === ScheduleCadence.Daily &&
            !partnerInfo.isDailyScheduleAllowed
          ) {
            orgPartnerInfo.paymentSchedule.cadence = ScheduleCadence.FirstAndFifteenth;
          }
        } else {
          if (partnerInfo == null) {
            delete partnerFields[partnerName];
          } else {
            partnerFields[partnerName] = partnerInfo;
            if (!partnerInfo.name) partnerFldsErr.push(`${partnerName}: name must be provided`);
            if (!partnerInfo.orgID) partnerFldsErr.push(`${partnerName}: orgID must be provided`);
          }
        }
      }
      body.partnerFields = partnerFields;
    }

    const updatableFields = [
      "name",
      "fiscalYearStartDate",
      "stakeholderID",
      "programID",
      "timeZone",
      "shippingAddress",
      "partnerFields",
      "currencyCode",
    ];

    const data = {};
    _.each(updatableFields, (fieldName) => {
      if (body[fieldName] && !_.isEqual(org[fieldName], body[fieldName])) {
        const oldField = JSON.stringify(org[fieldName]);
        const newField = JSON.stringify(body[fieldName]);
        ctx.logger.verbose(
          `${orgID}: field ${fieldName} value changed from ${oldField} to ${newField}`,
        );
        data[fieldName] = body[fieldName];
      }
    });
    if (!_.isEmpty(data)) {
      try {
        await Mongo.updateOrg(ctx, { orgID, data, skipEvent });
      } catch (err) {
        ctx.logger.error("Mongodb error - organizations/api.ts/updateOrg", {
          error: err,
        });
        throw ApiResponse.serverError();
      }
    }

    try {
      await AuthProviderHelper.updateOrganization(ctx, orgID, data["name"] ?? org.name);
    } catch (error) {
      ctx.logger.error("Failed to update organization in AuthProvider", { error });
    }

    return ApiResponse.noContent();
  }

  static async updateCardProgramInstanceExpiry(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<ApiResponse> {
    const orgID = request.pathParams?.organizationID;

    if (!orgID) {
      ctx.logger.error("No organizationID posted!");
      throw ApiResponse.invalidRequest("No organizationID posted!");
    }
    const rawInstanceID = request.pathParams?.instanceID;
    if (!rawInstanceID) {
      throw ApiResponse.invalidRequest("instanceID is required.");
    }
    if (ctx.user.orgID != orgID && !ctx.user.hasRole(RoleCode.CR)) {
      // must be CR to access org that is not yours
      throw ApiResponse.forbidden();
    }
    const instanceID = decodeURIComponent(rawInstanceID);
    const body = request.requestBody;

    if (!request.requestBody || _.keys(request.requestBody).length == 0) {
      ctx.logger.error("PUT contains no body");
      throw ApiResponse.invalidRequest("No body provided");
    }

    const { expirationYYMM } = body;
    return CardPrograms.updateExpiry({
      ctx,
      orgID,
      instanceID,
      expirationYYMM,
    });
  }

  static async updateOrgStatus(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    ctx.logger.verbose("Validating request...");

    if (!ctx.user.hasRole(RoleCode.CR)) {
      // must be CR to set status
      throw ApiResponse.forbidden();
    }

    const orgID = _.get(request, "pathParams.organizationID", undefined) as string;
    if (!orgID) throw ApiResponse.invalidRequest("organizationID is required.");

    const body = _.get(request, "requestBody", undefined) as string;
    const errors = Validators.SchemaValidator.validate(
      body,
      ctx.params?.OpenAPI.definitions.Status,
    );
    if (errors.length !== 0) throw ApiResponse.invalidRequest(String(errors[0].message));

    const status = _.get(body, "status", undefined) as string;
    if (!status) throw ApiResponse.invalidRequest("status is required.");

    ctx.logger.verbose(`Checking if org ${orgID} exists...`);
    let org;

    try {
      org = await Mongo.getOrgByID(ctx, orgID);
    } catch (err) {
      ctx.logger.error("Mongodb error - organizations/api.ts/updateOrgStatus", {
        error: err,
      });
      throw ApiResponse.serverError();
    }

    if (!org) throw ApiResponse.invalidRequest(`Failed to get ${orgID}.`);

    try {
      await Mongo.updateOrgStatus(ctx, orgID, status as OrgStatus);
    } catch (err) {
      ctx.logger.error("Mongodb error - organizations/api.ts/updateOrgStatus", { error: err });
      throw ApiResponse.serverError();
    }

    return ApiResponse.noContent();
  }

  // Dwolla stuff
  static async addDwollaCustomer(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const orgID = request.pathParams?.organizationID;
    const customerID = request.requestBody?.customerID as string;

    if (!orgID) throw ApiResponse.invalidParameter("orgID");
    if (!customerID) throw ApiResponse.invalidRequest("Request body missing customer id.");
    if (ctx.user.orgID != orgID) {
      ctx.logger.warn("addDwollaCustomer orgID mismatch", { user: ctx.user, pathOrgID: orgID });
      throw ApiResponse.forbidden();
    }

    try {
      const org = await Mongo.getOrgByID(ctx, orgID);
      if (!org) return ApiResponse.notFound();
      if (org.partnerFields?.dwolla?.customerID)
        return ApiResponse.conflict("Organization already has a Dwolla customerID");

      // Write updates to MongoDB
      await Mongo.addDwollaCustomer(ctx, orgID, customerID).catch((ex) =>
        ctx.logger.error("Failed to write Dwolla customer to MongoDB", {
          orgID,
          customerID,
          ex,
        }),
      );

      return ApiResponse.noContent();
    } catch (ex) {
      ctx.logger.error("Failed to add Dwolla customer to org", {
        customerID,
        orgID,
        error: ex,
      });
      throw ApiResponse.serverError(ex);
    }
  }

  static async orphanDwollaCustomer(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const orgID = request.pathParams?.organizationID;

    if (!orgID) throw ApiResponse.invalidParameter("orgID");
    if (ctx.user.orgID != orgID) throw ApiResponse.forbidden();

    const org = await Mongo.getOrgByID(ctx, orgID);
    if (!org) throw ApiResponse.notFound();
    if (!org.partnerFields?.dwolla?.customerID)
      throw ApiResponse.conflict("Organization does not have a Dwolla customerID");

    try {
      // Write updates to MongoDB
      await Mongo.deleteDwollaCustomer(ctx, orgID);
    } catch (ex) {
      ctx.logger.error("Failed to delete Dwolla customer from MongoDB", {
        orgID,
        ex,
      });
    }
    return ApiResponse.noContent();
  }

  static async addDwollaFundingSource(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const orgID = request.pathParams?.organizationID;
    const fundingSourceID = request.pathParams?.fundingSourceID;

    if (!orgID) throw ApiResponse.invalidParameter("orgID");
    if (!fundingSourceID) throw ApiResponse.invalidParameter("fundingSourceID");
    if (ctx.user.orgID != orgID) throw ApiResponse.forbidden();

    try {
      const org = await Mongo.getOrgByID(ctx, orgID);
      if (!org) return ApiResponse.notFound();
      if (!org.partnerFields?.dwolla?.customerID)
        return ApiResponse.conflict("Organization is missing a Dwolla customerID");
      const fundingSource = {
        id: fundingSourceID,
      };

      await Mongo.addDwollaFundingSource(ctx, orgID, fundingSource);

      return ApiResponse.noContent();
    } catch (ex) {
      ctx.logger.error("Failed to add Dwolla funding-source to org", {
        fundingSourceID,
        orgID,
        error: ex,
      });
      throw ApiResponse.serverError(ex);
    }
  }

  static async removeDwollaFundingSource(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<ApiResponse> {
    const orgID = request.pathParams?.organizationID;
    const fundingSourceID = request.pathParams?.fundingSourceID;

    if (!orgID) throw ApiResponse.invalidParameter("orgID");
    if (!fundingSourceID) throw ApiResponse.invalidParameter("fundingSourceID");
    if (ctx.user.orgID !== orgID) throw ApiResponse.forbidden();

    await API.removeFundingSource(ctx, { orgID, fundingSourceID, isCenterInitiated: true });

    return ApiResponse.noContent();
  }

  static async addFundingSource(
    orgID: string,
    fundingSourceID: string,
    ctx: IContext,
  ): Promise<void> {
    ctx.logger.verbose(`Attempting to add funding source to org ${orgID}`);

    const org = await Mongo.getOrgByID(ctx, orgID);

    if (!org) {
      ctx.logger.error("Failed to add funding source, org not found");
      return;
    }
    if (!org.partnerFields?.dwolla?.customerID) {
      ctx.logger.error("Failed to add funding source, missing a Dwolla customerID");
      return;
    }

    const fundingSource = {
      id: fundingSourceID,
    };

    await Mongo.addDwollaFundingSource(ctx, orgID, fundingSource);
  }

  static async removeFundingSource(
    ctx: IContext,
    {
      orgID,
      fundingSourceID,
      isCenterInitiated,
    }: {
      fundingSourceID: string;
      isCenterInitiated: boolean;
      orgID: string;
    },
  ): Promise<void> {
    const org = await Mongo.getOrgByID(ctx, orgID);
    const dwollaField = org.partnerFields?.dwolla;
    const targetFundingSource =
      dwollaField?.fundingSources.find(({ id }) => id === fundingSourceID) != null;

    // if the funding source that is being removed is not here, then it may have been removed already.
    if (!targetFundingSource) return;

    // List the funding sources that would remain if the given source is removed
    const isOnlySource =
      dwollaField.fundingSources.filter(({ id }) => id !== fundingSourceID).length === 0;
    const isDirect = org.partnerFields?.dwolla?.isDirectReimbursable ?? false;

    ctx.logger.verbose(`Attempting to remove funding source to org ${orgID}`);

    if (!org) {
      ctx.logger.error("Failed to remove funding source, org not found");
      return;
    }

    if (!org.partnerFields?.dwolla?.customerID) {
      ctx.logger.error("Failed to remove funding source, missing a Dwolla customerID");
      return;
    }

    const fundingSource = {
      id: fundingSourceID,
    };

    await Mongo.removeDwollaFundingSource(ctx, orgID, fundingSource);

    // If removing this source leaves the org with no sources, and the org has direct reimbursement enabled,
    // then the org is no longer able to directly reimburse and should have direct reimbursements disabled.
    if (isOnlySource && isDirect) {
      ctx.logger.verbose(
        `${org.name} (${orgID}) has no more funding sourcing, setting it from direct to indirect.`,
      );

      await Mongo.updateDwollaCustomer(ctx, orgID, {
        isDirectReimbursable: false,
      });
      await API.cancelTransfer(orgID, ctx);
    }

    if (isCenterInitiated) {
      try {
        await OrgUtils.invokeLambdaServiceRequest(ctx, {
          entity: "dwolla",
          method: "DELETE",
          path: "/funding-sources/{fundingSourceId}",
          params: { path: { fundingSourceId: fundingSourceID } },
        });
      } catch {
        ctx.logger.error("unable to remove funding source from Dwolla");
      }
    }
  }

  static async updateDwollaCustomer(request: Api.IRequest, ctx: IContext): Promise<any> {
    const orgID = request.pathParams?.organizationID;
    const body = request.requestBody;

    if (!orgID) throw ApiResponse.invalidParameter("orgID");
    if (ctx.user.orgID != orgID) throw ApiResponse.forbidden();

    try {
      const org = await Mongo.getOrgByID(ctx, orgID);
      if (!org) return ApiResponse.notFound();
      if (!org.partnerFields?.dwolla?.customerID)
        return ApiResponse.conflict("Organization is missing a Dwolla customerId");

      const dwollaInfo: IDwollaFields = body;
      const isDailyScheduleAllowed =
        dwollaInfo.isDailyScheduleAllowed ??
        !(org.partnerFields.dwolla.isDailyScheduleAllowed === false);

      if (dwollaInfo.paymentSchedule) {
        const { cadence, value } = dwollaInfo.paymentSchedule;
        if (
          ![
            "bimonthly",
            "firstAndFifteenth",
            "fifteenthAndLast",
            "weekly",
            "monthly",
            "daily",
            "tomorrow",
            "now",
          ].includes(cadence)
        ) {
          return ApiResponse.invalidRequest("Invalid cadence for paymentSchedule");
        }
        if (isDailyScheduleAllowed === false && ["daily", "now"].includes(cadence)) {
          return ApiResponse.invalidRequest(
            "Invalid cadence, daily paymentSchedule not enabled for this org",
          );
        }
        switch (cadence) {
          case ScheduleCadence.Monthly: {
            if (!value || value > 31)
              return ApiResponse.invalidRequest(`Invalid value for ${cadence} cadence`);
            break;
          }
          case ScheduleCadence.Weekly: {
            if (isDailyScheduleAllowed === false) {
              const fnBitsSet = (v) => {
                let n = 0;
                for (let i = v; i > 0; i = Math.floor(i / 2)) n = n + (i % 2);
                return n;
              };
              if (fnBitsSet(value) > 1) {
                return ApiResponse.invalidRequest(
                  "Invalid cadence, multiple days in weekly paymentSchedule requires daily payments to be allowed",
                );
              }
            }
            if (value && (value < 1 || value > 127))
              return ApiResponse.invalidRequest(`Invalid value for ${cadence} cadence`);
            break;
          }
        }
      }
      // Write updates to MongoDB
      await Mongo.updateDwollaCustomer(ctx, orgID, dwollaInfo).catch((ex) =>
        ctx.logger.error("Failed to update dwolla customer in MongoDB", {
          orgID,
          body,
          ex,
        }),
      );

      // if policy is switched in Indirect, error out all pending transfers
      if (!body.isDirectReimbursable) {
        await API.cancelTransfer(orgID, ctx);
      }

      return ApiResponse.noContent();
    } catch (ex) {
      ctx.logger.error("Failed to update dwolla customer", {
        orgID,
        body,
        error: ex,
      });
      throw ApiResponse.serverError(ex);
    }
  }

  static async cancelTransfer(orgID: string, ctx: IContext) {
    try {
      const SQS: typeof SQSClient = ctx.params!.SQSClient;
      const sqs = new SQS({ type: QueueType.DwollaTransfer, name: "dwolla-transfer", ctx });
      const params = { orgID };

      await sqs.send({
        action: "cancel",
        params,
      });
    } catch (err) {
      ctx.logger.error("unable to send request to cancel transfers", { error: err });
    }
  }

  static async getDwollaCustomer(request: Api.IRequest, ctx: IContext): Promise<any> {
    const orgID = request.pathParams?.organizationID;

    if (!orgID) throw ApiResponse.invalidParameter("orgID");
    if (ctx.user.orgID != orgID) throw ApiResponse.forbidden();

    try {
      const org = await Mongo.getOrgByID(ctx, orgID);
      if (!org) throw ApiResponse.notFound();
      if (!org.partnerFields?.dwolla) return ApiResponse.noContent();
      return ApiResponse.ok(org.partnerFields.dwolla);
    } catch (err) {
      ctx.logger.error("Failed to get CustomerID from org", {
        orgID,
        error: err,
      });
      throw ApiResponse.serverError();
    }
  }
}

export class SetStakeholderRequestValidator extends Validators.RequestValidator {
  constructor(swagger) {
    super(swagger.definitions.SetStakeholder);
  }
}

export class CardProgramRequestValidator extends Validators.RequestValidator {
  constructor(swagger) {
    super(swagger.definitions.PostCardProgram);
  }
}

export class PartialUpdateCardProgramRequestValidator extends Validators.RequestValidator {
  constructor(swagger) {
    super(swagger.definitions.PartialUpdateCardProgram);
  }
}
