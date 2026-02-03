/**
 * Name:            api.ts
 * Copyright:       Copyright 2018 Center ID, All Rights Reserved
 * Description:     This file contains a class named API. the entry method into the service. It is invoked by the Lambda runtime.
 * Notes:           DO NOT RENAME THIS FILE!
 * Usage:
 *                  1. In the class constructor, use the on() method to register your route handlers.
 *                  2. Create one or more methods to handle the API requests registered in step 1.
 *                  3. Specify path path parameter names in curly braces. They are used for route handler matching
 *                     as well as to populate named parameters in the request.pathParams.
 */

import type { SQSRecord } from "aws-lambda";
import _ from "lodash";
import moment from "moment";

import { safeMomentCreate } from "@core/api";
import { extract } from "@core/cache-injector";
import type { CardTemplate } from "@core/card-templates-sdk";
import { getCardTemplateById, NO_TEMPLATE } from "@core/card-templates-sdk/src/server";
import {
  CadenceCycleMonthDays,
  CadenceFrequency,
  CardApprovalRequestStatus,
  CardBehavior,
  CardFormat,
  CardProgramType,
  CardStatus,
  createProfileLimits,
  ExportCardLockStatus,
  isSyntheticCard,
  isSyntheticCardProgram,
  ScheduledCardEventType,
  ShippingMethod,
  type ICard,
  type ICardEntry,
  type ICardInfo,
  type ICardProgramInstance,
  type ICardSQSRecordMessage,
  type ScheduledCardEvent,
  type ScheduledCardLimitEvent,
  type TCardApplyTemplateChangesMessage,
  type TCardBehavior,
  type TScheduledCardEventType,
} from "@core/cards-sdk";
import type { CDCSQSMessage } from "@core/cdc";
import { Organizations, Users, UtilsService, type IOrganization } from "@core/center-sdk";
import {
  AccessChecker,
  ApiResponse,
  CIDError,
  DateTime,
  normalizeTopicARN,
  Permissions,
  RoleCode,
  Time,
  Utils,
  type Api,
  type IApiResponse,
  type IContext,
  type IDependencies,
  type IUser,
  type IUserBase,
  type Pagination,
} from "@core/common";
import type { CardStatusChangedProperties } from "@core/metric-events/src/server/ampli";
import {
  getCardStatus,
  i2cMsg,
  type ComdataSOAP,
  type IAccountBalance,
  type ICardTransactionHistory,
  type IProcessorProxyClient,
} from "@core/processor-client";
import { LambdaApi, Validators } from "@core/service";

import packageJSON from "../../package.json";
import {
  CardEntryFilter,
  getNormalizedCardBehaviors,
  getNormalizedCardFormats,
  getNormalizedCardStatuses,
} from "./CardEntryFilter";
import type { IDsFilterData } from "./CardEntryFilter/types";
import * as CardRequests from "./CardRequests";
import { CardRequestHandlingError } from "./CardRequests/types";
import { CardScheduler, type CardEventPayload, type UpdateScheduleRequest } from "./CardScheduler";
import { CardSchedulerEmailService } from "./CardSchedulerEmailService";
import { CardSchedulerNotificationService } from "./CardSchedulerNotificationService";
import { CardsSQSProcessor } from "./CardsSQSProcessor";
import {
  handleApplyTemplateChangesEvent,
  handleCardTemplateChangedEvent,
  handleTemplateChangedEvent,
} from "./CardTemplates";
import { writeCardEvent, writeUserEvent, type CardEventTypes } from "./EventStore";
import {
  determineCardFormat,
  determineCardHolderType,
  determineCardStatusActionTaken,
} from "./metricsUtils";
import { MongoCardApprovalRequests } from "./MongoCardApprovalRequests";
import { ReissueType } from "./reissueType";
import { Service, type ICardRequestInfo } from "./service";
import {
  DEFAULT_CARD_LIMIT,
  getCardBalance,
  isAdvancedCardControlsEnabled,
  isCardBelongEnv,
} from "./Utils";
import {
  BulkCardRequestValidator,
  BulkCardTemplateValidator,
  CardActivationRequestValidator,
  CardResponseValidator,
  isValidShippingAddress,
  NewCardRequestValidator,
  PostCardScheduleBulkRequestValidator,
  PostCardScheduleRequestValidator,
  PutCardScheduleRequestValidator,
  SetCardBehaviorValidator,
  SetCardLimitRequestValidator,
  SetCardProfileRequestValidator,
  SetCardStatusRequestValidator,
  SetCardTemplateValidator,
} from "./Validators";

type GetCardsInput = {
  allowMoreItems?: boolean;
  orgIDParam?: string;
};

export class API extends LambdaApi {
  constructor(dependencies: IDependencies) {
    super(packageJSON, dependencies);

    this.on("OPTIONS", "/{proxy+}", LambdaApi.handleOptionsRequest); // CORS

    // @ts-expect-error TS2345
    this.on("POST", "/v3.0", API.requestCard.bind(API));
    this.on("POST", "/v3.0/bulk", API.bulkRequestCard.bind(API));
    this.on("POST", "/v3.0/template/bulk", API.bulkUpdateTemplatesForCard.bind(API));
    this.on("GET", "/v3.0/me", API.getCardsMe.bind(API));
    this.on("GET", "/v3.0/provisioning", API.getProvisioningCards.bind(API));
    this.on("GET", "/v3.0/{cardID}", API.getCardByID.bind(API));
    this.on("GET", "/v3.0", API.getCards.bind(API));
    this.on("POST", "/v3.0/search", API.searchCards.bind(API));
    this.on("GET", "/v3.0/billingaddress", API.getBillingAddress.bind(API));
    this.on("GET", "/v3.0/syncbillingaddress", API.syncBillingAddress.bind(API));

    this.on("GET", "/v3.0/{cardID}/activity", API.getActivity.bind(API));
    this.on("POST", "/v3.0/{cardID}/replacement", API.requestReplacementCard.bind(API));
    this.on("PUT", "/v3.0/{cardID}/status", API.setCardStatus.bind(API));
    this.on("PUT", "/v3.0/{cardID}/template", API.setCardTemplate.bind(API));
    this.on("PUT", "/v3.0/{cardID}/behavior", API.setCardBehavior.bind(API));
    this.on("PUT", "/v3.0/{cardID}/pin", API.setPIN.bind(API));
    this.on("POST", "/v3.0/{cardID}/activation", API.activateCard.bind(API));
    // @ts-expect-error TS2345
    this.on("GET", "/v3.0/{cardID}/profile", API.getCardProfile.bind(API));
    this.on("PUT", "/v3.0/{cardID}/profile", API.setCardProfile.bind(API));
    this.on("PUT", "/v3.0/{cardID}/limit", API.setCardLimit.bind(API));
    this.on("GET", "/v3.0/{cardID}/spent", API.getCardSpent.bind(API));
    this.on("GET", "/v3.0/{cardID}/status", API.getCardStatus.bind(API));
    this.on("GET", "/v3.0/{cardID}/securityinfo", API.getCardSecurityInfo.bind(API));
    this.on("GET", "/v3.0/balance", API.getCardsBalanceByOrgID.bind(API));
    this.on("GET", "/v3.0/account/private", API.getAccountInfo.bind(API));
    this.on("POST", "/v3.0/vehiclenumber", API.getCardVehicleNumber.bind(API));
    this.on("POST", "/v3.0/customerexpiration", API.getCustomerExpiration.bind(API));

    // scheduled card event endpoints
    this.on("GET", "/v3.0/{cardID}/schedule", API.getAllCardSchedules.bind(API));
    this.on("POST", "/v3.0/{cardID}/schedule", API.createCardSchedule.bind(API));
    this.on("POST", "/v3.0/schedule/bulk", API.createCardScheduleBulk.bind(API));
    this.on("PUT", "/v3.0/{cardID}/schedule/{eventId}", API.updateCardSchedule.bind(API));
    this.on("GET", "/v3.0/{cardID}/schedule/{eventId}", API.getCardSchedule.bind(API));
    this.on("DELETE", "/v3.0/{cardID}/schedule/{eventId}", API.deleteCardSchedule.bind(API));
    this.on("POST", "/v3.0/execute-schedule", API.handleScheduledEventRequest.bind(API));

    //private endpoints
    this.on("GET", "/v3.0/me/private", API.getCardsMePrivate.bind(API));
    this.on("GET", "/v3.0/{cardReferenceID}/private", API.getCardByReferenceID.bind(API), {
      checkOrg: false,
    });
    this.on("GET", "/v3.0/private", API.getCardsPrivate.bind(API));

    // we do not require orgid query param for these
    this.on("GET", "/v3.0/raw/{cardReferenceID}/private", API.getRawCardByReferenceID.bind(API), {
      checkOrg: false,
    });
    this.on("PUT", "/v3.0/raw/{cardReferenceID}/private", API.updateCard.bind(API), {
      checkOrg: false,
    });
    this.on("PUT", "/v3.0/{cardReferenceID}/repair/private", API.repairCard.bind(API), {
      checkOrg: false,
    });

    // endpoints for card approval requests
    this.on("POST", "/v3.0/requests", API.cardApprovalRequest.bind(API));
    this.on("GET", "/v3.0/requests", API.getCardRequests.bind(API));
    this.on("POST", "/v3.0/requests/search", API.searchCardRequests.bind(API));
    this.on("GET", "/v3.0/requests/{cardRequestID}", API.getCardRequestByID.bind(API));
    this.on("PUT", "/v3.0/requests/{cardRequestID}/approve", API.approveCardRequest.bind(API));
    this.on("PUT", "/v3.0/requests/{cardRequestID}/deny", API.denyCardRequest.bind(API));
    this.on("PUT", "/v3.0/requests/{cardRequestID}", API.updateCardRequest.bind(API));
    this.on("DELETE", "/v3.0/requests/{cardRequestID}", API.deleteCardRequest.bind(API));

    // endpoints for card reissuance test scenarios
    this.on("POST", "/v3.0/reissuance/{cardReferenceID}/private", API.updateExpiryCard.bind(API));
  }

  async onQueuedMessageEvent(record: SQSRecord, ctx: IContext): Promise<IApiResponse> {
    ctx.logger.verbose("Processing the record:", { record });

    const { body, eventSourceARN, messageId: messageID } = record;
    if (messageID) {
      ctx.logger.set("requestid", messageID);
    }
    ctx.requestID = messageID ?? undefined;

    const messageBody = JSON.parse(body) as unknown;

    const topic = normalizeTopicARN(eventSourceARN);
    switch (topic) {
      case "cards-processor":
        ctx.params = this.params;
        return await CardsSQSProcessor.start(messageBody as ICardSQSRecordMessage, ctx);
      case "cards-template-changed":
        return await handleTemplateChangedEvent(ctx, messageBody as CDCSQSMessage);
      case "cards-cardtemplate-changed":
        return await handleCardTemplateChangedEvent(ctx, messageBody as CDCSQSMessage);
      case "cards-apply-template-changes":
        return await handleApplyTemplateChangesEvent(
          ctx,
          messageBody as TCardApplyTemplateChangesMessage,
        );
    }
    ctx.logger.error("Unknown queue source", { eventSourceARN, topic, record });
    return ApiResponse.notFound();
  }

  static async getCardsPrivate(request: Api.IRequest, ctx: IContext) {
    const orgID = request?.queryParams?.orgid ?? ctx.user.orgID;

    if (!orgID) throw ApiResponse.parameterRequired("orgid");

    return API.getCards(request, ctx, {
      orgIDParam: orgID,
    });
  }

  static async searchCards(request: Api.IRequest, ctx: IContext) {
    const body = request.requestBody;

    if (!_.isEmpty(body?.userids)) {
      _.set(request, "queryParams.userids", body.userids.join());
    }

    if (!_.isEmpty(body?.cardids)) {
      _.set(request, "queryParams.cardids", body.cardids.join());
    }

    if (!_.isEmpty(body?.excludeClosedBefore)) {
      _.set(request, "queryParams.excludeclosedbefore", body.excludeClosedBefore);
    }

    return await API.getCards(request, ctx, {
      orgIDParam: ctx.user.orgID,
      allowMoreItems: true,
    });
  }

  static async getCards(request: Api.IRequest, ctx: IContext, input?: GetCardsInput) {
    const { orgIDParam, allowMoreItems } = input ?? {};
    let limit = Number.parseInt(request.queryParams?.limit ?? "") || 25;
    const sort = decodeURIComponent(request.queryParams?.sort ?? "");
    const search = decodeURIComponent(request.queryParams?.search ?? "");
    const rawFormats = decodeURIComponent(request.queryParams?.format ?? "");
    const rawStatuses = decodeURIComponent(request.queryParams?.status ?? "");
    const rawBehaviors = decodeURIComponent(request.queryParams?.behavior ?? "");
    const templateIDs = decodeURIComponent(request.queryParams?.templateids ?? "");
    const includeGuestCards = Utils.asBool(request.queryParams?.includeguestcards ?? "true");
    const isPendingClose = Utils.asBool(request.queryParams?.ispendingclose ?? "false");
    const injectTemplates = Utils.asBool(request.queryParams?.injecttemplate ?? "false");

    const excludeClosedBefore = decodeURIComponent(
      request.queryParams?.excludeclosedbefore ?? "",
    ) as string;
    if (excludeClosedBefore && !Utils.isValidDateTime(excludeClosedBefore)) {
      throw ApiResponse.invalidParameter("excludeclosedbefore");
    }

    const includeMFA = Utils.asBool(request.queryParams?.includemfa);
    let orgID: string;
    if (orgIDParam) {
      orgID = orgIDParam;
    } else {
      const userOrgID = ctx.user.orgID;
      if (ctx.user.hasRole(RoleCode.CR)) {
        ctx.logger.info("Endpoint invoked by CR...");

        orgID = request.queryParams?.orgid ?? userOrgID;
        if (!orgID) throw ApiResponse.parameterRequired("orgid");
      } else {
        orgID = userOrgID;
      }
    }

    ctx.logger.verbose("Getting cards for orgID", { orgID });

    const cardIDs = request.queryParams?.cardids ?? "";
    const userIDs = request.queryParams?.userids ?? "";
    const referenceIDs = request.queryParams?.referenceids ?? "";

    const sentIDParamsCount = [cardIDs, userIDs, referenceIDs].filter((id) => id !== "").length;

    if (sentIDParamsCount > 1) {
      throw ApiResponse.invalidRequest(
        "Only one of 'cardids', 'userids', or 'referenceids' should be provided.",
      );
    }

    const allOrgUsers: Pick<IUser, "ID" | "firstName" | "lastName" | "roles">[] = await extract(
      "users",
      ["ID", "firstName", "lastName", "roles"],
      orgID,
      null,
      ctx,
    );

    const orgUsersMap = _.keyBy(allOrgUsers, "ID");

    let idsFilter: IDsFilterData | undefined;
    if (cardIDs) {
      idsFilter = { key: "ID", values: new Set(cardIDs.split(",")) };
    } else if (userIDs) {
      limit = 100;
      idsFilter = { key: "cardholderID", values: new Set(userIDs.split(",")) };
    } else if (referenceIDs) {
      idsFilter = { key: "cardReferenceID", values: new Set(referenceIDs.split(",")) };
    }

    if (!allowMoreItems && idsFilter && idsFilter.values.size > 25) {
      throw ApiResponse.requestURITooLong();
    }

    const canViewCards = AccessChecker.callerHasAccess(ctx.user, {
      roles: [RoleCode.FM],
      permissions: [Permissions.cards.read, Permissions.cards.edit],
    });
    if (canViewCards || orgIDParam) {
      // do nothing
    } else if (ctx.user.hasRole(RoleCode.TM) && idsFilter?.key === "cardholderID") {
      const IDs: IDsFilterData["values"] = idsFilter.values;

      for (const ID of IDs) {
        const user = orgUsersMap[ID];
        if (!user || !user.roles.includes(RoleCode.guestTraveler)) {
          throw ApiResponse.forbidden();
        }
      }
    } else if (ctx.user.hasRole(RoleCode.travelArranger) && idsFilter?.key === "cardholderID") {
      // @ts-expect-error TS18048
      ctx.params.useCacheInjector = true;

      const users = await Users.getTravelArrangerUsers(ctx, {
        userID: ctx.user.ID,
        includeArchived: false,
        onlyGuestsTravelers: true,
      });
      const IDs: IDsFilterData["values"] = idsFilter.values;
      const usersByID = _.keyBy(users, "ID");

      for (const ID of IDs) {
        if (!usersByID[ID]) {
          throw ApiResponse.forbidden();
        }
      }
    } else {
      throw ApiResponse.forbidden();
    }

    const cards = await Service.getCardsInOrg(ctx, orgID, {
      excludeMFA: !includeMFA,
      statuses: [...getNormalizedCardStatuses(rawStatuses)],
      formats: [...getNormalizedCardFormats(rawFormats)],
      behaviors: [...getNormalizedCardBehaviors(rawBehaviors)],
      idsFilter,
      isPendingClose,
      closedAt: { after: excludeClosedBefore },
    });

    let filteredCards = CardEntryFilter.applyFilters(
      cards,
      CardEntryFilter.guestCard(includeGuestCards, orgUsersMap),
    );
    if (templateIDs) {
      const templateIDList = new Set<string | undefined>(templateIDs.split(",").filter(Boolean));
      const includeNullTemplate = templateIDList.has("null");

      filteredCards = filteredCards.filter(
        (card) => templateIDList.has(card.templateID) || (includeNullTemplate && !card.templateID),
      );
    }

    const validator = new CardResponseValidator();

    const formatResponse: ICard[] = [];
    for (const card of filteredCards) {
      const cardResponse: ICard = Service.formatCardEntryForReturn(card);
      await validator.validate(cardResponse);

      formatResponse.push(cardResponse);
    }

    // inject cardholder data into cards
    let formattedResponse = formatResponse.map(
      (card: ICard): ICard => ({
        ...card,
        cardholder: {
          firstName: orgUsersMap[card.cardholderID]?.firstName,
          lastName: orgUsersMap[card.cardholderID]?.lastName,
        },
      }),
    );

    formattedResponse = Service.applyCardResponseSearch(formattedResponse, search);
    formattedResponse = Service.applyCardResponseSorting(formattedResponse, sort);

    const paginatedResponse = ApiResponse.pagedCollection(
      // @ts-expect-error TS2345
      request.requestURI,
      formattedResponse,
      limit,
      ctx,
    );

    if (injectTemplates) {
      try {
        await Service.injectTemplates(ctx, paginatedResponse.body?.items, orgID);
      } catch (err) {
        ctx.logger.error("Failed to inject templates", {
          error: CIDError.exposeErrorProperties(err),
        });
      }
    }

    return paginatedResponse;
  }

  static async getCardsMe(request: Api.IRequest, ctx: IContext) {
    ctx.logger.verbose("Getting cards for user", { userID: ctx.user.ID });
    const statusesQueryParam = request.queryParams?.status ?? "";
    const limit = Number.parseInt(request.queryParams?.limit ?? "");
    const sort = decodeURIComponent(request.queryParams?.sort ?? "");
    const search = decodeURIComponent(request.queryParams?.search ?? "");
    const injectTemplates = Utils.asBool(request.queryParams?.injecttemplate ?? "false");

    const statuses: string[] = _.uniq(
      statusesQueryParam
        .split(",")
        .filter((status) => !_.isEmpty(status))
        .map((status) => _.lowerCase(status)),
    );

    // remove cards constraints for current call to always allow users to get their own cards
    if (ctx.user.constraints?.cards) {
      ctx.user.constraints.cards.read = "unconstrained";
    }

    let userCards = await Service.getAllCardsForUser(ctx.user.ID, ctx);

    if (!_.isEmpty(statuses)) {
      userCards = userCards.filter((card) => statuses.includes(_.lowerCase(card.statusCode)));
    }

    const userCardsMap = new Map<string, ICardEntry>();
    userCards
      .filter((card) => card.type !== CardProgramType.mfa)
      .forEach((card) => {
        userCardsMap.set(card.cardReferenceID, card);
      });

    const validator = new CardResponseValidator();

    let formattedResponse: ICard[] = [];
    // guarantee our response matches the swagger definition
    for (const userCard of userCardsMap.values()) {
      const restResponse: ICard = Service.formatCardEntryForReturn(userCard);

      await validator.validate(restResponse);
      formattedResponse.push(restResponse);
    }

    formattedResponse = Service.applyCardResponseSearch(formattedResponse, search);
    formattedResponse = Service.applyCardResponseSorting(formattedResponse, sort);

    const allOrgUsers: Pick<IUser, "ID" | "firstName" | "lastName">[] = await extract(
      "users",
      ["ID", "firstName", "lastName"],
      ctx.user.orgID,
      null,
      ctx,
    );

    const orgUsersMap = _.keyBy(allOrgUsers, "ID");

    formattedResponse = formattedResponse.map((card: ICard) => ({
      ...card,
      cardholder: {
        firstName: orgUsersMap[card.cardholderID]?.firstName,
        lastName: orgUsersMap[card.cardholderID]?.lastName,
      },
    }));

    const paginatedResponse = ApiResponse.pagedCollection(
      // @ts-expect-error TS2345
      request.requestURI,
      formattedResponse,
      limit || -1,
      ctx,
    );

    if (injectTemplates) {
      try {
        await Service.injectTemplates(ctx, paginatedResponse.body?.items, ctx.user.orgID);
      } catch (err) {
        ctx.logger.error("Failed to inject templates", {
          error: CIDError.exposeErrorProperties(err),
        });
      }
    }

    return paginatedResponse;
  }

  static async getProvisioningCards(request: Api.IRequest, ctx: IContext) {
    if (!ctx.user.hasRole(RoleCode.CR)) {
      throw ApiResponse.forbidden();
    }

    const timeStamp = request.queryParams?.timestamp;
    const cards = await Service.getProvisioningCards(ctx, timeStamp);

    // @ts-expect-error TS2345
    return ApiResponse.pagedCollection(request.requestURI, cards, 100, ctx);
  }

  static async getCardsMePrivate(_request: Api.IRequest, ctx: IContext) {
    ctx.logger.verbose("Getting cards for user", { userID: ctx.user.ID });
    let cards = await Service.getAllCardsForUser(ctx.user.ID, ctx);

    cards = cards.filter(
      (card: ICardEntry) =>
        card.orgID === ctx.user.orgID &&
        card.cardholderID === ctx.user.ID &&
        card.type !== CardProgramType.mfa,
    );

    return cards as unknown as ApiResponse;
  }

  static async getCardProfile(request: Api.IRequest, ctx: IContext) {
    const cardID = request.pathParams?.cardID;
    if (!cardID) {
      throw ApiResponse.parameterRequired("cardID");
    }

    const card = await Service.getCardByID(ctx, cardID);
    if (!card) {
      throw ApiResponse.notFound();
    }

    await Service.checkCardPermissions({ ctx, card, orgID: ctx.user.orgID });
    return await Service.i2cGetCardInfo(card, ctx);
  }

  static async getCardByID(request: Api.IRequest, ctx: IContext) {
    const cardID = request.pathParams?.cardID;
    if (!cardID) {
      throw ApiResponse.parameterRequired("cardID");
    }

    const card: ICardEntry & { template?: CardTemplate } = await Service.getCardByID(ctx, cardID);
    if (!card) {
      throw ApiResponse.notFound();
    }

    await Service.checkCardPermissions({ ctx, card, orgID: ctx.user.orgID });
    card.limit = card.limit ?? 1000000;

    const advancedCardControlsEnabled = await isAdvancedCardControlsEnabled(ctx, card);
    if (advancedCardControlsEnabled) {
      try {
        await Service.decorateResponseWithAdvancedCardControls({ ctx, card });
      } catch (error) {
        ctx.logger.error(
          `Error decorating card details response with advanced card controls from Corpay for card ${card.cardReferenceID}.`,
          {
            error,
          },
        );
      }
      if (card.templateID) {
        try {
          const cardTemplate = await getCardTemplateById(ctx, ctx.user.orgID, card.templateID);
          if (cardTemplate) {
            card.template = cardTemplate;
          } else {
            ctx.logger.warn(`Card template with ID ${card.templateID} not found.`);
          }
        } catch (error) {
          ctx.logger.error(`Error while requesting card template by ID ${card.templateID}.`, {
            error,
            cardID: card.ID,
          });
        }
      }
    }

    // guarantee our response matches the swagger defn
    const formatResponse = Service.formatCardEntryForReturn(card);
    const validator = new CardResponseValidator();
    await validator.validate(formatResponse);

    const cardholder: Pick<IUser, "ID" | "firstName" | "lastName"> = await extract(
      "users",
      ["ID", "firstName", "lastName"],
      ctx.user.orgID,
      formatResponse.cardholderID,
      ctx,
    );

    const response: ICard & { template?: CardTemplate } = {
      ...formatResponse,
      cardholder: {
        firstName: cardholder?.firstName,
        lastName: cardholder?.lastName,
      },
    };

    return ApiResponse.ok(response);
  }

  static async getCardByReferenceID(request: Api.IRequest, ctx: IContext) {
    const cardReferenceID = request.pathParams?.cardReferenceID;
    if (!cardReferenceID) {
      throw ApiResponse.parameterRequired("cardReferenceID");
    }

    const includeProfileLimits = Utils.asBool(request.queryParams?.includeprofilelimits ?? "false");

    const card = await Service.getCardByReferenceID(ctx, cardReferenceID);
    if (!card) {
      return ApiResponse.notFound();
    }

    card.limit = card.limit ?? 1000000;

    const restResponse = Service.formatCardEntryForReturn(card, {
      includeProfileLimits,
    });
    const validator = new CardResponseValidator();
    await validator.validate(restResponse);

    return ApiResponse.ok(restResponse);
  }

  static async getRawCardByReferenceID(request: Api.IRequest, ctx: IContext) {
    const cardReferenceID = request.pathParams?.cardReferenceID;
    if (!cardReferenceID) {
      throw ApiResponse.parameterRequired("cardReferenceID");
    }

    return await Service.getCardRaw(ctx, cardReferenceID);
  }

  static async updateCard(request: Api.IRequest, ctx: IContext) {
    const cardReferenceID = request.pathParams?.cardReferenceID;
    if (!cardReferenceID) {
      throw ApiResponse.parameterRequired("cardReferenceID");
    }

    //TODO: validate input here?
    const input = request.requestBody;

    return await Service.updateCard(ctx, cardReferenceID, input);
  }

  static async updateExpiryCard(request: Api.IRequest, ctx: IContext): Promise<IApiResponse> {
    const cardReferenceID = request.pathParams?.cardReferenceID;
    if (!cardReferenceID) {
      return ApiResponse.parameterRequired("cardReferenceID");
    }
    const scenario = request?.requestBody?.scenario;
    const monthsBeforeExpiry = request?.requestBody?.monthsBeforeExpiry;
    const newExpirationYYMM = request?.requestBody?.newExpirationYYMM;
    if (scenario && monthsBeforeExpiry && newExpirationYYMM) {
      return ApiResponse.serverError(
        "Only one of scenario, newExpirationYYMM, monthsBeforeExpiry can be provided",
      );
    }

    let orgID = "";

    if (ctx.user.hasRole(RoleCode.CR)) {
      ctx.logger.info("Endpoint invoked by CR...");
      if (!request.queryParams?.orgid) return ApiResponse.invalidParameter("orgid");
      orgID = request.queryParams?.orgid;
      ctx.user.orgID = orgID;
    }

    return await Service.updateCardExpiryBasedOnScenario(ctx, {
      cardReferenceID,
      newExpirationYYMM,
      scenario,
      monthsBeforeExpiry,
    });
  }

  static async repairCard(request: Api.IRequest, ctx: IContext) {
    const cardReferenceID = request.pathParams?.cardReferenceID;
    if (!cardReferenceID) {
      throw ApiResponse.parameterRequired("cardReferenceID");
    }

    return (await Service.repairCard(ctx, cardReferenceID)) as unknown as ApiResponse;
  }

  static async setCardProfile(request: Api.IRequest, ctx: IContext) {
    const cardID = request.pathParams?.cardID;
    const skipAddress = Utils.asBool(request.queryParams?.skipaddress ?? "false");
    if (!cardID) {
      throw ApiResponse.parameterRequired("cardID");
    }

    let orgID = "";
    const userOrgID = ctx.user.orgID;

    if (ctx.user.hasRole(RoleCode.CR)) {
      ctx.logger.info("Endpoint invoked by CR...");

      if (!request.queryParams?.orgid) throw ApiResponse.parameterRequired("orgid");
      orgID = request.queryParams?.orgid ?? userOrgID;
    } else {
      orgID = userOrgID;
    }

    const validator = new SetCardProfileRequestValidator();
    try {
      await validator.validateRequest(request.requestBody);
    } catch (error) {
      // @ts-expect-error TS2345
      throw ApiResponse.invalidRequest(error, true);
    }

    const card = await Service.getCardByID(ctx, cardID);
    if (!card) {
      throw ApiResponse.notFound();
    }

    if (card.isPendingClose) {
      throw ApiResponse.forbidden(
        "A one-time card cannot be modified after the first transaction.",
      );
    }

    const isOpPermitted = await Service.isOpPermittedByConstraints(ctx, "write", { card });
    if (!isOpPermitted) {
      throw ApiResponse.forbidden();
    }

    Service.checkCardStatus(card);
    await Service.checkCardPermissions({ ctx, card, orgID });
    const org = await Organizations.getOrganizationPrivate(orgID, ctx);

    const profile = request.requestBody as IUserBase;

    if (!profile.billingAddress) {
      throw ApiResponse.invalidRequest("Profile is missing a billing address");
    }

    if (!skipAddress) {
      profile.billingAddress = Service.getCanonicalAddress(org, profile.billingAddress);
    }

    await Service.updateCardProfile(ctx, {
      card,
      stakeholderID: org.stakeholderID,
      profile,
    });

    ctx.logger.verbose("set card profile successful.");

    const profileUpdateEvent = {
      ID: card.ID,
      cardReferenceID: card.cardReferenceID,
      cardholderID: card.cardholderID,
      cardProgramInstanceID: card.cardProgramInstanceID,
      profile,
    };

    await writeCardEvent(ctx, {
      eventType: "updateProfile",
      orgID,
      data: profileUpdateEvent,
    });

    ctx.logger.verbose("Event store updated.");

    return ApiResponse.noContent();
  }

  static async setCardBehavior({ pathParams, requestBody }: Api.IRequest, ctx: IContext) {
    const cardID = pathParams?.cardID;
    if (!cardID) {
      throw ApiResponse.parameterRequired("cardID");
    }

    const card = await Service.getCardByID(ctx, cardID);
    if (!card) {
      throw ApiResponse.notFound();
    }

    if (card.isPendingClose) {
      throw ApiResponse.forbidden(
        "A one-time card cannot be modified after the first transaction.",
      );
    }

    const isOpPermitted = await Service.isOpPermittedByConstraints(ctx, "action.limits", { card });
    if (!isOpPermitted) {
      throw ApiResponse.forbidden();
    }

    const validator = new SetCardBehaviorValidator();
    await validator.validate(requestBody);
    const cardBehavior = requestBody.cardBehavior as TCardBehavior;

    await Service.setCardBehavior(card, cardBehavior, ctx);

    return ApiResponse.noContent();
  }

  static async setCardTemplate(request: Api.IRequest, ctx: IContext) {
    if (ctx.user.hasRole(RoleCode.CR)) {
      ctx.logger.info("Endpoint invoked by CR...");
      if (!request.queryParams?.orgid) throw ApiResponse.parameterRequired("orgid");
    }

    const cardID = request.pathParams?.cardID;
    if (!cardID) {
      throw ApiResponse.parameterRequired("cardID");
    }

    const advancedCardControlsEnabled = await isAdvancedCardControlsEnabled(ctx);
    if (!advancedCardControlsEnabled) {
      throw ApiResponse.forbidden("Advanced MCC controls are not enabled.");
    }

    const card = await Service.getCardByID(ctx, cardID);
    if (!card) {
      throw ApiResponse.notFound();
    }

    const isOpPermitted = await Service.isOpPermittedByConstraints(ctx, "write", { card });
    if (!isOpPermitted) {
      throw ApiResponse.forbidden();
    }

    const validator = new SetCardTemplateValidator();
    await validator.validate(request.requestBody);
    const { templateID } = request.requestBody;

    await Service.setCardTemplate(card, templateID, ctx);

    return ApiResponse.noContent();
  }

  static async setCardStatus(request: Api.IRequest, ctx: IContext) {
    if (ctx.user.hasRole(RoleCode.CR)) {
      ctx.logger.info("Endpoint invoked by CR...");
      if (!request.queryParams?.orgid) throw ApiResponse.parameterRequired("orgid");
    }

    try {
      const { isAdminLocked } = request.requestBody;
      let { statusCode: newStatus } = request.requestBody;

      const validator = new SetCardStatusRequestValidator();
      await validator.validate(request.requestBody);

      const cardID = request.pathParams?.cardID;
      if (!cardID) {
        throw ApiResponse.parameterRequired("cardID");
      }

      const card = await Service.getCardByID(ctx, cardID);
      if (!card) {
        throw ApiResponse.notFound();
      }

      const oldAdminLocked = card.lockInfo?.isAdminLocked;

      if (card.isPendingClose && newStatus !== CardStatus.Closed) {
        throw ApiResponse.forbidden(
          "A one-time card cannot be modified after the first transaction.",
        );
      }

      let isOpPermitted = true;
      let action = "";
      if (newStatus === CardStatus.Closed) {
        action = "close";
      } else if (typeof isAdminLocked === "boolean" && oldAdminLocked !== isAdminLocked) {
        action = "lock";
      }

      if (action === "lock" || action === "close") {
        const hasOwnCardAccess = action === "lock" && ctx.user.ID === card.cardholderID;
        isOpPermitted =
          hasOwnCardAccess ||
          AccessChecker.callerHasAccess(ctx.user, {
            roles: [RoleCode.FM],
            permissions: [Permissions.cards.action[action]],
          });
        if (isOpPermitted) {
          const { defaultCostCenterID } = card;
          isOpPermitted =
            hasOwnCardAccess ||
            (await Service.isOpPermittedByConstraints(ctx, `action.${action}`, {
              defaultCostCenterID,
            }));
        }
      }

      if (!isOpPermitted) {
        throw ApiResponse.forbidden();
      }

      const allowAdminLock = await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: ctx.user.orgID },
          user: { key: ctx.user.ID, email: ctx.user.emailAddress },
        },
        "release-admin-lock",
      );

      Service.validateCardStatus(card, newStatus, allowAdminLock);
      Service.checkCardStatus(card);
      await Service.checkCardPermissions({
        ctx,
        card,
        orgID: ctx.user.orgID,
        isAdminLocked: allowAdminLock && !!isAdminLocked,
      });

      if (allowAdminLock) {
        newStatus = Service.updateLockInfo(card, newStatus, isAdminLocked);
      }

      await Service.updateCardStatus(ctx, {
        card,
        newStatus,
        previousIsAdminLocked: oldAdminLocked,
      });

      if (
        allowAdminLock &&
        card.lockInfo?.isAdminLocked &&
        card.statusCode === CardStatus.Inactive
      ) {
        const user = await Users.getByID_private(card.cardholderID, ctx);
        if (user) {
          const areNotificationsDisabled =
            (await ctx.params!.featureFlags!.getFlagValue(
              {
                organization: { key: user.orgID },
                user: { key: user.ID, email: user.emailAddress },
              },
              "kill-switch-disable-notifications",
            )) ?? false;
          if (!areNotificationsDisabled) {
            const userFullname = `${user.firstName} ${user.lastName}`;
            const emailRequest = Utils.getLambdaServiceRequest(
              "emails",
              3,
              0,
              "POST",
              "/v3.0/locked-card-email/private",
              ctx,
            );
            emailRequest.body = {
              name: userFullname,
              last4: card.last4,
              emailAddress: user.emailAddress,
            };
            await emailRequest.send();
          }
        }
      }

      return ApiResponse.noContent();
    } catch (err) {
      // @ts-expect-error TS18046
      if (err.statusCode == 409) {
        // @ts-expect-error TS2339
        throw ApiResponse.conflict(err?.message);
      }
      throw err;
    }
  }

  static async getCardStatus(request: Api.IRequest, ctx: IContext) {
    const cardID = request.pathParams?.cardID;
    if (!cardID) {
      throw ApiResponse.parameterRequired("cardID");
    }

    const card = await Service.getCardByID(ctx, cardID);
    if (!card) {
      throw ApiResponse.notFound();
    }

    await Service.checkCardPermissions({ ctx, card, orgID: ctx.user.orgID });

    const statusCode = await Service.getCardStatus(ctx, card);

    ctx.logger.verbose("get card status successful.", { statusCode });

    if (card.statusCode != statusCode) {
      ctx.logger.warn(
        `cached card status refreshed from ${card.statusCode} to ${statusCode} - Check your logic!`,
      );
      await Service.persistCardStatus(card, ctx);
    }

    return ApiResponse.ok({
      statusCode,
    });
  }

  static async getCardVehicleNumber(request: Api.IRequest, ctx: IContext) {
    const { referenceID, customerID, accountCode } = request.requestBody;
    if (!referenceID || !customerID || !accountCode) {
      throw ApiResponse.parameterRequired("referenceID, customerID, accountCode");
    }

    const vehicleNumber = await Service.getCardVehicleNumber(ctx, {
      referenceID,
      customerID,
      accountCode,
    });

    ctx.logger.verbose("get card vehicle number successful.", { vehicleNumber });

    return ApiResponse.ok({
      vehicleNumber,
    });
  }

  static async getCustomerExpiration(request: Api.IRequest, ctx: IContext) {
    const { customerID, accountCode } = request.requestBody;
    if (!customerID || !accountCode) {
      throw ApiResponse.parameterRequired("customerID");
    }

    try {
      const expirationYYMM = await Service.getCustomerExpiration(ctx, {
        customerID,
        accountCode,
      });

      if (!expirationYYMM) {
        throw ApiResponse.notFound("no corpay records found for customer");
      }

      return ApiResponse.ok({
        expirationYYMM,
      });
    } catch (err) {
      ctx.logger.error("Failed to get expiration date from Comdata", { error: err });
      throw ApiResponse.serverError("Failed to get expiration date from Comdata");
    }
  }

  static async getCardSecurityInfo(request: Api.IRequest, ctx: IContext) {
    const cardID = request.pathParams?.cardID;
    if (!cardID) {
      throw ApiResponse.parameterRequired("cardID");
    }

    const securityInfo = await Service.getCardSecurityInfo(ctx, cardID);

    return ApiResponse.ok(securityInfo);
  }

  /* @deprecated - not used. TODO: remove this endpoint */
  static async getCardsBalanceByOrgID(request: Api.IRequest, ctx: IContext) {
    try {
      const { orgID, ID: userID } = ctx.user;
      ctx.logger.verbose(`Start getting cards balance data for org ${orgID}`);

      const org = await Organizations.getOrganizationPrivate(orgID, ctx);

      let cards: ComdataSOAP.ICardListingV02OutputCard[] = await Service.getComdataCardsByOrg(
        ctx,
        org,
      );
      const hasAllCardsAccess = AccessChecker.callerHasAccess(ctx.user, {
        roles: [RoleCode.FM],
        permissions: [Permissions.cards.read, Permissions.cards.edit],
      });

      if (ctx.user.highestRole() === RoleCode.SP && !hasAllCardsAccess) {
        cards = cards.filter(
          (card) => userID.toUpperCase() === (card.misc1 + card.misc2).split(":")[1],
        );
      }

      const allowNewLockingMechanism = await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: orgID },
          user: { key: userID },
        },
        "release-new-locking-mechanism",
      );
      const clients: Record<string, IProcessorProxyClient> = {};
      if (allowNewLockingMechanism && org.cardPrograms?.length) {
        for (const cardProgram of org.cardPrograms) {
          if (cardProgram.comdataID?.customerID) {
            const { accountCode, customerID } = cardProgram.comdataID;
            const key = `${accountCode};${customerID}`;
            clients[key] = await Service.getProxyClient(ctx, cardProgram.comdataID);
          }
        }
      }

      const response: unknown[] = [];
      for (const card of cards) {
        if (!isCardBelongEnv(ctx.env, card)) {
          continue;
        }
        let productAvailableFlag: string | undefined;
        const clientKey = `${card.accountCode};${card.customerId}`;
        if (allowNewLockingMechanism && clients[clientKey]) {
          productAvailableFlag = await clients[clientKey]!.getProductAvailableFlag(
            ctx,
            card.employeeId,
          );
        }
        // Note: this will prevent a card from being added to the response if allowNewLockingMechanism and card is locked.
        const cardStatus = getCardStatus(card.cardStatus, { productAvailableFlag });
        if (cardStatus === CardStatus.Open) {
          const formattedResponse = getCardBalance(card);
          response.push(formattedResponse);
        }
      }

      return ApiResponse.ok(response);
    } catch (err) {
      ctx.logger.error("Failed get card balance: ", { error: err });
      // @ts-expect-error TS2345
      throw ApiResponse.invalidRequest(err);
    }
  }

  static async getBillingAddress(request: Api.IRequest, ctx: IContext) {
    if (!request.queryParams?.userid) {
      throw ApiResponse.parameterRequired("userid");
    }
    const res = await Service.getBillingAddressByUser(ctx, request.queryParams?.userid);
    return ApiResponse.ok(res);
  }

  // sync comdata cards with user address
  static async syncBillingAddress(request: Api.IRequest, ctx: IContext) {
    if (!request.queryParams?.userid) {
      throw ApiResponse.parameterRequired("userid");
    }
    const res = await Service.syncBillingAddressByUser(ctx, request.queryParams?.userid);
    return ApiResponse.ok(res);
  }

  static async getAccountInfo(request: Api.IRequest, ctx: IContext) {
    try {
      const { orgID } = ctx.user;
      ctx.logger.verbose(`Start getting account info for org ${orgID}`);
      const org = await Organizations.getOrganizationPrivate(orgID, ctx);

      const objectWithComdataID = org?.cardPrograms?.find((item) => "comdataID" in item);

      let response: Record<string, unknown> = {};
      if (_.isObject(objectWithComdataID)) {
        const accountBalance: IAccountBalance = await Service.getAccountInfo(
          ctx,
          // @ts-expect-error TS2345
          objectWithComdataID.comdataID,
        );
        if (accountBalance) {
          response = {
            accountCode: objectWithComdataID.comdataID?.accountCode,
            ...accountBalance,
          };
        }
      }
      return ApiResponse.ok(response);
    } catch (err) {
      ctx.logger.error("Failed getting account info: ", { error: err });
      // @ts-expect-error TS2345
      throw ApiResponse.invalidRequest(err);
    }
  }

  static async setCardLimit(request: Api.IRequest, ctx: IContext) {
    const cardID = request.pathParams?.cardID;
    if (!cardID) {
      throw ApiResponse.parameterRequired("cardID");
    }

    const orgID = request.queryParams?.orgid ?? ctx.user.orgID;

    const validator = new SetCardLimitRequestValidator();
    await validator.validate(request.requestBody);

    const card = await Service.getCardByID(ctx, cardID);
    if (!card) {
      throw ApiResponse.notFound();
    }
    //store the originalLimit for event metric tracking
    const originalLimit = card.limit;

    if (card.isPendingClose) {
      throw ApiResponse.forbidden(
        "A one-time card cannot be modified after the first transaction.",
      );
    }

    const isOpPermitted =
      AccessChecker.callerHasAccess(ctx.user, {
        roles: [RoleCode.FM],
        permissions: [Permissions.cards.action.issue],
      }) && (await Service.isOpPermittedByConstraints(ctx, "action.limits", { card }));

    if (!isOpPermitted) {
      throw ApiResponse.forbidden();
    }

    const allowVC = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: ctx.user.orgID },
        user: { key: ctx.user.ID, email: ctx.user.emailAddress },
      },
      "release-manage-virtual-cards",
    );

    if (!allowVC && card.cardFormat === CardFormat.virtual) {
      throw ApiResponse.invalidRequest("Cannot set limit for virtual card.");
    }

    Service.checkCardStatus(card);
    await Service.checkCardPermissions({ ctx, card, orgID });
    const organization = await Organizations.getOrganizationPrivate(orgID, ctx);

    const programInstance = Service.getCardProgramInstance(
      organization,
      card.cardProgramInstanceID,
      ctx,
    );

    if (!programInstance) {
      throw ApiResponse.invalidRequest("Card program does not exist.");
    }

    const limit = _.parseInt(request.requestBody.limit, 10);
    if (limit <= 0) {
      throw ApiResponse.invalidParameter("limit");
    }

    // TODO COR-3792: make this section reusable by TemplateChanged.ts

    // check for an active temporary limit schedule here, if one exists, modify the originalLimit instead of the card limit
    const activeTemporaryLimitSchedule = card.scheduledEvents?.find(
      (scheduledEvent: ScheduledCardEvent | ScheduledCardLimitEvent) => {
        return (
          scheduledEvent.type === ScheduledCardEventType.LimitChange &&
          scheduledEvent.status === "active"
        );
      },
    ) as ScheduledCardLimitEvent | undefined;

    if (activeTemporaryLimitSchedule) {
      if (activeTemporaryLimitSchedule.originalLimit != limit) {
        ctx.logger.info(
          "received a request to update the original limit of a card with an active temporary limit schedule, updating the original limit",
          { activeTemporaryLimitSchedule, cardID: card.cardReferenceID, newLimit: limit },
        );
        activeTemporaryLimitSchedule.originalLimit = limit;
        await Service.persistCardSchedules(card, ctx);
      }
    } else {
      ctx.logger.verbose(
        `Updating card ${card.cardReferenceID} limit from ${card.limit} to ${limit}`,
      );

      // TODO COR-3561 This needs to be aware of card templates.
      const profileLimits = createProfileLimits({
        cardLimit: limit,
        cardBehavior: card.cardBehavior ?? CardBehavior.standard,
      });

      await Service.setCardLimit(ctx, {
        card,
        profileLimits,
      });
      const comdataCard = await Service.getRawCardProfileByCard(ctx, card);
      const rawLimit = comdataCard.amountLimits?.cycleAmountLimit.toString();
      const rawBalance = comdataCard.amountLimits?.cycleAmountLimitAvailable.toString();

      if (!rawLimit || !rawBalance) {
        ctx.logger.warn(
          "Updated card limits were not returned from Corpay. Assuming card balance is reset to full limit.",
          {
            cardReferenceID: card.cardReferenceID,
            amountLimits: comdataCard.amountLimits,
            limit,
          },
        );
      }

      const balance = rawBalance ? i2cMsg.i2cAmountToPennies(rawBalance) : limit;

      // Looks like there is a small chance that Corpay will return previous limit
      // in the "get" call right after a limit change.
      // This can explain why we ignore value set in the next line
      // and always save to the database value passed to the "set" call.
      // Still we return this potentially outdated value back to the caller.
      card.limit = rawLimit ? i2cMsg.i2cAmountToPennies(rawLimit) : limit;
      card.balance = balance;

      if (Number.isNaN(card.limit) || Number.isNaN(card.balance)) {
        ctx.logger.warn(
          "Card balance or limit is NaN. This means returned raw values were not strings",
          {
            rawLimit,
            rawLimitType: typeof rawLimit,
            rawBalance,
            rawBalanceType: typeof rawBalance,
          },
        );
      }

      if (card.limit !== limit) {
        ctx.logger.warn(
          `Card limit after update does not match requested limit. Requested: ${limit}, Retrieved: ${card.limit}`,
          { cardReferenceID: card.cardReferenceID },
        );
      }

      card.balanceLastSyncedAt = Time.now();

      await Service.persistCardLimits(ctx, {
        cardReferenceID: card.cardReferenceID,
        limit,
        balance,
        profileLimits,
      });

      const cardBehavior = request.requestBody?.cardBehavior ?? CardBehavior.standard;

      const user = await Users.getByID_private(card.cardholderID, ctx);

      ctx.params?.metricEvents?.cardEdited(ctx.user.ID, {
        "card edited action taken": ["card limit changed"],
        "card format": determineCardFormat(card.cardFormat, cardBehavior),
        "card id": card.ID,
        "cardholder type": determineCardHolderType(user),
        "card limit change amount": limit - originalLimit,
        "card limit change method": "manual",
        "card reset frequency": [CardBehavior.singleTransaction, CardBehavior.neverReset].includes(
          cardBehavior,
        )
          ? CadenceFrequency.never
          : CadenceFrequency.monthly,
        "new card limit": limit,
      });
    }

    return ApiResponse.ok(card);
  }

  static async getCardSpent(request: Api.IRequest, ctx: IContext) {
    const cardID = request.pathParams?.cardID;
    if (!cardID) {
      throw ApiResponse.parameterRequired("cardID");
    }

    const orgID = request.queryParams?.orgid ?? ctx.user.orgID;

    const card = await Service.getCardByID(ctx, cardID);
    if (!card) {
      throw ApiResponse.notFound();
    }

    if (card["isProvisioning"]) {
      return ApiResponse.ok({ spent: 0, limit: card.limit });
    } else {
      const spentAndLimit = await Service.getCardSpent(orgID, card, ctx);
      return ApiResponse.ok({ spent: spentAndLimit.spent, limit: spentAndLimit.limit });
    }
  }

  static async requestCard(request: Api.IRequest, ctx: IContext) {
    return await API._requestCard(request.requestBody, request.queryParams?.orgid, ctx);
  }

  static async _requestCard(requestBody: ICardInfo, orgID: string | undefined, ctx: IContext) {
    const { address, cardProgramInstanceID, isAdminLocked, templateID, userID } = requestBody;
    const programInstanceID = cardProgramInstanceID;
    const shippingMethod = requestBody.shippingMethod ?? ShippingMethod.Standard;

    const hasAccess = AccessChecker.callerHasAccess(ctx.user, {
      roles: [RoleCode.FM],
      permissions: [Permissions.cards.action.issue],
    });

    if (!hasAccess) {
      return ApiResponse.forbidden();
    }

    const validator = new NewCardRequestValidator();
    await validator.validateRequest(requestBody, ctx);

    if (!isValidShippingAddress(address, shippingMethod)) {
      return ApiResponse.invalidRequest("Priority shipping is not available for PO Boxes");
    }

    const user = await Users.getByID_private(userID, ctx);
    if (!user) {
      return ApiResponse.invalidRequest("User does not exist.");
    }

    if (user.loginRestricted) {
      return ApiResponse.invalidRequest(
        "Cannot issue a card for a user who does not have login access",
      );
    }

    const defaultCostCenterID = (user.defaultCostCenterID || user.defaultCostCenter?.ID)!;
    const isOpPermitted = await Service.isOpPermittedByConstraints(ctx, "action.issue", {
      defaultCostCenterID,
    });
    if (!isOpPermitted) {
      return ApiResponse.forbidden();
    }

    const validCharacters = new RegExp(/^[a-z' -]+$/i);

    const CHARACTER_LIMIT = {
      firstName: 15,
      lastName: 20,
    } as const;

    const nameFields = ["firstName", "lastName"];
    for (const fieldName of nameFields) {
      user[fieldName] = user[fieldName].trim();
      if (!user[fieldName]) {
        throw ApiResponse.parameterRequired(String(fieldName));
      }
      if (user[fieldName].length > CHARACTER_LIMIT[fieldName]) {
        return ApiResponse.invalidRequest(
          `${fieldName} character limit exceeded ${CHARACTER_LIMIT[fieldName]}`,
        );
      }
      if (!validCharacters.test(user[fieldName])) {
        return ApiResponse.invalidRequest(`${fieldName} contains non-alphabetical character`);
      }
    }

    if (
      orgID && // if orgID provided - make sure it matches the orgID of the given user
      !_.isEqual(orgID, user.orgID)
    ) {
      ctx.logger.error(`User org ${user.orgID} and provided org ${orgID} differ`);
      return ApiResponse.invalidParameter("orgid");
    }
    const orgIDToUse = orgID || user.orgID;
    const organization = await Organizations.getOrganizationPrivate(orgIDToUse, ctx);

    const programInstance = Service.getCardProgramInstance(organization, programInstanceID, ctx);
    if (!programInstance) {
      ctx.logger.warn(`Card program ${programInstanceID} does not exist.`);
      return ApiResponse.invalidRequest("Card program does not exist.");
    }

    const program = await Service.getCardProgram(programInstance.programID, ctx);

    const limit = requestBody?.limit ?? 0;
    const templateData: Pick<ICardRequestInfo, "templateID" | "templateName"> = {
      templateID: null,
      templateName: NO_TEMPLATE,
    };

    // Make sure org has shipping address before ordering the card
    if (_.isEmpty(organization.shippingAddress)) {
      return ApiResponse.invalidRequest("ShippingAddress required to order a card.");
    }

    // make sure program and programInstance are active
    if (!program?.active || !programInstance.active) {
      return ApiResponse.invalidRequest(
        "A card cannot be requested because the card program is not active.",
      );
    }

    // Make sure program and programInstance have permissions to issue cards
    if (!program.issueCards || !programInstance.issueCards) {
      return ApiResponse.invalidRequest(
        "A card cannot be requested because cards are not being issued for the card program.",
      );
    }

    const advancedCardControlsEnabled = await isAdvancedCardControlsEnabled(ctx);
    const defaultCardBehavior = advancedCardControlsEnabled
      ? CardBehavior.customCycle
      : CardBehavior.standard;
    const cardBehavior = requestBody.cardBehavior ?? defaultCardBehavior;
    const defaultCardFormat =
      cardBehavior === CardBehavior.standard || cardBehavior === CardBehavior.customCycle
        ? CardFormat.physical
        : CardFormat.virtual;
    const cardFormat = requestBody.cardFormat ?? defaultCardFormat;
    const defaultCadence =
      cardBehavior === CardBehavior.standard || cardBehavior === CardBehavior.customCycle
        ? CadenceCycleMonthDays[1]
        : CadenceFrequency.never;
    const cadence = requestBody.cadence ?? defaultCadence;
    const firstName = requestBody.firstName ?? user.firstName;
    const lastName = requestBody.lastName ?? user.lastName;

    if (templateID) {
      const response = await getCardTemplateById(ctx, orgID!, templateID);
      if (!response)
        throw ApiResponse.notFound(`Card template with ID '${templateID}' was not found.`);

      if (response?.cardBehavior === cardBehavior) {
        templateData.templateID = response.ID;
        templateData.templateName = response.name;
      } else {
        throw ApiResponse.invalidRequest(
          `Card template type mismatch: expected ${cardBehavior}, got ${response.cardBehavior}.`,
        );
      }
    }

    try {
      const { cardReferenceID, last4 } = await Service.orderNewSupplementaryCard(ctx, {
        cadence,
        cardBehavior,
        cardFormat,
        firstName,
        lastName,
        limit,
        organization,
        program,
        programInstance,
        shippingMethod,
        user,
      });
      ctx.logger.verbose("Card ordered successfully.", { cardReferenceID, last4 });

      const hasCustomCardName =
        firstName.toLowerCase() !== user.firstName.toLowerCase() ||
        lastName.toLowerCase() !== user.lastName.toLowerCase();

      const order: ICardRequestInfo = {
        ID: Utils.newID(),
        cardBehavior,
        cardFormat,
        cardReferenceID,
        last4,
        type: program.type,
        limit,
        comdataID: programInstance.comdataID,
        firstName,
        lastName,
        hasCustomCardName,
        isAdminLocked,
        templateID: templateData.templateID,
        templateName: templateData.templateName,
      };

      const updateDB = await Service.addCardToDatabase(ctx, {
        userID: user.ID,
        cardInfo: order,
        orgID: orgIDToUse,
        programInstance,
        defaultCostCenterID: user.defaultCostCenterID || user.defaultCostCenter?.ID,
      });

      try {
        await writeCardEvent(ctx, {
          eventType: "addCard",
          orgID: orgIDToUse,
          data: updateDB,
        });
      } catch (err) {
        ctx.logger.error("Failed to update event store.", { error: err, cardInfo: updateDB });
      }

      ctx.params?.metricEvents?.cardIssued(ctx.user.ID, {
        "card id": updateDB.ID,
        "card limit": updateDB.limit,
        "card format": determineCardFormat(cardFormat, cardBehavior),
        "card type":
          programInstance.defaultLimitProfile && programInstance.defaultLimitProfile !== "000"
            ? "fleet"
            : "credit",
        "card reset frequency": ["singleTransaction", "neverReset"].includes(cardBehavior)
          ? CadenceFrequency.never
          : CadenceFrequency.monthly,
        "card issued reason": "new",
        "card issued method": "manual",
        "card shipping method": shippingMethod,
        "cardholder type": determineCardHolderType(user),
        "card name selected": updateDB.hasCustomCardName ? "custom" : "cardholder name",
      });

      if (isSyntheticCardProgram(programInstance.comdataID)) {
        await UtilsService.provisionSyntheticCard(ctx, updateDB.cardReferenceID);
      }

      const formatResponse = Service.formatCardEntryForReturn(updateDB);
      const responseValidator = new CardResponseValidator();
      await responseValidator.validate(formatResponse);

      return ApiResponse.ok(formatResponse);
    } catch (error) {
      const { err, output } = error as { err: unknown; output: string };
      if (output) {
        ctx.logger.error(`order card partially failed for ${output}`, {
          error: CIDError.exposeErrorProperties(err),
        });
      } else {
        ctx.logger.error("order card failed.", {
          error: CIDError.exposeErrorProperties(err ?? error),
        });
        return ApiResponse.serverError(err);
      }
    }
  }

  static getActiveCardProgram(organization?: IOrganization) {
    const cardPrograms = organization?.cardPrograms ?? [];
    return cardPrograms?.find((p) => p.active && p.issueCards);
  }

  static async bulkUpdateTemplatesForCard(request: Api.IRequest, ctx: IContext) {
    if (ctx.user.hasRole(RoleCode.CR)) {
      ctx.logger.info("Endpoint invoked by CR...");
      if (!request.queryParams?.orgid) throw ApiResponse.parameterRequired("orgid");
    }

    // Validate request body
    const validator = new BulkCardTemplateValidator();
    await validator.validate(request.requestBody);
    const { templateID, cardIds } = request.requestBody;

    const advancedCardControlsEnabled = await isAdvancedCardControlsEnabled(ctx);
    if (!advancedCardControlsEnabled) {
      throw ApiResponse.forbidden("Advanced MCC controls are not enabled.");
    }

    let cardTemplate: CardTemplate | null = null;
    let templateName = NO_TEMPLATE;

    if (templateID) {
      cardTemplate = await getCardTemplateById(ctx, ctx.user.orgID, templateID);
      if (!cardTemplate) {
        throw ApiResponse.notFound(`Card template with ID ${templateID} not found.`);
      }
      templateName = cardTemplate.name;
    }

    const cardsToUpdate: ICardEntry[] = [];
    const errorDetails: { cardID: string; reason: string }[] = [];

    for (const cardID of cardIds) {
      try {
        const card = await Service.getCardByID(ctx, cardID);
        if (!card) {
          errorDetails.push({ cardID, reason: "Card not found" });
          continue;
        }

        const isOpPermitted = await Service.isOpPermittedByConstraints(ctx, "write", { card });
        if (!isOpPermitted) {
          errorDetails.push({ cardID, reason: "Operation restricted by costcenter constraints" });
          continue;
        }

        if (cardTemplate && cardTemplate.cardBehavior !== card.cardBehavior) {
          errorDetails.push({
            cardID,
            reason: `Card behavior type mismatch: expected ${card.cardBehavior}, got ${cardTemplate.cardBehavior}`,
          });
          continue;
        }

        cardsToUpdate.push(card);
      } catch (err) {
        errorDetails.push({
          cardID,
          reason: `Unexpected error: ${err instanceof Error ? err.message : String(err)}`,
        });
      }
    }

    // If there are errors, return a detailed response
    if (errorDetails.length > 0) {
      return ApiResponse.invalidRequest(
        {
          message: "Some cards failed validation.",
          errors: errorDetails,
        },
        true,
      );
    }

    await Service.bulkSetCardTemplate({ ID: templateID, name: templateName }, cardsToUpdate, ctx);

    ctx.logger.verbose("Bulk template update completed successfully.", {
      cardIds,
    });

    return ApiResponse.ok({
      message: "Bulk card template update completed successfully.",
      updatedCards: cardIds,
    });
  }

  static async bulkRequestCard(request: Api.IRequest, ctx: IContext): Promise<any> {
    try {
      const cards = request.requestBody;

      const includeCardsObj = Utils.asBool(request.queryParams?.includecardsobj);
      const skipEvent = Utils.asBool(request.queryParams?.skipevent);

      const mainResult: ICard[] = [];
      const mainErrors = [];

      const validator = new BulkCardRequestValidator();
      await validator.validateRequest(cards);

      const userOrgID = ctx.user.orgID;
      const pathOrgID = request.queryParams?.orgid;
      let orgID: string;
      if (pathOrgID) {
        // if orgID provided - make sure it matches the orgID of the given user
        if (pathOrgID !== userOrgID) {
          ctx.logger.error(`User org ${ctx.user.orgID} and provided org ${pathOrgID} differ`);
          throw ApiResponse.invalidParameter("orgid");
        }

        orgID = pathOrgID;
      } else {
        orgID = userOrgID;
      }

      const organization: IOrganization = await Utils.retry(
        async () => await Organizations.getOrganizationPrivate(orgID, ctx),
        () => true,
        3,
      );
      const programInstance = API.getActiveCardProgram(organization);
      if (!programInstance) {
        ctx.logger.error("Card program does not exist in org", { orgID });
        throw ApiResponse.invalidRequest("Card program instance does not exist.");
      }
      const program = await Service.getCardProgram(programInstance.programID, ctx);
      if (!program) {
        ctx.logger.error(`Card program ${programInstance.programID} does not exist.`);
        throw ApiResponse.invalidRequest("Card program does not exist.");
      }
      // Make sure org has shipping address before ordering the card
      if (_.isEmpty(organization.shippingAddress)) {
        throw ApiResponse.invalidRequest("ShippingAddress required to order a card.");
      }
      // make sure program and programInstance are active
      if (!program.active || !programInstance.active) {
        throw ApiResponse.invalidRequest(
          "A card cannot be requested because the card program is not active.",
        );
      }
      // Make sure program and programInstance have permissions to issue cards
      if (!program.issueCards || !programInstance.issueCards) {
        throw ApiResponse.invalidRequest(
          "A card cannot be requested because cards are not being issued for the card program.",
        );
      }

      const allowBulkAdminLock = await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: orgID },
          user: { key: ctx.user.ID },
        },
        "release-bulk-admin-lock-and-one-time-card-enhancements",
      );

      const allowScheduledCardLimits = await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: ctx.user.orgID },
          user: { key: ctx.user.ID },
        },
        "release-scheduled-card-limits",
      );

      const advancedCardControlsEnabled = await isAdvancedCardControlsEnabled(ctx);
      const usersCardObject = {};
      for (const card of cards) {
        const { cardLimit, cardLock, limitFrequency, templateID, ...user } = card;
        try {
          const cardLimitNumber = Number.parseInt(cardLimit) || undefined;
          if (!user?.ID) {
            throw ApiResponse.invalidRequest("User does not exist.");
          }

          const userData = await Users.getByID_private(user.ID, ctx);
          if (!userData) {
            throw ApiResponse.invalidRequest("User does not exist.");
          }

          if (!_.isEqual(user?.orgID, ctx.user.orgID)) {
            ctx.logger.error(`User org ${ctx.user.orgID} and provided org ${user?.orgID} differ`);
          }

          if (!advancedCardControlsEnabled && templateID) {
            throw ApiResponse.forbidden("Advanced MCC controls are not enabled.");
          }

          let isAdminLocked: boolean | undefined;

          if (allowBulkAdminLock && cardLock) {
            if (cardLock === ExportCardLockStatus.Lock) {
              isAdminLocked = false;
            } else if (cardLock === ExportCardLockStatus.AdminLock) {
              isAdminLocked = true;
            } else {
              ctx.logger.info(`Skipping cardLock value ${cardLock}`);
            }
          }

          const defaultCostCenterID = (userData.defaultCostCenterID ||
            userData.defaultCostCenter?.ID)!;
          const isOpPermitted = await Service.isOpPermittedByConstraints(ctx, "action.issue", {
            defaultCostCenterID,
          });
          if (!isOpPermitted) {
            return ApiResponse.forbidden();
          }

          const limit = cardLimitNumber ?? DEFAULT_CARD_LIMIT;
          // TODO: add support for cardBehavior in bulk request
          const cardBehavior = advancedCardControlsEnabled
            ? CardBehavior.customCycle
            : CardBehavior.standard;
          const cardFormat = CardFormat.physical;
          const { 1: cadence } = CadenceCycleMonthDays;
          let templateName = NO_TEMPLATE;
          if (templateID) {
            const cardTemplate = await getCardTemplateById(ctx, ctx.user.orgID, templateID);
            if (!cardTemplate) {
              ctx.logger.warn(`Card template with ID ${templateID} not found.`);
              throw new Error(`Card template with ID ${templateID} not found.`);
            }
            if (cardTemplate?.cardBehavior !== cardBehavior) {
              ctx.logger.warn(
                `Card behavior type mismatch: expected ${cardBehavior}, got ${cardTemplate?.cardBehavior}.`,
              );
              throw new Error(
                `Card behavior type mismatch: expected ${cardBehavior}, got ${cardTemplate?.cardBehavior}.`,
              );
            }
            templateName = cardTemplate.name;
          }

          const shippingMethod = ShippingMethod.Standard;

          const { cardReferenceID, last4 } = await Service.orderNewSupplementaryCard(ctx, {
            cadence,
            cardBehavior,
            cardFormat,
            firstName: user.firstName,
            lastName: user.lastName,
            limit,
            organization,
            program,
            programInstance,
            shippingMethod,
            user,
          });
          ctx.logger.verbose("Card ordered successfully.", { cardReferenceID, last4 });
          const orderCardInfo: ICardRequestInfo = {
            ID: Utils.newID(),
            cardReferenceID,
            cardBehavior,
            cardFormat,
            comdataID: programInstance.comdataID,
            firstName: user.firstName,
            hasCustomCardName: false,
            isAdminLocked,
            last4,
            lastName: user.lastName,
            limit,
            templateID,
            templateName,
            type: program.type,
          };

          const cardDbBody: {
            cardInfo: ICardRequestInfo;
            defaultCostCenterID: string;
            orgID: string;
            programInstance: ICardProgramInstance;
            userID: string;
          } = {
            userID: user.ID,
            orgID,
            cardInfo: orderCardInfo,
            defaultCostCenterID,
            programInstance,
          };

          const cardInfo = await Service.addCardToDatabase(ctx, cardDbBody);

          ctx.logger.verbose("Card information stored successfully.", { cardInfo });
          cardInfo["userID"] = user.ID;
          await writeCardEvent(ctx, {
            eventType: "addCard",
            orgID,
            data: cardInfo,
            skipEvent,
          });

          if (isSyntheticCardProgram(programInstance.comdataID)) {
            await UtilsService.provisionSyntheticCard(ctx, cardInfo.cardReferenceID);
          }

          if (allowScheduledCardLimits && limitFrequency) {
            if (
              [
                CardBehavior.neverReset.toLocaleLowerCase(),
                CardBehavior.standard.toLocaleLowerCase(),
              ].includes(limitFrequency.toLocaleLowerCase())
            ) {
              await Service.setCardBehavior(cardInfo, limitFrequency, ctx);
            } else {
              ctx.logger.warn(`Limit frequency is not valid ${limitFrequency}`);
            }
          }

          // guarantee our response matches the swagger defn
          const formatResponse: ICard = Service.formatCardEntryForReturn(cardInfo);
          const cardValidator = new CardResponseValidator();

          await cardValidator.validate(formatResponse);
          usersCardObject[cardInfo["userID"]] = [cardInfo.ID];
          mainResult.push(formatResponse);
        } catch (e) {
          // @ts-expect-error TS2345
          mainErrors.push({ ...e, user: user.emailAddress, userID: user.ID });
          ctx.logger.error(`Failed card ordering process for ${user.emailAddress}`, { error: e });
        }
      }
      ctx.logger.verbose("Card ordering process final results", { mainErrors, mainResult });
      const response: any = { result: mainResult, errors: mainErrors };
      if (includeCardsObj) response.usersCardObject = usersCardObject;
      return ApiResponse.ok(response);
    } catch (e) {
      ctx.logger.error("Failed card ordering process", { error: e });
      // @ts-expect-error TS2339
      throw e?.statusCode >= 500
        ? ApiResponse.serverError(e)
        : // @ts-expect-error TS18046
          ApiResponse.invalidRequest(e.body ?? e);
    }
  }

  static async requestReplacementCard(request: Api.IRequest, ctx: IContext) {
    let orgID = Service.getOrgID(request, ctx);
    const requestBody = request.requestBody as ICardInfo;
    const cardReferenceID = "";
    const cardID = request.pathParams?.cardID;
    if (!cardID) {
      throw ApiResponse.parameterRequired("cardID");
    }

    let reissueType: ReissueType;
    let eventType: CardEventTypes;

    const reasonCode = requestBody.reasonCode?.toLowerCase();
    if (_.isEmpty(reasonCode)) {
      throw ApiResponse.parameterRequired("reasonCode");
    }

    switch (reasonCode) {
      case "damaged": {
        reissueType = ReissueType.SAME_CARD;
        eventType = "replaceDamagedCard";
        break;
      }
      case "expired": {
        reissueType = ReissueType.SAME_CARD_UPDATED_EXPIRY;
        eventType = "replaceExpiredCard";
        break;
      }
      case "lost": {
        reissueType = ReissueType.NEW_CARD;
        eventType = "replaceLostOrStolenCard";
        break;
      }
      case "stolen": {
        reissueType = ReissueType.NEW_CARD;
        eventType = "replaceLostOrStolenCard";
        break;
      }
      default:
        return ApiResponse.invalidRequest(`Invalid reason code: ${reasonCode}`);
    }

    ctx.logger.verbose(`card reissue type ${reissueType}.`);

    const { address, shippingMethod, userID } = requestBody as ICardInfo;
    if (!isValidShippingAddress(address, shippingMethod)) {
      return ApiResponse.invalidRequest("Priority shipping is not available for PO Boxes");
    }

    ctx.logger.verbose(`card information cardID ${cardID}.`);
    let card = await Service.getCardByID(ctx, cardID);
    if (!card) {
      return ApiResponse.notFound();
    }

    if (card.isPendingClose) {
      throw ApiResponse.forbidden(
        "A one-time card cannot be modified after the first transaction.",
      );
    }

    const isOpPermitted = await Service.isOpPermittedByConstraints(ctx, "action.replace", { card });
    if (!isOpPermitted && ctx.user.ID !== card.cardholderID) {
      throw ApiResponse.forbidden();
    }

    if (isSyntheticCard(card)) {
      ctx.logger.verbose("Replacement synthetic card.", { card });
    }
    ctx.logger.verbose(
      `card information found for id ${cardID} and ref id is ${cardReferenceID}.`,
      card,
    );

    const allowVC = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: ctx.user.orgID },
        user: { key: ctx.user.ID, email: ctx.user.emailAddress },
      },
      "release-manage-virtual-cards",
    );

    if (!allowVC && card.cardFormat === CardFormat.virtual) {
      return ApiResponse.invalidRequest("Cannot request a replacement card for a virtual card.");
    }

    Service.checkCardStatus(card);

    ctx.logger.verbose(
      `Ordering a replacement credit card, need org's shipping address. Getting org with ID ${card.orgID}`,
    );

    orgID = orgID || card.orgID;
    const organization = await Organizations.getOrganizationPrivate(orgID, ctx);

    const user = await Users.getByID_private(userID, ctx);

    if (!user) {
      return ApiResponse.invalidRequest("User does not exist.");
    }

    let orderReplacementCard: ICardRequestInfo;
    const newCardID: string = Utils.newID();
    if (isSyntheticCard(card)) {
      orderReplacementCard = {
        ID: newCardID,
        cardReferenceID: `TEST-${Math.random().toString(36).slice(2, 9).toUpperCase()}`,
        last4: _.random(1000, 9999).toString(),
        type: card.type,
        limit: card.limit,
        comdataID: card.comdataID,
        cardBehavior: card.cardBehavior,
        cardFormat: card.cardFormat,
        firstName: user.firstName,
        lastName: user.lastName,
        hasCustomCardName: false,
      } as ICardRequestInfo;
    } else {
      ctx.logger.verbose("ordering replacement card");

      if (shippingMethod) card["shippingMethod"] = shippingMethod;

      // NOTE: this call has the side effect of marking existing card as Stolen
      const output = await Service.orderReplacementCard(ctx, {
        card,
        reissueType,
        user,
        organization,
      });
      const cardFirstName = card.hasCustomCardName
        ? (card.firstName ?? user.firstName)
        : user.firstName;
      const cardLastName = card.hasCustomCardName
        ? (card.lastName ?? user.lastName)
        : user.lastName;

      const hasCustomCardName =
        cardFirstName.toLowerCase() !== user.firstName.toLowerCase() ||
        cardLastName.toLowerCase() !== user.lastName.toLowerCase();

      orderReplacementCard = {
        ID: newCardID,
        cardReferenceID: output.response.cardToken,
        last4: output.response.cardNumber?.slice(-4), // Extracting last 4 of the card from masked card number
        type: card.type,
        limit: card.limit,
        comdataID: card.comdataID,
        cardFormat: card.cardFormat ?? CardFormat.physical,
        firstName: cardFirstName,
        lastName: cardLastName,
        hasCustomCardName,
      } as ICardRequestInfo;

      ctx.logger.verbose("Card replaced successfully.", output);
    }
    if (_.isEqual(reissueType, ReissueType.NEW_CARD)) {
      ctx.logger.verbose("adding isClosed flag to", card.cardReferenceID);

      card.isActive = false;
      await Service.markExistingCardAsClosed(ctx, card, newCardID);
      card = await Service.getCardByID(ctx, cardID);
      if (!card) {
        return ApiResponse.notFound();
      }

      ctx.logger.verbose(`Card ${card.ID} was marked as closed`, card);

      ctx.params?.metricEvents?.cardStatusChanged(ctx.user.ID, {
        "card id": card.ID,
        "card format": determineCardFormat(card.cardFormat, card.cardBehavior),
        "card status action taken": determineCardStatusActionTaken({
          card,
          oldStatus: card.statusCode,
          newStatus: CardStatus.Closed,
        }),
        "card status changed method": "manual",
        "cardholder type": determineCardHolderType(user),
        "card auto close date": "",
        "scheduled card lock or unlock duration": 0,
      });
    }

    let updateCardDetailsToDB: ICardEntry & { reasonCode?: string; userID?: string };
    if (_.isEqual(reissueType, ReissueType.NEW_CARD)) {
      ctx.logger.verbose("adding card to db ", orderReplacementCard.cardReferenceID);
      updateCardDetailsToDB = await Service.addReplacementCardToDatabase(ctx, {
        userID,
        cardInfo: card,
        newCardID,
        newCardInfo: orderReplacementCard,
        defaultCostCenterID: user.defaultCostCenter?.ID,
      });

      ctx.logger.verbose("Replaced Card information stored successfully.", updateCardDetailsToDB);
    } else {
      ctx.logger.verbose("The card is either damaged or expired no need to update cards DB.", card);
      updateCardDetailsToDB = card;
    }

    ctx.logger.verbose("adding reissue details to original card to db ", card.cardReferenceID);

    await Service.addReissueFlagToCard(ctx, card, reasonCode);

    const cardInfo = updateCardDetailsToDB;
    cardInfo.userID = userID;
    cardInfo.reasonCode = reasonCode;

    ctx.logger.verbose("adding event to event store ", cardInfo);

    await writeCardEvent(ctx, {
      eventType,
      orgID: cardInfo.orgID,
      data: cardInfo,
    });

    const programInstance = organization.cardPrograms.find(
      (program) => program.ID === cardInfo.cardProgramInstanceID,
    );

    ctx.params?.metricEvents?.cardIssued(ctx.user.ID, {
      "card id": cardInfo.ID,
      "card limit": cardInfo.limit,
      "card format": determineCardFormat(
        orderReplacementCard.cardFormat,
        orderReplacementCard.cardBehavior,
      ),
      "card type":
        programInstance?.defaultLimitProfile && programInstance.defaultLimitProfile !== "000"
          ? "fleet"
          : "credit",
      "card reset frequency": ["singleTransaction", "neverReset"].includes(
        orderReplacementCard.cardBehavior,
      )
        ? CadenceFrequency.never
        : CadenceFrequency.monthly,
      "card issued reason": "replacement",
      "card issued method": "manual",
      "card shipping method": cardInfo.shippingMethod ?? ShippingMethod.Standard,
      "cardholder type": determineCardHolderType(user),
      "card name selected": cardInfo.hasCustomCardName ? "custom" : "cardholder name",
    });

    ctx.logger.verbose("Event store updated.");

    return ApiResponse.ok({
      cardID: cardInfo.ID,
      statusCode: CardStatus.IssuedInactive,
    });
  }

  /* @deprecated - use GET /spent instead */
  static async getActivity(request: Api.IRequest, ctx: IContext) {
    const orgID = request.queryParams?.orgid ?? ctx.user.orgID;
    const from = request.queryParams?.from;
    const to = request.queryParams?.to;
    const cardID = request.pathParams?.cardID;
    if (!cardID) {
      throw ApiResponse.invalidParameter("cardID");
    }

    //filters
    const limit = Number.parseInt(request.queryParams?.limit ?? "") || 25;
    let begin: string;
    let end: string;
    if (from) {
      const fromMoment = safeMomentCreate(from);
      if (fromMoment) {
        begin = fromMoment.toISOString();
      } else {
        return ApiResponse.invalidParameter("from");
      }
    } else {
      // shorthand to get to the first day of the current month
      begin = moment.utc(1, "DD").toISOString();
      ctx.logger.verbose(`defaulting to query from first of current month ${begin}`);
    }
    if (to) {
      const toMoment = safeMomentCreate(to);
      if (toMoment) {
        end = toMoment.toISOString();
      } else {
        return ApiResponse.invalidParameter("to");
      }
    } else {
      end = moment.utc().toISOString();
      ctx.logger.verbose(`defaulting to query to today ${end}`);
    }

    const card = await Service.getCardByID(ctx, cardID);
    if (!card) {
      return ApiResponse.notFound();
    }

    await Service.checkCardPermissions({ ctx, card, orgID });

    let spent: number | undefined;
    if (card["isProvisioning"]) {
      spent = 0;
    } else {
      const { spent: cardSpent } = await Service.getCardSpent(orgID, card, ctx);
      spent = cardSpent || 0;
    }

    const activity: ICardTransactionHistory = {
      balance: 0,
      statementBalance: 0,
      transactions: [],
    };
    const { transactions, statementBalance } = activity;

    const fullResponse = ApiResponse.pagedCollection(
      // @ts-expect-error TS2345
      request.requestURI,
      transactions,
      limit,
      ctx,
    ) as { body: Pagination.IPaginatedResponse; statusCode: number };

    // drop page count - we don't know it
    if (fullResponse.body.pagination) {
      // @ts-expect-error TS2322
      fullResponse.body.pagination.pages = null;
    }

    // insert our own special values
    const response: Record<string, unknown> = fullResponse.body;
    const cardLimit = card.limit ?? 1000000; // TODO: get default limit from card program

    response.balance = cardLimit - spent;
    response.statementBalance = statementBalance;
    response.limit = cardLimit;
    response.spent = spent;

    ctx.logger.verbose("Cards returning card activity", response);

    return ApiResponse.ok(response);
  }

  static setPIN() {
    return ApiResponse.notImplemented();
  }

  static async activateCard(request: Api.IRequest, ctx: IContext) {
    const cardID = request.pathParams?.cardID;
    if (!cardID) {
      throw ApiResponse.parameterRequired("cardID");
    }

    const orgID = request.queryParams?.orgid ?? ctx.user.orgID;
    const card = await Service.getCardByID(ctx, cardID);
    if (!card) {
      throw ApiResponse.notFound();
    }

    if (card.isPendingClose) {
      throw ApiResponse.forbidden(
        "A one-time card cannot be modified after the first transaction.",
      );
    }

    const isOwnCard = ctx.user.ID === card.cardholderID;
    const isOpPermitted =
      isOwnCard || (await Service.isOpPermittedByConstraints(ctx, "write", { card }));
    if (!isOpPermitted) {
      throw ApiResponse.forbidden();
    }

    Service.checkCardStatus(card);

    if (card.statusCode === CardStatus.Inactive && card.lockInfo?.isAdminLocked) {
      throw ApiResponse.forbidden("Spender can not change admin locked card status");
    }

    const validator = new CardActivationRequestValidator(card.type);
    await validator.validate(request.requestBody);

    let originalCard: ICardEntry;
    const lostCardID = card.replacementFor;
    if (lostCardID) {
      ctx.logger.verbose(
        `activating replacement for lost card.. find the original card.${lostCardID}`,
      );

      const original = await Service.getCardByID(ctx, lostCardID);
      if (!original) {
        return ApiResponse.invalidRequest("Original card not found.");
      }

      originalCard = original;
    } else {
      originalCard = card;
    }

    if (request.requestBody.last4 !== card.last4) {
      return ApiResponse.invalidRequest("Last 4 digits do not match.");
    }

    const response = await Service.activateCard(ctx, card);

    const responseCode = _.get(response, "ResponseCode");
    if (!_.isEqual(responseCode, "00")) {
      // @ts-expect-error TS2322
      const errorMessage: string = _.get(response, "ResponseDesc");
      ctx.logger.verbose("Card activate error message.", errorMessage);
      return ApiResponse.invalidRequest(errorMessage);
    }

    const allowAdminLock = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: ctx.user.orgID },
        user: { key: ctx.user.ID, email: ctx.user.emailAddress },
      },
      "release-admin-lock",
    );

    card.isActive = true;

    const oldStatus = card.statusCode;

    if (allowAdminLock && card.lockInfo && oldStatus === CardStatus.Inactive) {
      /* set Inactive card status in comdata if locked card was activated. Transactions must be blocked. */
      await Service.setCardStatus(card, CardStatus.Inactive, ctx);
    } else {
      card.statusCode = CardStatus.Open;
      ctx.logger.verbose(`card status changed from ${oldStatus} to ${card.statusCode}`);
    }

    await Service.persistCardStatus(card, ctx);

    const user = await Users.getByID_private(card.cardholderID, ctx);

    const metricEvent: CardStatusChangedProperties = {
      "card id": card.ID,
      "card format": determineCardFormat(card.cardFormat, card.cardBehavior),
      "card status action taken": determineCardStatusActionTaken({
        card,
        oldStatus,
        newStatus: card.statusCode,
        previousIsAdminLocked: card.lockInfo?.isAdminLocked,
        isAdminLocked: card.lockInfo?.isAdminLocked, // unchanged
      }),
      "card status changed method": "manual",
      "cardholder type": determineCardHolderType(user),
      "card auto close date": "",
      "scheduled card lock or unlock duration": 0,
    };

    ctx.params?.metricEvents?.cardStatusChanged(ctx.user.ID, metricEvent);

    if (originalCard.reissued) {
      await Service.removeReissueFlagFromCard(ctx, originalCard);

      ctx.logger.verbose("reissue flag is removed.");
    } else {
      ctx.logger.verbose("no need to remove reissue flag");
    }

    await writeCardEvent(ctx, {
      eventType: "updateCardStatus",
      orgID,
      data: card,
    });

    ctx.logger.verbose("Event store updated.");

    return ApiResponse.noContent();
  }

  static async cardApprovalRequest(request: Api.IRequest, ctx: IContext): Promise<any> {
    const orgID = request.queryParams?.orgid ?? ctx.user.orgID;
    if (!orgID) throw ApiResponse.parameterRequired("orgID");

    const body = request.requestBody;

    const [error] = Validators.SchemaValidator.validate(
      body,
      ctx.params!.OpenAPI.definitions,
      "CreateCardApprovalRequest",
    );
    if (error) throw ApiResponse.invalidRequest(`${error.property} ${error.message}`);

    const user = await Users.getByID_private(body.cardInfo.userID, ctx);
    if (!user) {
      throw ApiResponse.invalidRequest("User in cardInfo does not exist.");
    }

    if (user.loginRestricted)
      throw ApiResponse.invalidRequest(
        "Cannot request a card for a user who does not have login access",
      );

    try {
      const cardApprovalRequest = await MongoCardApprovalRequests.createCardApprovalRequest(
        ctx,
        orgID,
        body,
      );
      const event = {
        ID: body.cardInfo.userID,
        cardOrdering: {
          status: "cardApprovalRequested",
          cardApprovalRequestID: cardApprovalRequest.ID,
        },
      };

      await writeUserEvent(ctx, {
        eventType: "cardOrderingStatus",
        orgID,
        data: event,
      });
      ctx.logger.verbose("Event store updated.");
      return ApiResponse.ok({ ID: cardApprovalRequest.ID });
    } catch (err) {
      ctx.logger.error("Failed to update event store.", { error: err });
      throw ApiResponse.invalidRequest("Failed to insert card approval request to MongoDB");
    }
  }

  private static async getCardRequests(request: Api.IRequest, ctx: IContext) {
    try {
      const statusesParam = request.queryParams?.statuses;
      const statuses = _.isNil(statusesParam)
        ? [CardApprovalRequestStatus.InReview]
        : (decodeURIComponent(statusesParam).split(",") as CardApprovalRequestStatus[]);

      if (_.isEmpty(statuses)) {
        throw ApiResponse.invalidRequest("At least one status must be provided.");
      }

      for (const status of statuses) {
        const [error] = Validators.SchemaValidator.validate(
          status,
          // @ts-expect-error TS18048
          ctx.params.OpenAPI.definitions.CardRequestStatus,
        );

        if (error) {
          throw ApiResponse.invalidRequest(`${error.property} ${error.message}`);
        }
      }

      const cardRequests = await CardRequests.Handlers.handleGetAll(statuses, ctx);

      return ApiResponse.ok(cardRequests);
    } catch (err) {
      ctx.logger.error("Failed to get card requests.", { error: err });
      throw ApiResponse.serverError(err);
    }
  }

  private static async getCardRequestByID(request: Api.IRequest, ctx: IContext) {
    try {
      const cardRequestID = request.pathParams?.cardRequestID;
      if (!cardRequestID) {
        throw ApiResponse.invalidRequest("Card request ID must be provided.");
      }

      const cardRequest = await CardRequests.Handlers.handleGetByID(cardRequestID, ctx);

      return ApiResponse.ok(cardRequest);
    } catch (err) {
      ctx.logger.error("Failed to get card request by ID.", { error: err });

      if (err instanceof ApiResponse) {
        throw err;
      }

      if (err instanceof CardRequestHandlingError) {
        // @ts-expect-error TS2345
        throw ApiResponse.fromStatusCode(err.statusCode, err.message, err);
      }

      throw ApiResponse.serverError(err);
    }
  }

  private static async approveCardRequest(request: Api.IRequest, ctx: IContext) {
    try {
      const cardRequestID = request.pathParams?.cardRequestID;
      if (!cardRequestID) {
        throw ApiResponse.invalidRequest("Card request ID must be provided.");
      }

      const cardInfo = request.requestBody as Partial<ICardInfo>;

      const [error] = Validators.SchemaValidator.validate(
        request.requestBody,
        ctx.params?.OpenAPI.definitions,
        "ApproveCardRequestModel",
      );

      if (!_.isNil(error)) {
        throw ApiResponse.invalidRequest(`${error.property} ${error.message}`);
      }

      if (!_.isNil(cardInfo.limit)) {
        const limitInDollars = cardInfo.limit / 100;

        if (limitInDollars % 1 !== 0) {
          throw ApiResponse.invalidRequest("Limit must not contain cents.");
        }
      }

      const cardRequest = await CardRequests.Handlers.handleApprove(cardRequestID, ctx, cardInfo);

      return ApiResponse.ok(cardRequest);
    } catch (err) {
      ctx.logger.error("Failed to approve card request.", {
        error: CIDError.exposeErrorProperties(err),
      });

      if (err instanceof ApiResponse) {
        throw err;
      }

      if (err instanceof CardRequestHandlingError) {
        throw ApiResponse.fromStatusCode(err.statusCode!, err.message, err);
      }

      throw ApiResponse.serverError(err);
    }
  }

  private static async searchCardRequests(request: Api.IRequest, ctx: IContext) {
    try {
      const [error] = Validators.SchemaValidator.validate(
        request.requestBody,
        // @ts-expect-error TS18048
        ctx.params.OpenAPI.definitions.SearchCardRequestsModel,
      );

      if (error) {
        throw ApiResponse.invalidRequest(`${error.property} ${error.message}`);
      }

      const requestedForIDs = request.requestBody.requestedForIDs as string[];
      const statuses = request.requestBody.statuses as CardApprovalRequestStatus[];

      const cardRequests = await CardRequests.Handlers.search(requestedForIDs, statuses, ctx);

      return ApiResponse.ok(cardRequests);
    } catch (err) {
      ctx.logger.error("Failed to search card requests.", { error: err });

      if (err instanceof ApiResponse) {
        throw err;
      }

      if (err instanceof CardRequestHandlingError) {
        // @ts-expect-error TS2345
        throw ApiResponse.fromStatusCode(err.statusCode, err.message, err);
      }

      throw ApiResponse.serverError(err);
    }
  }

  private static async denyCardRequest(request: Api.IRequest, ctx: IContext) {
    try {
      const cardRequestID = request.pathParams?.cardRequestID;
      if (!cardRequestID) {
        throw ApiResponse.invalidRequest("Card request ID must be provided.");
      }

      const cardRequest = await CardRequests.Handlers.handleDeny(cardRequestID, ctx);

      return ApiResponse.ok(cardRequest);
    } catch (err) {
      ctx.logger.error("Failed to deny card request.", { error: err });

      if (err instanceof ApiResponse) {
        throw err;
      }

      if (err instanceof CardRequestHandlingError) {
        // @ts-expect-error TS2345
        throw ApiResponse.fromStatusCode(err.statusCode, err.message, err);
      }

      throw ApiResponse.serverError(err);
    }
  }

  private static async updateCardRequest(request: Api.IRequest, ctx: IContext) {
    try {
      const cardRequestID = request.pathParams?.cardRequestID;
      if (!cardRequestID) {
        throw ApiResponse.invalidRequest("Card request ID must be provided.");
      }
      const body = request.requestBody;
      const [error] = Validators.SchemaValidator.validate(
        body,
        ctx.params!.OpenAPI.definitions,
        "CreateCardApprovalRequest",
      );
      if (error) throw ApiResponse.invalidRequest(`${error.property} ${error.message}`);

      const cardRequest = await CardRequests.Handlers.handleUpdate(cardRequestID, ctx, body);
      return ApiResponse.ok(cardRequest);
    } catch (err) {
      ctx.logger.error("Failed to update card request.", { error: err });
      if (err instanceof ApiResponse) {
        throw err;
      }
      if (err instanceof CardRequestHandlingError) {
        // @ts-expect-error TS2345
        throw ApiResponse.fromStatusCode(err.statusCode, err.message, err);
      }
      throw ApiResponse.serverError(err);
    }
  }

  private static async deleteCardRequest(request: Api.IRequest, ctx: IContext) {
    try {
      const cardRequestID = request.pathParams?.cardRequestID;
      if (!cardRequestID) {
        throw ApiResponse.invalidRequest("Card request ID must be provided.");
      }
      await CardRequests.Handlers.handleDelete(cardRequestID, ctx);

      return ApiResponse.noContent();
    } catch (err) {
      ctx.logger.error("Failed to delete card request.", { error: err });

      if (err instanceof ApiResponse) {
        throw err;
      }

      if (err instanceof CardRequestHandlingError) {
        // @ts-expect-error TS2345
        throw ApiResponse.fromStatusCode(err.statusCode, err.message, err);
      }

      throw ApiResponse.serverError(err);
    }
  }

  private static async createCardSchedule(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<ApiResponse> {
    const schedule = request.requestBody as ScheduledCardEvent;
    const validator = new PostCardScheduleRequestValidator();
    const cardID = request.pathParams?.cardID ?? "";
    if (cardID === "") {
      throw ApiResponse.invalidRequest("cardID");
    }
    await validator.validateRequest(schedule);
    if (schedule.type === ScheduledCardEventType.LimitChange) {
      const limitSchedule = schedule as ScheduledCardLimitEvent;
      if (!limitSchedule.limit)
        throw ApiResponse.invalidRequest(`limit is required when type is ${limitSchedule.type}.`);
    }

    return CardScheduler.createCardSchedule(ctx, { cardID, schedule });
  }

  private static async createCardScheduleBulk(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<ApiResponse> {
    const { requestBody } = request;
    const validator = new PostCardScheduleBulkRequestValidator();
    await validator.validateRequest(requestBody);

    await CardScheduler.createCardSchedulesBulk(ctx, { data: requestBody });
    return ApiResponse.noContent();
  }

  private static async deleteCardSchedule(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<ApiResponse> {
    const cardID = request.pathParams?.cardID ?? "";
    if (cardID === "") {
      throw ApiResponse.invalidRequest("cardID");
    }
    const eventID = request.pathParams?.eventId ?? "";
    if (eventID === "") {
      throw ApiResponse.invalidRequest("eventID");
    }
    const result = await CardScheduler.deleteCardSchedule(ctx, {
      eventID,
      cardID,
    });

    return ApiResponse.ok(result);
  }

  private static getCardSchedule(request: Api.IRequest, ctx: IContext): Promise<ApiResponse> {
    const cardID = request.pathParams?.id ?? "";
    if (cardID === "") {
      throw ApiResponse.invalidRequest("cardID");
    }
    const eventType = request.pathParams?.eventType ?? "";
    if (eventType === "") {
      throw ApiResponse.invalidRequest("eventType");
    }
    return CardScheduler.getCardSchedule({
      ctx,
      cardID,
      eventType: eventType as TScheduledCardEventType,
    });
  }

  private static async getAllCardSchedules(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<ApiResponse> {
    const id = request.queryParams?.eventType ?? "";
    if (id === "") {
      throw ApiResponse.invalidRequest("id");
    }
    return ApiResponse.ok(await CardScheduler.getCardSchedules({ ctx, id }));
  }

  private static async updateCardSchedule(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const cardID = request.pathParams?.cardID;
    if (!cardID) {
      throw ApiResponse.parameterRequired("cardID");
    }
    const eventID = request.pathParams?.eventId;
    if (!eventID) {
      throw ApiResponse.parameterRequired("eventID");
    }
    await new PutCardScheduleRequestValidator().validateRequest(request.requestBody);
    const result = await CardScheduler.updateCardSchedule(ctx, {
      cardID,
      eventID,
      schedule: request.requestBody as unknown as UpdateScheduleRequest,
    });
    return ApiResponse.ok(result);
  }

  private static async handleScheduledEventRequest(
    request: Api.IRequest,
    ctx: IContext,
  ): Promise<IApiResponse> {
    const { httpMethod, requestBody, resourcePath } = request;
    ctx.logger.info("Handling Event Scheduler request", { httpMethod, resourcePath, requestBody });
    if (!requestBody) {
      throw ApiResponse.requestBodyRequired();
    }
    const payload = requestBody as CardEventPayload;

    return CardScheduler.handleScheduledEvent(payload, ctx);
  }

  async onEventBridgeEvent(event: any, ctx: IContext): Promise<IApiResponse> {
    const { action } = event;

    if (action === "SendScheduledEventReminders") {
      try {
        const oneDayFromNow = DateTime.now().plus({ days: 1 }).toFormat("yyyy-MM-dd");
        const oneDayParams = await CardSchedulerNotificationService.getDataForReminders(ctx, {
          effectiveDate: oneDayFromNow,
          scheduleTypes: ["admin-lock", "admin-unlock", "limit-change"],
        });
        await CardSchedulerNotificationService.sendPushNotificationReminders(ctx, oneDayParams);

        const threeDaysFromNow = DateTime.now().plus({ days: 3 }).toFormat("yyyy-MM-dd");
        const threeDaysParams = await CardSchedulerNotificationService.getDataForReminders(ctx, {
          effectiveDate: threeDaysFromNow,
          scheduleTypes: ["close"],
        });
        await CardSchedulerNotificationService.sendPushNotificationReminders(ctx, threeDaysParams);
        await CardSchedulerEmailService.sendEmailReminders(ctx, threeDaysParams);

        const today = DateTime.now().toFormat("yyyy-MM-dd");

        const data = await CardSchedulerNotificationService.getDataForPostExecutionNotifications(
          ctx,
          today,
        );
        await CardSchedulerNotificationService.sendPostExecutionPushNotifications(ctx, data);
        await CardSchedulerEmailService.sendPostExecutionEmails(ctx, data);
      } catch (error) {
        ctx.logger.error("Failed to send push notifications.", { error });
        if (error instanceof ApiResponse) {
          throw error;
        }
        throw ApiResponse.serverError(error);
      }
      return ApiResponse.ok("success");
    }

    throw ApiResponse.notImplemented();
  }
}
