import { randomBytes } from "crypto";
import _ from "lodash";
import moment from "moment";

import { extract } from "@core/cache-injector";
import type { CardTemplate } from "@core/card-templates-sdk";
import {
  getCardTemplateById,
  getCardTemplatesByIds,
  NO_TEMPLATE,
} from "@core/card-templates-sdk/src/server";
import {
  CadenceFrequency,
  CardBehavior,
  CardFormat,
  CardProcessorEventTypes,
  CardProgramType,
  CardStatus,
  createProfileLimits,
  getCadenceFrequency,
  isSyntheticCard,
  pickCardControls,
  ScheduledEventStatus,
  ShippingMethod,
  type CardProgramReissuanceScenariosType,
  type ICard,
  type ICardEntry,
  type ICardProgram,
  type ICardProgramInstance,
  type IComdataCardID,
  type IComdataCustomerID,
  type IProfileLimits,
  type ScheduledCardEvent,
  type TCadence,
  type TCadenceFrequency,
  type TCardBehavior,
  type TCardLimits,
} from "@core/cards-sdk";
import {
  Card,
  Organizations,
  Users,
  Users as UsersService,
  type IOrganization,
} from "@core/center-sdk";
import {
  AccessChecker,
  ApiResponse,
  CANADIAN_POSTAL_CODE_REGEX,
  CIDError,
  Constraints,
  FeatureTogglesV2,
  Permissions,
  RoleCode,
  Time,
  Utils,
  type Api,
  type IAddress,
  type IContext,
  type IUser,
  type IUserBase,
  type IUserWithData,
} from "@core/common";
import { SanctionStatus } from "@core/common/src/interfaces/User";
import { getDBClient, type IAttributeMap } from "@core/dynamodb";
import {
  getCardStatus,
  i2cMsg,
  type ComdataSOAP,
  type ICardRequest,
  type ICorpayCardsApiRestClient,
  type IMFACardTransactionHistoryTransaction,
  type IProcessorProxyClient,
  type ProcessorProxyClientFactory,
} from "@core/processor-client";
import type { ICreateCardRequest } from "@core/processor-client/src/interfaces/ICorpayCardsApiRestClient";

import type { IDsFilterData } from "./CardEntryFilter/types";
import { CardScheduler } from "./CardScheduler";
import { CardsSQSClient } from "./CardsSQSClient";
import { writeCardEvent } from "./EventStore";
import {
  determineCardFormat,
  determineCardHolderType,
  determineCardStatusActionTaken,
} from "./metricsUtils";

/** The dynamodb table name for Cards data (to prevent typos) */
export const CARDS_TABLE_NAME = "Cards";

/**
 * When updating a card status to one of the values in this set, the card should
 * also be disabled / un-enrolled.
 */
const DisableForStatus = new Set([
  CardStatus.Lost,
  CardStatus.Stolen,
  CardStatus.Closed,
  CardStatus.LostCardNotCaptured,
  CardStatus.StolenCardNotCaptured,
  CardStatus.FraudBlocked,
]);

export type ICardRequestInfo = {
  ID: string;
  cardBehavior: TCardBehavior;
  cardFormat: CardFormat;
  cardReferenceID: string;
  firstName: string;
  hasCustomCardName: boolean;
  last4: string;
  lastName: string;
  limit: number;
  type: string;
  comdataID?: IComdataCardID;
  isAdminLocked?: boolean;
  scheduledEvents?: ScheduledCardEvent[];
  templateID?: string | null;
  templateName?: string;
};

export type IProvisioningCard = {
  cardReferenceID: string;
  isProvisioning: "Y";
  timeStamp: string;
};

export type IReissued = {
  reasonCode: string;
};

type GetCardListingInput = {
  accountCode: string;
  customerID: string;
  maskCardFlag?: ComdataSOAP.MaskCardFlag;
};

type OrderNewSupplementaryCardInput = {
  cardBehavior: TCardBehavior;
  cardFormat: CardFormat;
  firstName: string;
  lastName: string;
  limit: number;
  organization: IOrganization;
  program: ICardProgram;
  programInstance: ICardProgramInstance;
  shippingMethod: ShippingMethod;
  user: IUserBase;
  advancedCardControlsEnabled?: boolean;
  cadence?: TCadence;
};

type GetCreditCardRequestObjectInput = {
  card: ICardEntry;
  organization: IOrganization;
  user: IUserBase;
};

type GetCardsFilters = {
  /** aka card.cardBehavior */
  behaviors?: TCardBehavior[];
  /** When searching closed cards, restrict by closedAt datetime */
  closedAt?: { after?: string; before?: string };
  /** If true, will explicitly exclude cards matching type==mfa */
  excludeMFA?: boolean;
  /** aka card.cardFormat */
  formats?: CardFormat[];
  /** Filter by card ID or cardholderID */
  idsFilter?: IDsFilterData;
  /** aka card.isPendingClose */
  isPendingClose?: boolean;
  /** aka card.statusCode */
  statuses?: CardStatus[];
};

/**
 * The templateID-statusCode-index index only contains a subset of properties.
 */
export type TPartialCardByTemplateID = {
  ID: ICardEntry["ID"];
  cardReferenceID: ICardEntry["cardReferenceID"];
  orgID: ICardEntry["orgID"];
  statusCode: ICardEntry["statusCode"];
  templateID: ICardEntry["templateID"];
};

const CUSTOM_CARD_RESPONSE_SORTING_FIELD = {
  cardholderName: "cardholderName",
  cardName: "cardName",
  date: "date",
} as const;

export type SecurityInfo = {
  securityCode: string;
  unmaskedCardNumber: string;
};

export class Service {
  static async isUserSanctionsRejectedOrRegionBlocked(
    ctx: IContext,
    userID: string,
  ): Promise<boolean> {
    try {
      const user = await Users.getByID_private(userID, ctx);
      if (!user) {
        return false;
      }

      return (
        user.sanctionStatus === SanctionStatus.Rejected ||
        user.sanctionStatus === SanctionStatus.RegionBlocked
      );
    } catch (error) {
      ctx.logger.error("Failed to check user sanctions status", { error, userID });
      return false;
    }
  }

  static async validateSanctionsForCardOperation(
    ctx: IContext,
    userID: string,
    operation: "issue" | "replace" | "create" | "create-replacement",
  ): Promise<void> {
    const isSanctionsRejected: boolean = await Service.isUserSanctionsRejectedOrRegionBlocked(
      ctx,
      userID,
    );

    const isFMOrTravelArranger =
      ctx.user.hasRole(RoleCode.FM) || ctx.user.hasRole(RoleCode.travelArranger);

    if (isSanctionsRejected && isFMOrTravelArranger) {
      const logMessage = `Card ${operation} blocked due to sanctions rejection`;
      ctx.logger.warn(logMessage, {
        cardholderID: userID,
        requesterID: ctx.user.ID,
        requesterRoles: ctx.user.roles,
      });

      const errorMessages = {
        issue: "Unable to issue card at this time",
        replace: "Unable to replace card at this time",
        create: "Unable to create card at this time",
        "create-replacement": "Unable to create replacement card at this time",
      };

      throw ApiResponse.forbidden(errorMessages[operation]);
    }
  }

  static getCanonicalAddress(org: IOrganization, input: IAddress): IAddress {
    // If an address field is not available we want to pass an empty string
    let address1 = " ";
    let address2 = " ";
    let address3 = " ";

    if (org) {
      if (org.name) {
        address1 = org.name;
      }
      if (input.address || input.address1) {
        address2 = input.address || input.address1;
      }
      if (input.address2) {
        address3 = input.address2;
      }
    } else {
      if (input.address || input.address1) {
        address1 = input.address || input.address1;
      }
      if (input.address2) {
        address2 = input?.address2;
      }
    }

    // reconcile various formats with that we expect
    // address || address1 can arrive as "first line"
    // as well address2 can arrive as "second line"
    // we need to convert to address1 and/or address2.
    const canonical: IAddress = {
      address1,
      address2,
      address3,
      city: input.city,
      state: input.state,
      country: input.country,
      postalCode: input.postalCode,
    };

    return canonical;
  }

  static getCanonicalShippingAddress(orgName: string, input: any): IAddress {
    // If an address field is not available we want to pass an empty string
    let address1 = " ";
    let address2 = " ";
    let address3 = " ";
    let address4 = " ";
    let address5 = " ";

    if (orgName) {
      address1 = orgName || " ";
      address2 = input.address1 || " ";
      address3 = input.address2 || " ";
      address4 = input.address3 || " ";
      address5 = input.address4 || " ";
    } else {
      address1 = input.address1 || " ";
      address2 = input.address2 || " ";
      address3 = input.address3 || " ";
      address4 = input.address4 || " ";
      address5 = input.address5 || " ";
    }

    // reconcile various formats with that we expect
    // address || address1 can arrive as "first line"
    // as well address2 can arrive as "second line"
    // we need to convert to address1 and/or address2.
    const canonical: IAddress = {
      address1,
      address2,
      address3,
      address4,
      address5,
      city: input.city,
      state: input.state,
      country: input.country,
      postalCode: input.postalCode,
    };

    return canonical;
  }

  static async addCardToDatabase(
    ctx: IContext,
    {
      userID,
      cardInfo,
      orgID,
      defaultCostCenterID,
      programInstance,
    }: {
      cardInfo: ICardRequestInfo;
      orgID: string;
      programInstance: ICardProgramInstance;
      userID: string;
      defaultCostCenterID?: string;
    },
  ) {
    await Service.validateSanctionsForCardOperation(ctx, userID, "create");

    const record: Record<string, unknown> = {
      cardReferenceID: cardInfo.cardReferenceID,
      timeStamp: new Date().toISOString(),
      ID: cardInfo.ID,
      orgID,
      cardholderID: userID,
      defaultCostCenterID,
      last4: cardInfo.last4,
      statusCode: CardStatus.IssuedInactive,
      cardProgramInstanceID: programInstance.ID,
      type: cardInfo.type,
      limit: cardInfo.limit,
      balance: cardInfo.limit,
      balanceLastSyncedAt: Time.now(),
      comdataID: cardInfo.comdataID,
      isActive: false,
      isPendingClose: false,
      isProvisioning: "Y",
      cardBehavior: cardInfo.cardBehavior || CardBehavior.standard,
      cardFormat: cardInfo.cardFormat,
      firstName: cardInfo.firstName,
      lastName: cardInfo.lastName,
      hasCustomCardName: cardInfo.hasCustomCardName,
    };

    const allowAdminLock = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: ctx.user.orgID },
        user: { key: ctx.user.ID, email: ctx.user.emailAddress },
      },
      "release-admin-lock",
    );

    if (
      cardInfo.cardFormat === CardFormat.virtual ||
      cardInfo.cardBehavior === CardBehavior.singleTransaction
    ) {
      record.isActive = true;
    }

    if (allowAdminLock && typeof cardInfo.isAdminLocked === "boolean") {
      record.lockInfo = { isAdminLocked: cardInfo.isAdminLocked };
      record.statusCode = CardStatus.Inactive;
    }

    if (cardInfo.templateID) {
      record.templateID = cardInfo.templateID;
      record.templateName = cardInfo.templateName;
    }

    // Handling Comdata credit card entry
    if (!_.isEmpty(cardInfo.comdataID)) {
      record.comdataID = cardInfo.comdataID;
      if (programInstance.defaultLimitProfile) {
        record.limitProfile = programInstance.defaultLimitProfile;
      }
    }

    ctx.logger.verbose("Writing card info to the cards database", { record });
    await getDBClient(ctx).write({
      tableName: CARDS_TABLE_NAME,
      itemToPut: record,
    });

    return record as ICardEntry;
  }

  static async updateCardExpiryBasedOnScenario(
    ctx: IContext,
    {
      scenario,
      cardReferenceID,
      monthsBeforeExpiry,
      newExpirationYYMM,
    }: {
      cardReferenceID: string;
      monthsBeforeExpiry?: number;
      newExpirationYYMM?: string;
      scenario?: CardProgramReissuanceScenariosType;
    },
  ) {
    const allowCardReissuance = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: ctx.user.orgID },
      },
      "release-card-reissuance-backend",
    );
    ctx.logger.info(`Card reissuance flag is ${allowCardReissuance}`);
    if (!allowCardReissuance) {
      return ApiResponse.forbidden("Card reissuance is not allowed on this org");
    }
    const card = await Service.getCardByReferenceID(ctx, cardReferenceID);

    if (!card) {
      ctx.logger.warn(`Could not find card with referenceID ${cardReferenceID}`);
      return Promise.reject(ApiResponse.notFound());
    }

    const [expirationYYMM, previousExpirationYYMM] = Card.getNewExpiry({
      scenario,
      monthsToExpiry: monthsBeforeExpiry,
      cardFormat: card.cardFormat,
    });

    ctx.logger.verbose("Writing card info to the cards database", { card });
    await getDBClient(ctx).write({
      tableName: CARDS_TABLE_NAME,
      itemToPut: {
        ...card,
        // prefer recalculated expiration since card and org expirationYYMM might differ after new cards were reissued
        expirationYYMM: expirationYYMM ?? newExpirationYYMM,
        previousExpirationYYMM,
      },
    });

    return ApiResponse.ok({
      expirationYYMM: expirationYYMM ?? newExpirationYYMM,
      previousExpirationYYMM,
    });
  }

  static async addReplacementCardToDatabase(
    ctx: IContext,
    {
      userID,
      cardInfo,
      newCardInfo,
      defaultCostCenterID,
      newCardID,
    }: {
      cardInfo: ICardEntry;
      newCardInfo: ICardRequestInfo;
      userID: string;
      defaultCostCenterID?: string;
      newCardID?: string;
    },
  ) {
    await Service.validateSanctionsForCardOperation(ctx, userID, "create-replacement");

    const updatedScheduledEvents = cardInfo.scheduledEvents?.map((event) => {
      return event.originalCardId ? event : { ...event, originalCardId: cardInfo.ID };
    });

    const record: ICardEntry = {
      cardReferenceID: newCardInfo.cardReferenceID,
      timeStamp: new Date().toISOString(),
      ID: newCardID ?? Utils.newID(),
      orgID: cardInfo.orgID,
      cardholderID: userID,
      defaultCostCenterID,
      last4: newCardInfo.last4,
      statusCode: CardStatus.IssuedInactive,
      cardBehavior: cardInfo.cardBehavior || CardBehavior.standard,
      cardFormat: cardInfo.cardFormat || CardFormat.physical,
      cardProgramInstanceID: cardInfo.cardProgramInstanceID,
      type: cardInfo.type,
      limit: cardInfo.limit,
      limitProfile: cardInfo.limitProfile,
      balance: cardInfo.limit,
      balanceLastSyncedAt: Time.now(),
      isPendingClose: false,
      isActive: false,
      isLimitProfileLocked: cardInfo.isLimitProfileLocked,
      replacementFor: cardInfo.ID,
      comdataID: cardInfo.comdataID,
      firstName: newCardInfo.firstName,
      lastName: newCardInfo.lastName,
      hasCustomCardName: newCardInfo.hasCustomCardName,
      scheduledEvents: updatedScheduledEvents,
    };

    // add the isProvisioning flag if the card is not a test card
    if (!isSyntheticCard(newCardInfo)) record.isProvisioning = "Y";

    ctx.logger.verbose("Writing replacement card info to the cards database", { record });
    await getDBClient(ctx).write({
      tableName: CARDS_TABLE_NAME,
      itemToPut: record,
    });

    return record as ICardEntry;
  }

  static async markExistingCardAsClosed(ctx: IContext, cardInfo: ICardEntry, replacedByID: string) {
    await getDBClient(ctx).write({
      tableName: CARDS_TABLE_NAME,
      itemToPut: {
        ...cardInfo,
        replacedBy: replacedByID,
        closedAt: new Date().toISOString(),
        statusCode: CardStatus.Closed,
      },
    });
  }

  static async addReissueFlagToCard(ctx: IContext, cardInfo: ICardEntry, reasonCode: string) {
    const reissue: IReissued = {
      reasonCode,
    };

    ctx.logger.verbose("updating reissue flag for card", { cardInfo });
    await getDBClient(ctx).write({
      tableName: CARDS_TABLE_NAME,
      itemToPut: {
        ...cardInfo,
        reissued: reissue,
      },
    });
  }

  static async removeReissueFlagFromCard(
    ctx: IContext,
    { reissued, ...cardInfo }: ICard | ICardEntry,
  ) {
    if (reissued) {
      ctx.logger.verbose("removing reissue flag for card", { cardInfo });
      await getDBClient(ctx).write({
        tableName: CARDS_TABLE_NAME,
        itemToPut: cardInfo,
      });
    }
  }

  /**
   * Persist a card record to the database.
   */
  static async persistCardChanges(
    ctx: IContext,
    { cardInfo, logMessage }: { cardInfo: ICard | ICardEntry; logMessage: string },
  ) {
    ctx.logger.verbose(`persisting card changes: ${logMessage}`, { cardInfo });

    await getDBClient(ctx).write({
      tableName: CARDS_TABLE_NAME,
      itemToPut: {
        ...cardInfo,
        // There is a sparse index on template ID, so we must ensure that we pass undefined, not null
        templateID: cardInfo.templateID ?? undefined,
      },
    });
  }

  // @deprecated Call persistCardChanges() directly or update to persist only card status
  static async persistCardStatus(cardInfo: ICard | ICardEntry, ctx: IContext) {
    return await Service.persistCardChanges(ctx, {
      cardInfo,
      logMessage: "updating card status",
    });
  }

  // @deprecated Call persistCardChanges() directly or update to persist only schedules
  static async persistCardSchedules(cardInfo: ICardEntry, ctx: IContext) {
    return await Service.persistCardChanges(ctx, {
      cardInfo,
      logMessage: "updating one or more card schedules ",
    });
  }

  // @deprecated Call persistCardChanges() directly or update to persist only cost center
  static async updateCardDefaultCostCenter(cardInfo: ICard | ICardEntry, ctx: IContext) {
    return await Service.persistCardChanges(ctx, {
      cardInfo,
      logMessage: "updating card defaultCostCenter",
    });
  }

  static async bulkSetCardTemplate(
    template: { ID: string; name: string },
    cardsToUpdate: ICardEntry[],
    ctx: IContext,
  ): Promise<void> {
    await Utils.forEachBatch(
      cardsToUpdate,
      async (items) => {
        await getDBClient(ctx).write(
          ...items.map((card) => ({
            tableName: CARDS_TABLE_NAME,
            itemToPut: {
              ...card,
              templateID: template.ID || undefined,
              templateName: template.name,
            },
          })),
        );
      },
      25,
    );
  }

  static async setCardTemplate(
    cardInfo: ICard | ICardEntry,
    templateID: string | null,
    ctx: IContext,
  ): Promise<void> {
    ctx.logger.verbose("Updating card template ID and name in the cards database", {
      cardInfo,
      templateID,
    });

    let templateName = NO_TEMPLATE;

    if (templateID) {
      const cardTemplate = await getCardTemplateById(ctx, ctx.user.orgID, templateID);
      if (!cardTemplate) {
        const message = `Card template with ID ${templateID} not found.`;
        const details = { orgID: ctx.user.orgID, userID: ctx.user.ID, cardID: cardInfo.ID };
        ctx.logger.warn(message, details);
        throw new CIDError(message, { details });
      }
      if (cardTemplate.cardBehavior !== cardInfo.cardBehavior) {
        const message = `Card behavior type mismatch: expected ${cardInfo?.cardBehavior}, got ${cardTemplate?.cardBehavior}.`;
        const details = { orgID: ctx.user.orgID, userID: ctx.user.ID, cardID: cardInfo.ID };
        ctx.logger.warn(message, details);
        throw new CIDError(message, { details });
      }
      templateName = cardTemplate.name;
    }

    await getDBClient(ctx).write({
      tableName: CARDS_TABLE_NAME,
      itemToPut: {
        ...cardInfo,
        templateID: templateID || undefined,
        templateName,
      },
    });

    ctx.logger.verbose("Card template successfully updated in the database", { cardInfo });
  }

  static async completeProvision(
    ctx: IContext,
    {
      cardReferenceID,
      cardStatus,
      lastFour,
      expirationYYMM,
      balance,
      profileLimits,
    }: {
      cardReferenceID: string;
      cardStatus: CardStatus;
      balance?: number;
      expirationYYMM?: string;
      lastFour?: string;
      profileLimits?: IProfileLimits;
    },
  ): Promise<void> {
    const card = await Service.getCardByReferenceID(ctx, cardReferenceID);
    if (!card) {
      throw new Error(`Card not found for ${cardReferenceID}`);
    }

    delete card["isProvisioning"];

    card.statusCode = cardStatus;

    try {
      if (!(expirationYYMM || card.expirationYYMM)) {
        const res = await Service.getCardRaw(ctx, cardReferenceID);
        // eslint-disable-next-line no-param-reassign
        expirationYYMM = moment(res.body?.comdata.cardDetails.cardExpiration).format("YYMM");
      }
    } catch (err) {
      ctx.logger.error(`Failed to get card expiration for ${cardReferenceID}`, { error: err });
    }

    card.expirationYYMM = expirationYYMM ?? card.expirationYYMM;
    card.balance = balance ?? card.balance;
    card.balanceLastSyncedAt = Time.now();

    if (lastFour) card.last4 = lastFour;

    ctx.logger.verbose(`Finalizing provisioning, updating card ${cardReferenceID}`, { card });

    try {
      await getDBClient(ctx).write({
        tableName: CARDS_TABLE_NAME,
        itemToPut: {
          ...card,
          cardReferenceID,
          profileLimits,
        },
      });

      ctx.logger.verbose(`Finished finalizing provisioning, updating card ${cardReferenceID}`);
      await Service.completeProvisionPushNotification(card, ctx);
    } catch (err) {
      ctx.logger.error(`Failed provisioning, updating card ${cardReferenceID}`, { error: err });
      throw err;
    }
  }

  // send after completeProvision
  static async completeProvisionPushNotification(card: ICard | ICardEntry, ctx: IContext) {
    ctx.logger.verbose(`Sending push notification to ${card.cardholderID} about issuing new card`);
    await writeCardEvent(ctx, {
      eventType: "issueCard",
      orgID: card.orgID,
      data: card,
    });
  }

  /**
   * Certain card configurations should be automatically closed based on current conditions
   * (of the card, of the date/time, etc). This methods checks those conditions, and closes
   */
  static async autoCloseCardIfAppropriate(
    ctx: IContext,
    card: ICard | ICardEntry,
  ): Promise<ICard | ICardEntry> {
    // No point in closing a card that is not currently open
    if (card.statusCode != CardStatus.Open) {
      return card;
    }

    // Check various card configurations/states to see if the card should be closed
    let shouldClose = false;
    switch (card?.cardBehavior) {
      case CardBehavior.singleTransaction:
        // Note: At the time of writing this code, we don't know how multi-settle "sub-transactions"
        // will appear in the data feed. Instead of checking the number of transactions used, we
        // rely on the card being configured properly to accept only a single transaction, and
        // CorPay to update this value accordingly. This would also allow us to support a future
        // cardBehavior for "auto close after N transactions."
        if (!card.cardLimits?.cycleTxnLimitAvailable) {
          shouldClose = true;
        }
        break;
    }

    if (shouldClose) {
      return await Service.updateCardStatus(ctx, { card, newStatus: CardStatus.Closed });
    }
    return card;
  }

  static async persistCardAmounts(
    ctx: IContext,
    {
      balance,
      cardLimits,
      cardReferenceID,
      limit,
      isPendingClose,
    }: {
      balance: number;
      cardLimits: TCardLimits;
      cardReferenceID: string;
      isPendingClose: boolean;
      limit: number;
    },
  ): Promise<void> {
    try {
      const card = await Service.getCardByReferenceID(ctx, cardReferenceID);

      await getDBClient(ctx).write({
        tableName: CARDS_TABLE_NAME,
        itemToPut: {
          ...card,
          limit,
          balance,
          balanceLastSyncedAt: Time.now(),
          cardLimits,
          isPendingClose,
        },
      });
    } catch (err) {
      ctx.logger.error("Failed to update card amounts", { error: err });

      throw err;
    }
  }

  static async persistCardLimits(
    ctx: IContext,
    {
      cardReferenceID,
      limit,
      balance,
      profileLimits,
    }: {
      balance: number;
      cardReferenceID: string;
      limit: number;
      profileLimits: IProfileLimits;
    },
  ): Promise<void> {
    try {
      const card = await Service.getCardByReferenceID(ctx, cardReferenceID);

      await getDBClient(ctx).write({
        tableName: "Cards",
        itemToPut: {
          ...card,
          limit,
          profileLimits,
          balance,
          balanceLastSyncedAt: Time.now(),
        },
      });
    } catch (err) {
      ctx.logger.error("Failed to update card limits", {
        error: CIDError.exposeErrorProperties(err),
      });

      throw err;
    }
  }

  static async getCardsInOrg(ctx: IContext, orgID: string, filters: GetCardsFilters) {
    const org = await Organizations.getOrganizationPrivate(orgID, ctx);
    const allCardsInOrg: ICardEntry[] = [];
    for await (const cardProgram of org.cardPrograms) {
      try {
        if (filters?.idsFilter?.values) {
          filters.idsFilter.values = new Set(
            [...filters.idsFilter.values].filter((value) => value.trim() !== ""),
          );
        }
        const cards = await Service.getCardsByCardProgram(ctx, cardProgram.ID, filters);
        ctx.logger.verbose(`Got cards ${cards.length} for card program ID ${cardProgram.ID}`);
        allCardsInOrg.push(...cards);
      } catch (error) {
        ctx.logger.error(
          `Error during retrieval of cards in org ${orgID} for cardProgram ${cardProgram.ID}`,
          { error },
        );

        throw error;
      }
    }

    return allCardsInOrg;
  }

  /**
   * Return all cards for the matching CardTemplate ID. By default, only returns active/open cards.
   *
   * Because the index does not project all properties, only partial records are returned.
   */
  static async getPartialCardsByTemplateID(
    ctx: IContext,
    {
      templateID,
      statusCode = CardStatus.Open,
    }: {
      templateID: string;
      statusCode?: CardStatus;
    },
  ): Promise<TPartialCardByTemplateID[]> {
    try {
      const data = await getDBClient(ctx).read<ICardEntry>(CARDS_TABLE_NAME, {
        indexName: "templateID-statusCode-index",
        key: {
          templateID,
          statusCode,
        },
      });

      return data.map((e) => {
        return {
          ID: e.ID,
          cardReferenceID: e.cardReferenceID,
          orgID: e.orgID,
          statusCode: e.statusCode,
          templateID: e.templateID,
        };
      });
    } catch (error) {
      ctx.logger.error(`Error during retrieval of cards for templateID ${templateID}`, { error });
      throw error;
    }
  }

  /** given cardReferenceID - get card */
  static async getCardByReferenceID(
    ctx: IContext,
    cardReferenceID: string,
  ): Promise<ICardEntry | undefined> {
    try {
      const cards = await getDBClient(ctx).read<ICardEntry>(CARDS_TABLE_NAME, {
        key: {
          cardReferenceID,
        },
      });

      if (cards.length == 0 || !cards[0]) {
        return undefined; // not truly an error
      }

      return Service.setCardEntryDefaults(cards[0]);
    } catch (err) {
      ctx.logger.error(`getCardByReferenceID: Failed to retrieve card for ${cardReferenceID}`, {
        error: err,
      });
      throw err;
    }
  }

  // sometimes we need to get "raw" card profile from comdata to see data like misc fields or employeeNumber
  static async getCardRaw(
    ctx: IContext,
    id: string,
  ): Promise<ApiResponse<{ comdata: ComdataSOAP.IInquireCardV02Output; dynamo: ICardEntry }>> {
    // get card data from our db first, as we need comdataID (cardprogram) to get profile from comdata
    const card = await Service.getCardByReferenceID(ctx, id);

    if (!card) {
      ctx.logger.warn(`Could not find card with referenceID ${id}`);
      return Promise.reject(ApiResponse.notFound());
    }

    const comdata = await Service.getRawCardProfileByCard(ctx, card);

    // return card info from both sources to see mismatches
    return ApiResponse.ok({ comdata, dynamo: card });
  }

  static async getRawCardProfileByCard(
    ctx: IContext,
    card: ICardEntry,
  ): Promise<ComdataSOAP.IInquireCardV02Output> {
    const client = await Service.getProxyClient(ctx, card.comdataID);
    return await client.getRawProfileWithID(ctx, card.cardReferenceID, "T");
  }

  static async getCardSecurityInfo(ctx: IContext, cardID: string): Promise<SecurityInfo> {
    const shouldShowVC = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: ctx.user.orgID },
        user: { key: ctx.user.ID, email: ctx.user.emailAddress },
      },
      "release-virtual-cards",
    );

    const internalCard = await Service.getCardByID(ctx, cardID);
    if (internalCard?.cardholderID !== ctx.user.ID) {
      throw ApiResponse.forbidden("You're not the Card owner!");
    }

    const comdataCard = await Service.getRawCardProfileByCard(ctx, internalCard!);
    const client = await Service.getProxyClient(ctx, internalCard!.comdataID);
    const data = await client.getCardSecurityCode(
      ctx,
      comdataCard.cardDetails.employeeNumber,
      comdataCard.cardDetails.cardExpiration,
    );

    // If this is a virtual card, now that we retrieved the CVV with the current expiration date,
    // let's make sure the card's expiration date is up to date in our db. To do the date comparison
    // we need to convert comdataCard.expirationDate from YYYY-MM-DD to YYMM format.
    if (internalCard.cardFormat === CardFormat.virtual) {
      const [year, month] = comdataCard.cardDetails.cardExpiration.split("-");
      if (year && month) {
        const expirationYYMM = `${year.slice(-2)}${month}`;
        if (internalCard.expirationYYMM !== expirationYYMM) {
          await Service.updateCardExpiration(ctx, internalCard.cardReferenceID, expirationYYMM);
        }
      }
    }

    return {
      unmaskedCardNumber: shouldShowVC ? data.cardNumber : "00000000000000000",
      securityCode: data.cardSecurityCode,
    };
  }

  static async getCardByID(ctx: IContext, cardID: string): Promise<ICardEntry> {
    try {
      const cards = await getDBClient(ctx).read<ICardEntry>(
        CARDS_TABLE_NAME,
        {
          indexName: "ID-index",
          key: {
            ID: cardID,
          },
        },
        true,
      );

      if (cards.length == 0 || !cards[0]) {
        throw ApiResponse.notFound();
      }
      if (cards.length > 1) {
        ctx.logger.error(`Multiple Cards records found with ID ${cardID}`, { cards });
        throw ApiResponse.serverError();
      }

      const [card] = cards;
      const callerHasAccess =
        card.cardholderID === ctx.user.ID ||
        Service.isOpPermittedByConstraints(ctx, "read", { card });

      if (!callerHasAccess) {
        throw ApiResponse.notFound();
      }

      return Service.setCardEntryDefaults(card);
    } catch (err) {
      if (ApiResponse.isApiResponse(err)) {
        throw err;
      }
      ctx.logger.error(`getCardByID: Failed to retrieve card for ${cardID}`, { error: err });
      throw ApiResponse.serverError();
    }
  }

  static async getLatestCard(
    ctx: IContext,
    userId: string,
    initialCardId: string,
  ): Promise<ICardEntry | undefined> {
    // 1. Retrieve all cards for the user
    const allCards = await Service.getAllCardsForUser(userId, ctx);

    // 2. Find the starting card in the array
    let currentCard = allCards.find((card) => card.ID === initialCardId);

    if (!currentCard) {
      throw new Error(`Card with ID ${initialCardId} not found for user ${userId}`);
    }

    // 3. Follow the `replacedBy` chain until reaching a card with no further replacement
    while (currentCard.replacedBy) {
      const nextCard = allCards.find((card) => card.ID === currentCard?.replacedBy);

      if (!nextCard) {
        // If `replacedBy` references a non-existent card, stop here
        break;
      }

      currentCard = nextCard;
    }

    return currentCard;
  }

  static async getAllCardsForUser(cardholderID: string, ctx: IContext): Promise<ICardEntry[]> {
    try {
      const cards = await getDBClient(ctx).read<ICardEntry>(CARDS_TABLE_NAME, {
        indexName: "cardholderID-index",
        key: {
          cardholderID,
        },
      });
      return cards.map((e) => Service.setCardEntryDefaults(e));
    } catch (err) {
      ctx.logger.error(`Failed to retrieve all cards for ${cardholderID}`, { error: err });
      throw ApiResponse.serverError();
    }
  }

  static async getProvisioningCards(
    ctx: IContext,
    timeStamp?: string,
  ): Promise<IProvisioningCard[]> {
    let timeStampToUse: string;
    try {
      timeStampToUse = timeStamp ? new Date(timeStamp).toISOString() : new Date().toISOString();
    } catch {
      throw ApiResponse.invalidParameter("timestamp");
    }

    try {
      return await getDBClient(ctx).read<IProvisioningCard>(CARDS_TABLE_NAME, {
        filter: {
          timeStamp: { "<": timeStampToUse },
          isProvisioning: "Y",
        },
      });
    } catch (err) {
      ctx.logger.error(
        // @ts-expect-error TS18046
        `Failed to retrieve all inProvision cards, created before ${timeStampToUse}, error ${err.name}, ${err.code}, ${err.message}`,
        // @ts-expect-error TS18046
        { error: err, stack: err.stack },
      );
      throw ApiResponse.serverError();
    }
  }

  static setCardEntryDefaults(entry: ICardEntry): ICardEntry {
    if (!entry) {
      return entry;
    }
    if (!entry.cardBehavior) {
      entry.cardBehavior = CardBehavior.standard;
    }
    if (!entry.scheduledEvents) {
      entry.scheduledEvents = [];
    }
    return entry;
  }

  static formatCardEntryForReturn(
    entry: ICardEntry & { template?: CardTemplate },
    { includeProfileLimits = false }: { includeProfileLimits?: boolean } = {},
  ): ICard {
    // convert our internal DB format to external format
    const cardBehavior = entry.cardBehavior || CardBehavior.standard;
    const isActive = "isActive" in entry ? entry.isActive : entry.statusCode === CardStatus.Open;

    const scheduledEvents = (entry.scheduledEvents ?? []).filter(
      (schedule) =>
        schedule.status === ScheduledEventStatus.Active ||
        schedule.status === ScheduledEventStatus.Pending,
    );

    const formattedEntry: ICard & { billingCycle?: TCadenceFrequency; template?: CardTemplate } = {
      balance: entry.balance ?? 0,
      billingCycle: getCadenceFrequency(entry.cadence),
      cadence: entry.cadence,
      cardReferenceID: entry.cardReferenceID,
      cardBehavior,
      cardControls: entry.cardControls,
      cardFormat: entry.cardFormat,
      cardholder: entry.cardholder,
      cardholderID: entry.cardholderID, // userID
      cardLimits: entry.cardLimits,
      cardProgramInstanceID: entry.cardProgramInstanceID,
      expirationYYMM: entry.expirationYYMM,
      firstName: entry.firstName,
      ID: entry.ID, // our internal ID
      isActive,
      isAdminLocked: entry.lockInfo?.isAdminLocked || false,
      isLimitProfileLocked: entry.isLimitProfileLocked || false,
      isPendingClose: Boolean(entry.isPendingClose),
      isProvisioning: entry.isProvisioning === "Y",
      last4: entry.last4,
      lastName: entry.lastName,
      limit: entry.limit,
      limitProfile: entry.limitProfile ?? "000",
      mccControls: entry.mccControls,
      mccGroupControls: entry.mccGroupControls,
      orgID: entry.orgID,
      previousExpirationYYMM: entry.previousExpirationYYMM,
      reissued: entry.reissued,
      replacedBy: entry.replacedBy,
      replacementFor: entry.replacementFor,
      scheduledEvents,
      statusCode: entry.statusCode,
      template: entry.template,
      templateID: entry.templateID || null,
      templateName: entry.templateName || NO_TEMPLATE,
      timeStamp: entry.timeStamp,
      type: entry.type, // debit/credit/mfa
      defaultCostCenterID: entry.defaultCostCenterID,
    };

    if (includeProfileLimits) {
      formattedEntry.profileLimits = entry.profileLimits;
    }

    return formattedEntry;
  }

  static applyCardResponseSearch(cards: ICard[], search?: string): ICard[] {
    const normalizedSearch = search?.toLowerCase().trim();
    if (!normalizedSearch) {
      return cards;
    }

    const searchableFieldCombinations = [
      ["firstName", "lastName"],
      ["cardholder.firstName", "cardholder.lastName"],
      ["last4"],
      ["templateName"],
    ];

    return cards.filter((card) =>
      searchableFieldCombinations.some((fieldCombination) =>
        fieldCombination
          .map((field) => _.get(card, field))
          .filter((value) => !!value)
          .join(" ")
          .toLowerCase()
          .includes(normalizedSearch),
      ),
    );
  }

  static applyCardResponseSorting(cards: ICard[], sort?: string): ICard[] {
    const [field, direction = "asc"] = (sort?.split("|").filter((s) => !!s) ?? []) as [
      string | undefined,
      "asc" | "desc" | undefined,
    ];

    const cardHasCustomFirstName = (card: ICard) =>
      card.firstName && card.firstName.toLowerCase() !== card.cardholder?.firstName?.toLowerCase();

    const cardHasCustomLastName = (card: ICard) =>
      card.lastName && card.lastName.toLowerCase() !== card.cardholder?.lastName?.toLowerCase();

    switch (field || CUSTOM_CARD_RESPONSE_SORTING_FIELD.cardholderName) {
      case CUSTOM_CARD_RESPONSE_SORTING_FIELD.cardholderName:
        return _.orderBy(
          cards,
          (card: ICard) => card.cardholder?.firstName?.toLowerCase() ?? "",
          direction,
        );
      case CUSTOM_CARD_RESPONSE_SORTING_FIELD.cardName:
        return _.orderBy(
          cards,
          [
            (card: ICard) => {
              if (cardHasCustomFirstName(card) || cardHasCustomLastName(card)) {
                return direction === "asc" ? -1 : 1;
              }

              return direction === "asc" ? 1 : -1;
            },
            (card: ICard) =>
              cardHasCustomFirstName(card)
                ? card.firstName?.toLowerCase()
                : (card.cardholder?.firstName?.toLowerCase() ?? ""),
            (card: ICard) =>
              cardHasCustomLastName(card)
                ? card.lastName?.toLowerCase()
                : (card.cardholder?.lastName?.toLowerCase() ?? ""),
          ],
          [direction, direction, direction],
        );
      case CUSTOM_CARD_RESPONSE_SORTING_FIELD.date:
        return _.orderBy(cards, (card: ICard) => new Date(card.timeStamp), direction);

      default:
        return _.orderBy(cards, field, direction);
    }
  }

  static async getCardProgram(programID: string | undefined, ctx: IContext) {
    if (!programID) {
      throw new Error("Program ID is required");
    }

    const cardPrograms = await Service.getCardPrograms(ctx);

    ctx.logger.verbose(`Looking for program ${programID}...`);

    return cardPrograms?.find((cardProgram) => cardProgram.ID === programID);
  }

  static getCardProgramInstance(orgInfo: IOrganization, instanceID: string, ctx: IContext) {
    const cardPrograms = orgInfo?.cardPrograms ?? [];

    ctx.logger.verbose(`Looking for card program instance with ID ${instanceID}...`);

    return cardPrograms?.find((cardProgramInstance) => cardProgramInstance.ID === instanceID);
  }

  static async getCardPrograms(ctx: IContext): Promise<ICardProgram[]> {
    ctx.logger.verbose("Getting card programs...");
    const request = Utils.getLambdaServiceRequest("cardprograms", 3, 0, "GET", "/v3.0", ctx);

    return await request.send();
  }

  static async getCardsByCardProgram(
    ctx: IContext,
    instanceID: string,
    {
      behaviors,
      excludeMFA,
      formats,
      isPendingClose,
      statuses,
      idsFilter,
      closedAt,
    }: GetCardsFilters,
  ): Promise<ICardEntry[]> {
    ctx.logger.verbose(`Getting cards for card program instance ${instanceID}`);

    const filter: IAttributeMap = {};
    const filterConditionOR: Record<string, any>[] = [];
    const filterConditionAND: Record<string, any>[] = [];

    // We can query more efficiently by id if we use the appropriate ID index
    // Unfortunately, we can only do this for a single value (can't use IN for keys)
    let indexName: string | undefined = undefined;
    let key: IAttributeMap;
    if (idsFilter?.values?.size === 1) {
      key = { [idsFilter.key]: [...idsFilter.values][0]! };

      if (idsFilter.key != "cardReferenceID") {
        indexName = idsFilter.key == "ID" ? "ID-index" : "cardholderID-index";
      }
      if (instanceID) {
        filter.cardProgramInstanceID = instanceID;
      }
    } else {
      indexName = "cardProgramInstanceID-index";
      key = { cardProgramInstanceID: instanceID };

      if (idsFilter?.values?.size) {
        filter[idsFilter.key] = { IN: [...idsFilter.values] };
      }
    }

    if (excludeMFA) {
      filter.type = { "<>": String(CardProgramType.mfa) };
    }

    if (behaviors?.length && !formats?.length) {
      filter.cardBehavior = behaviors.length === 1 ? behaviors[0] : { IN: behaviors };
    }

    if (formats?.length && !behaviors?.length) {
      filter.cardBehavior = { IN: [CardBehavior.standard, CardBehavior.neverReset] }; // Exclude One-Time cards
      filter.cardFormat = formats.length === 1 ? formats[0] : { IN: formats };
    }

    if (formats?.length && behaviors?.length) {
      const hasOneTimeCardsFilter = Boolean(behaviors.includes(CardBehavior.singleTransaction));
      const hasVirtualCardsFilter = Boolean(formats.includes(CardFormat.virtual));
      const hasPhysicalCardsFilter = Boolean(formats.includes(CardFormat.physical));

      switch (true) {
        // One-Time + Virtual
        case hasOneTimeCardsFilter && hasVirtualCardsFilter && !hasPhysicalCardsFilter: {
          filter.cardFormat = CardFormat.virtual;
          filter.cardBehavior = {
            IN: [CardBehavior.singleTransaction, CardBehavior.standard, CardBehavior.neverReset],
          };
          break;
        }
        // One-Time + Physical
        case hasOneTimeCardsFilter && !hasVirtualCardsFilter && hasPhysicalCardsFilter: {
          const physicalFilter = {
            $and: [
              { cardFormat: CardFormat.physical },
              { cardBehavior: { IN: [CardBehavior.standard, CardBehavior.neverReset] } },
            ],
          };
          const oneTimeFilter = {
            $and: [
              { cardBehavior: CardBehavior.singleTransaction },
              { cardFormat: CardFormat.virtual },
            ],
          };
          filterConditionAND.push({ $or: [physicalFilter, oneTimeFilter] });
          break;
        }
        // Virtual + Physical
        case !hasOneTimeCardsFilter && hasVirtualCardsFilter && hasPhysicalCardsFilter: {
          filter.cardBehavior = { IN: [CardBehavior.standard, CardBehavior.neverReset] };
          filter.cardFormat = { IN: [CardFormat.physical, CardFormat.virtual] };
          break;
        }
        // All types of cards
        default: {
          filter.cardBehavior = behaviors.length === 1 ? behaviors[0] : { IN: behaviors };
          filter.cardFormat = formats.length === 1 ? formats[0] : { IN: formats };
        }
      }
    }

    if (isPendingClose) {
      filter.isPendingClose = true;
    }

    if (statuses?.length) {
      const statusCodeFilter = statuses.length == 1 ? statuses[0]! : { IN: statuses };

      const conditionInactiveAndLocked = {
        $and: [{ statusCode: CardStatus.Inactive }, { isActive: false }],
      };
      if (statuses.includes(CardStatus.IssuedInactive)) {
        filterConditionAND.push({
          $or: [
            {
              statusCode: statusCodeFilter,
            },
            conditionInactiveAndLocked,
          ],
        });
      } else {
        filter.statusCode = statusCodeFilter;
      }
    }

    if (
      (closedAt?.after || closedAt?.before) &&
      (!statuses?.length || statuses.includes(CardStatus.Closed))
    ) {
      const closedFilter: IAttributeMap[] = [];
      if (closedAt.after) {
        closedFilter.push({ closedAt: { ">": closedAt.after } });
      }
      if (closedAt.before) {
        closedFilter.push({ closedAt: { "<": closedAt.before } });
      }
      filterConditionOR.push({ statusCode: { "<>": CardStatus.Closed } }, { $and: closedFilter });
    }

    if (filterConditionAND.length) {
      filter["$and"] = filterConditionAND;
    }

    if (filterConditionOR.length) {
      filter["$or"] = filterConditionOR;
    }

    const data = await getDBClient(ctx).read<ICardEntry>(CARDS_TABLE_NAME, {
      indexName,
      key,
      filter,
    });
    return data.map((e) => Service.setCardEntryDefaults(e));
  }

  static async getCardListing(
    ctx: IContext,
    { accountCode, customerID, maskCardFlag = "Y" }: GetCardListingInput,
  ): Promise<ComdataSOAP.ICardListingV02OutputCard[]> {
    try {
      const client = await Service.getProxyClient(ctx, { accountCode, customerID });

      let currentPage = 1;
      let totalPages = 1;

      let result: ComdataSOAP.ICardListingV02OutputCard[] = [];
      do {
        const output = await client.getCardListing(ctx, {
          accountCode,
          customerId: customerID,
          pageNumber: currentPage,
          maskCardFlag,
          maxRows: 100,
        });
        ctx.logger.verbose("Response getCardListing output:", { output });

        if (!output || output.pageCount === 0) {
          return result;
        }

        result = [...result, ...output.records.card];

        totalPages = output.pageCount;
        currentPage++;
      } while (currentPage <= totalPages);

      ctx.logger.verbose("Response getCardListing result:", { result });
      return result;
    } catch (err) {
      ctx.logger.error("Error get card listing: ", { error: err });
      throw err;
    }
  }

  static async getAccountInfo(ctx: IContext, customerID: IComdataCustomerID) {
    try {
      const client = await Service.getProxyClient(ctx, customerID);
      return await client.getCardProgramBalance(ctx);
    } catch (err) {
      ctx.logger.error("Error get card listing: ", { error: err });
      throw err;
    }
  }

  static async getCustomerExpiration(ctx: IContext, comdataID: IComdataCardID) {
    try {
      const client = await Service.getProxyClient(ctx, comdataID);

      const response = await client.getCustomerIdListing(ctx, [], [comdataID.customerID]);
      if (
        !response?.records?.CustIdListingRecords ||
        response.records.CustIdListingRecords?.length === 0
      ) {
        ctx.logger.verbose("no corpay records found for customer", {
          accountCode: comdataID.accountCode,
          customerID: comdataID.customerID,
        });
        throw ApiResponse.notFound("no corpay records found for customer");
      }
      const [customerRecord] = response.records.CustIdListingRecords;
      if (!customerRecord?.customerIdCardExpirationDate) {
        ctx.logger.verbose("no corpay expiration date found for customer", {
          accountCode: comdataID.accountCode,
          customerID: comdataID.customerID,
        });
        return null;
      }
      return customerRecord.customerIdCardExpirationDate as string;
    } catch (err) {
      ctx.logger.error("Failed to get expiration date from Comdata", { error: err });
    }
    return null;
  }

  static async decorateResponseWithAdvancedCardControls({
    ctx,
    card,
  }: {
    card: ICardEntry | ICard;
    ctx: IContext;
  }) {
    ctx.logger.verbose(
      `Retrieving card details from Corpay via REST API for card ${card.cardReferenceID} in program ${card.cardProgramInstanceID}`,
    );
    const client = Service.getRESTClient(ctx, card.comdataID!);
    const cardDetails = await client.getCardDetails(card.cardReferenceID);

    if (cardDetails) {
      const cardControls = cardDetails.individualControls;
      card.cadence =
        CadenceFrequency.monthly === cardControls.billingCycle ||
        CadenceFrequency.weekly === cardControls.billingCycle
          ? cardControls.billingCycleDay
          : cardControls.billingCycle;
      card.cardControls = pickCardControls({
        ...cardControls,
        amount: cardDetails.amount,
      });

      card.mccControls = cardDetails.individualMccControls
        .filter(({ open }) => open)
        .map((controls) => pickCardControls(controls, controls.mcc));
      card.mccGroupControls = cardDetails.mccGroupControls
        .filter(({ open }) => open)
        .map((controls) => pickCardControls(controls, controls.groupName));
    }
  }

  static async injectTemplates(
    ctx: IContext,
    items: ICardEntry & { templateID: string; template?: CardTemplate }[],
    orgID: string,
  ) {
    const uniqueTemplateIds = [...new Set(items?.map((item) => item.templateID).filter(Boolean))];

    if (uniqueTemplateIds.length > 0) {
      const templates = await getCardTemplatesByIds(ctx, orgID, uniqueTemplateIds as string[]);

      if (templates?.length) {
        const templateMap = Object.fromEntries(
          templates.map((template) => [template.ID, template]),
        );

        items?.forEach((item) => {
          if (item.templateID && templateMap[item.templateID]) {
            item.template = templateMap[item.templateID];
          }
        });
      }
    }
  }

  static async getCardSpent(orgID: string, card: ICardEntry | ICard, ctx: IContext) {
    ctx.logger.verbose(
      `Retrieving card spent for ${card.cardReferenceID} in program ${card.cardProgramInstanceID}`,
    );

    //checking for temp employeeID when cardToken not present
    if (card.cardReferenceID.length > 10) {
      ctx.logger.verbose(
        `getCardSpent filtered as not provisioning but has ${card.cardReferenceID} instead of cardToken for ${card.ID}`,
      );
    }

    const organization = await Organizations.getOrganizationPrivate(orgID, ctx);

    const instance = Service.getCardProgramInstance(organization, card.cardProgramInstanceID, ctx);
    if (!instance) {
      throw ApiResponse.invalidRequest("Card program does not exist.");
    }

    const client = await Service.getProxyClient(ctx, card.comdataID);
    const cardSpent = await client.getCardSpent(ctx, card.cardReferenceID, instance.programID);

    // Balance from the processor may be more up to date than the one in our DB
    await getDBClient(ctx).write({
      tableName: CARDS_TABLE_NAME,
      itemToPut: {
        ...card,
        balance: isSyntheticCard(card) ? card.limit : cardSpent.limit,
        balanceLastSyncedAt: Time.now(),
      },
    });

    ctx.logger.verbose(
      `returning card spent value ${cardSpent.spent} and limit ${cardSpent.limit}`,
    );

    return cardSpent;
  }

  static async i2cGetCardInfo(card: ICardEntry, ctx: IContext) {
    ctx.logger.verbose("Getting information about card from processor...");

    const client = await Service.getProxyClient(ctx, card.comdataID);

    return await client.getCardholderProfileWithReferenceID(ctx, card.cardReferenceID);
  }

  // update status in cards table and write eventStore event

  static async updateCardStatus<T extends ICard | ICardEntry>(
    ctx: IContext,
    {
      card,
      newStatus,
      previousIsAdminLocked = false,
      corpayStatus,
    }: {
      card: T;
      newStatus: CardStatus;
      corpayStatus?: string;
      previousIsAdminLocked?: boolean;
    },
  ): Promise<T> {
    const oldStatus = card.statusCode;

    ctx.logger.info(
      `Updating card ${card.cardReferenceID} status from ${oldStatus} to ${newStatus}`,
    );

    const isDeferredClose = newStatus === CardStatus.Closed;
    if (oldStatus === CardStatus.FraudBlocked && newStatus === CardStatus.Closed) {
      // Corpay does not allow to close a card that is fraud blocked, but our system does.
      // In this case, we'll mark the card as closed on our end, even if we can't notify CorPay.
    } else if (!isDeferredClose) {
      await Service.setCardStatus(card, newStatus, ctx);
    }

    const allowAdminLock = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: ctx.user.orgID },
        user: { key: ctx.user.ID, email: ctx.user.emailAddress },
      },
      "release-admin-lock",
    );

    if (_.isEmpty(oldStatus)) {
      // status never set
      ctx.logger.verbose("No previous status - assigning now");
    } else if (
      // It`s possible to have existing and new status as Inactive when we change admin lock value
      allowAdminLock &&
      oldStatus === CardStatus.Inactive &&
      newStatus === CardStatus.Inactive
    ) {
      ctx.logger.verbose("Setting admin lock for locked card");
    } else if (oldStatus === newStatus) {
      ctx.logger.verbose(
        `No change in card ${card.cardReferenceID} status: ${oldStatus} == ${newStatus}`,
      );
      return card;
    } else {
      ctx.logger.verbose(
        `card ${card.cardReferenceID} status changed from ${oldStatus} to ${newStatus}`,
      );
    }

    card.isActive =
      card.cardFormat === CardFormat.virtual ||
      card.cardBehavior === CardBehavior.singleTransaction ||
      newStatus === CardStatus.Open ||
      (newStatus === CardStatus.Inactive &&
        (card.statusCode === CardStatus.Open ||
          (card.statusCode === CardStatus.Inactive && card.isActive !== false)));

    card.statusCode = newStatus;

    // Ensure that isPendingClose is always false unless the card is open
    if (card.statusCode !== CardStatus.Open) {
      card.isPendingClose = false;
    }

    const allowNewLockingMechanism = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: ctx.user.orgID },
        user: { key: ctx.user.ID },
      },
      "release-new-locking-mechanism",
    );

    if (
      allowNewLockingMechanism &&
      card.comdataID &&
      (oldStatus === CardStatus.Inactive || oldStatus === CardStatus.Open)
    ) {
      const client = await Service.getProxyClient(ctx, card.comdataID);
      const { profileLimits } = await client.cardProfileLimitInquiry(ctx, card.cardReferenceID);
      card.profileLimits = profileLimits;
    }

    await Service.persistCardStatus(card, ctx);

    if (newStatus == CardStatus.Open && card.reissued) {
      await Service.removeReissueFlagFromCard(ctx, card);
    }

    try {
      await writeCardEvent(ctx, {
        eventType: "updateCardStatus",
        orgID: card.orgID,
        data: card,
      });
    } catch (err) {
      ctx.logger.error("updateCardStatus: Failed to update event store.", { error: err });
      throw err;
    }

    const user = await Users.getByID_private(card.cardholderID, ctx);

    ctx.params?.metricEvents?.cardStatusChanged(ctx.user.ID, {
      "card id": card.ID,
      "card format": determineCardFormat(card.cardFormat, card.cardBehavior),
      "card status action taken": determineCardStatusActionTaken({
        card,
        oldStatus,
        newStatus,
        previousIsAdminLocked,
        isAdminLocked: card.lockInfo?.isAdminLocked,
      }),
      "card status changed method": "manual",
      "cardholder type": determineCardHolderType(user),
      "card auto close date": "",
      "scheduled card lock or unlock duration": 0,
    });

    if (DisableForStatus.has(newStatus)) {
      const [deleteEvents, unenroll, corpayStatusResponse] = await Promise.allSettled([
        () => {
          if (!card.replacedBy) {
            return CardScheduler.queueDeleteAllEvents(ctx, card);
          }
        },
        CardsSQSClient.queueMessage(ctx, { card, eventType: CardProcessorEventTypes.unenroll }),
        (() => {
          if (
            isDeferredClose &&
            oldStatus !== CardStatus.FraudBlocked &&
            !(corpayStatus && ["X", "F", "S"].includes(corpayStatus))
          ) {
            return Service.setCardStatus(card, CardStatus.Closed, ctx);
          }
        })(),
      ]);

      if (deleteEvents.status === "rejected") {
        ctx.logger.error("Error: failed deleting scheduled events", {
          cardID: card.ID,
          error: deleteEvents.reason,
        });
      }
      if (unenroll.status === "rejected") {
        ctx.logger.error("Error: failed to unenroll from fraud alerts", {
          cardID: card.ID,
          error: unenroll.reason,
        });
      }
      if (corpayStatusResponse.status === "rejected") {
        ctx.logger.error("Error: Failed to set card status to 'Closed' [Corpay]", {
          cardID: card.ID,
          error: corpayStatusResponse.reason,
        });
        const updatedStatus = Service.updateLockInfo(card as ICardEntry, CardStatus.Inactive, true);
        card.statusCode = updatedStatus;

        await Service.persistCardStatus(card, ctx);
      }
    }

    if (!previousIsAdminLocked && card.lockInfo?.isAdminLocked) {
      const pendingAdminLockSchedule = card.scheduledEvents?.find(
        (event) => event.type === "admin-lock" && event.status === "pending",
      );

      if (pendingAdminLockSchedule) {
        try {
          await CardScheduler.deleteCardSchedule(ctx, {
            cardID: card.ID,
            eventID: pendingAdminLockSchedule.id,
          });
        } catch (error) {
          ctx.logger.error("Failed deleting pending admin lock schedule", {
            cardID: card.ID,
            error,
          });
        }
      }

      const activeAdminUnlockSchedule = card.scheduledEvents?.find(
        (event) => event.type === "admin-unlock" && event.status === "active",
      );

      if (activeAdminUnlockSchedule) {
        try {
          await CardScheduler.deleteCardSchedule(ctx, {
            cardID: card.ID,
            eventID: activeAdminUnlockSchedule.id,
          });
        } catch (error) {
          ctx.logger.error("Failed deleting active admin unlock schedule", {
            cardID: card.ID,
            error,
          });
        }
      }
    }

    if (previousIsAdminLocked && !card.lockInfo?.isAdminLocked) {
      const pendingAdminUnlockSchedule = card.scheduledEvents?.find(
        (event) => event.type === "admin-unlock" && event.status === "pending",
      );

      if (pendingAdminUnlockSchedule) {
        try {
          await CardScheduler.deleteCardSchedule(ctx, {
            cardID: card.ID,
            eventID: pendingAdminUnlockSchedule.id,
          });
        } catch (error) {
          ctx.logger.error("Failed deleting pending admin unlock schedule", {
            cardID: card.ID,
            error,
          });
        }
      }

      const activeAdminLockSchedule = card.scheduledEvents?.find(
        (event) => event.type === "admin-lock" && event.status === "active",
      );

      if (activeAdminLockSchedule) {
        try {
          await CardScheduler.deleteCardSchedule(ctx, {
            cardID: card.ID,
            eventID: activeAdminLockSchedule.id,
          });
        } catch (error) {
          ctx.logger.error("Failed deleting active admin lock schedule", {
            cardID: card.ID,
            error,
          });
        }
      }
    }

    return card;
  }

  static async setCardBehavior(card: ICardEntry, behavior: TCardBehavior, ctx: IContext) {
    if (card.templateID) {
      const errorMessage = "The behavior of this card is managed by a card template.";
      ctx.logger.error(errorMessage, {
        cardID: card.ID,
        fromBehavior: card.cardBehavior,
        toBehavior: behavior,
      });
      throw ApiResponse.invalidRequest(errorMessage);
    }

    if (behavior == CardBehavior.customCycle) {
      const errorMessage = `Card behavior ${behavior} is not supported at this time.`;
      ctx.logger.error(errorMessage, {
        cardID: card.ID,
        fromBehavior: card.cardBehavior,
        toBehavior: behavior,
      });
      throw ApiResponse.invalidRequest(errorMessage);
    }

    if (card.cardBehavior === behavior) {
      return;
    }

    if ([card.cardBehavior, behavior].includes(CardBehavior.singleTransaction)) {
      const errorMessage = `Transitioning from ${card.cardBehavior} to ${behavior} is not supported at this time.`;
      ctx.logger.error(errorMessage, {
        cardID: card.ID,
        fromBehavior: card.cardBehavior,
        toBehavior: behavior,
      });
      throw ApiResponse.invalidRequest(errorMessage);
    }

    const profileLimits = createProfileLimits({
      cardBehavior: behavior,
      cardLimit: card.limit,
      cadence: behavior == CardBehavior.neverReset ? CadenceFrequency.never : undefined,
    });
    await Service.setCardLimit(ctx, { card, profileLimits });

    card.cardBehavior = behavior;
    card.profileLimits = profileLimits;

    await Service.persistCardStatus(card, ctx);
  }

  static async setCardStatus(
    card: Pick<ICardEntry, "cardReferenceID" | "comdataID">,
    statusCode: CardStatus,
    ctx: IContext,
  ) {
    ctx.logger.verbose(`[Corpay] Setting card status to ${statusCode}`, {
      cardReferenceID: card.cardReferenceID,
    });

    const client = await Service.getProxyClient(ctx, card.comdataID);

    await client.setCardStatus(card.cardReferenceID, statusCode, ctx);
  }

  static async updateCardProfile(
    ctx: IContext,
    {
      card,
      stakeholderID = "",
      profile,
    }: {
      card: ICardEntry;
      profile: IUserBase;
      stakeholderID?: string;
    },
  ) {
    await Service.setCtxUser(ctx, { orgID: profile.orgID, userID: profile.ID, profile });
    const client = await Service.getProxyClient(ctx, card.comdataID);

    await client.updateCardProfile(ctx, {
      referenceID: card.cardReferenceID,
      stakeholderID,
      profile: profile as IUser,
      cardFormat: card.cardFormat,
    });
  }

  // this method is to explicitly set fields like misc or employeeNumber for card in comdata
  static async updateCard(ctx: IContext, cardReferenceID: string, input: any) {
    const card = await Service.getCardByReferenceID(ctx, cardReferenceID);

    if (!card) {
      return Promise.reject(ApiResponse.notFound());
    }

    const client = await Service.getProxyClient(ctx, card.comdataID);
    await client.updateCard(ctx, cardReferenceID, input);

    return ApiResponse.noContent();
  }

  static async updateCardExpiration(
    ctx: IContext,
    cardReferenceID: string,
    expirationYYMM: string,
  ) {
    const card = await Service.getCardByReferenceID(ctx, cardReferenceID);
    await getDBClient(ctx).write({
      tableName: "Cards",
      itemToPut: {
        ...card,
        expirationYYMM,
      },
    });
  }

  static async repairCard(ctx: IContext, cardReferenceID: string) {
    const card = await Service.getCardRaw(ctx, cardReferenceID);

    ctx.logger.verbose("Got card for repair", { card: card.body });
    if (!card.body) {
      throw new Error(`Card not found for ${cardReferenceID}`);
    }

    const {
      comdata,
      dynamo,
      dynamo: { cardBehavior },
    } = card.body;
    const misc = `${ctx.env}:${dynamo.cardholderID}`;
    const expected = {
      employeeNumber: cardReferenceID,
      miscellaneous1: misc.slice(0, 15).toUpperCase(),
      miscellaneous2: misc.slice(15).toUpperCase(),
    };

    const expectedCycleAmountLimit = (dynamo.limit / 100).toString();

    const diffs: Record<string, unknown> = {
      details: null,
      limit: null,
    };

    if (expectedCycleAmountLimit !== comdata.amountLimits.cycleAmountLimit) {
      diffs.limit = expectedCycleAmountLimit;
    }

    _.each(expected, (value, key) => {
      ctx.logger.verbose("Comparing Corpay & DynamoDB data", {
        key,
        expectedValue: value,
        corPayData: comdata.cardDetails[key],
      });
      if (comdata.cardDetails[key] !== value) {
        const details = diffs.details || {};

        details[key] = value;

        diffs.details = details;
      }
    });

    ctx.logger.verbose("Repair card diffs", { diffs });

    if (diffs.details) {
      await Service.updateCard(ctx, cardReferenceID, { cardDetails: diffs.details });
    }

    if (diffs.limit) {
      const { limit } = dynamo;

      // TODO COR-3561 Does this need to be aware of card templates?
      const profileLimits = createProfileLimits({
        cardLimit: limit,
        cardBehavior: cardBehavior ?? CardBehavior.standard,
      });
      await Service.setCardLimit(ctx, {
        card: dynamo,
        profileLimits,
      });
    }

    const shouldUpdateCardExpiration = Card.shouldUpdateCardExpiration(
      Number(dynamo?.expirationYYMM),
      Number(comdata.cardDetails.cardExpiration),
      dynamo.cardFormat,
    );

    if (shouldUpdateCardExpiration) {
      ctx.logger.verbose("Updating card expiration date");
      await Service.updateCardExpiration(
        ctx,
        cardReferenceID,
        moment(comdata.cardDetails.cardExpiration).format("YYMM"),
      );
    }

    if (dynamo.isProvisioning === "Y") {
      // Check comdata status change
      const { cardStatus, cardBlockReasonCode, cardToken, cardExpiration, employeeNumber } =
        comdata.cardDetails;

      let productAvailableFlag: string | undefined = undefined;
      const allowNewLockingMechanism = await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: ctx.user.orgID },
          user: { key: ctx.user.ID },
        },
        "release-new-locking-mechanism",
      );
      if (allowNewLockingMechanism) {
        const client = await Service.getProxyClient(ctx, dynamo.comdataID);
        productAvailableFlag = await client.getProductAvailableFlag(ctx, employeeNumber);
      }

      const rawBalance = comdata.amountLimits?.cycleAmountLimitAvailable;
      const balance = rawBalance ? i2cMsg.i2cAmountToPennies(rawBalance) : undefined;

      const comdataCardStatus = getCardStatus(cardStatus, {
        cardBlockReasonCode,
        productAvailableFlag,
      });

      const lastFour = comdata.cardNumber.slice(-4);
      const expirationYYMM = moment(new Date(cardExpiration), "YYYY-MM-DD").format("YYMM");

      await Service.completeProvision(ctx, {
        cardReferenceID: cardToken,
        cardStatus: comdataCardStatus,
        lastFour,
        expirationYYMM,
        balance,
      });
    }

    return diffs;
  }

  static async unenrollCard(
    ctx: IContext,
    card: Pick<ICardEntry, "cardReferenceID" | "comdataID">,
  ) {
    if (isSyntheticCard(card)) {
      ctx.logger.info(`Skipping unenroll for synthetic card ${card.cardReferenceID}`);
    } else {
      const client = await Service.getProxyClient(ctx, card.comdataID);

      try {
        await client.unenrollCard(ctx, card.cardReferenceID);
      } catch (error) {
        ctx.logger.error("error from i2c for unenroll card", { error });
        throw error;
      }
    }
  }

  static async updateCardProfileShippingAddress(
    ctx: IContext,
    {
      card,
      stakeholderID,
      shippingAddress,
    }: {
      card: ICardEntry;
      shippingAddress: IAddress;
      stakeholderID: string;
    },
  ) {
    const client = await Service.getProxyClient(ctx, card.comdataID);
    try {
      await client.updateCardProfileShippingAddress(ctx, {
        referenceID: card.cardReferenceID,
        stakeholderID,
        shippingAddress,
      });
    } catch (err) {
      ctx.logger.error("error from i2c for update card profile", { error: err });
      throw err;
    }
  }

  static async getCardStatus(ctx: IContext, card: ICardEntry): Promise<CardStatus> {
    const client = await Service.getProxyClient(ctx, card.comdataID);
    try {
      // return await promisify(client.getCardStatus.bind(client))(card.cardReferenceID, ctx);
      return await client.getCardStatus(card.cardReferenceID, ctx);
    } catch (err) {
      ctx.logger.error("error from provider for get card status", { error: err });
      throw err;
    }
  }

  static async activateCard(ctx: IContext, card: ICardEntry) {
    const client = await Service.getProxyClient(ctx, card.comdataID);

    try {
      const body = await client.activate(card.cardReferenceID, ctx);
      const responseCode = body.ResponseCode;
      ctx.logger.verbose("response code from I2C activate card", { responseCode });
      if (responseCode === "00") {
        ctx.logger.verbose(`successfully activated card ${card.cardReferenceID}`);

        return body;
      } else {
        ctx.logger.verbose(`activate card for card ${card.cardReferenceID} resulted in error.`, {
          body,
        });

        return body;
      }
    } catch (error) {
      ctx.logger.error("error from i2c for activate card", { error });

      throw error;
    }
  }

  static async orderReplacementCard(
    ctx: IContext,
    {
      card,
      reissueType,
      user,
      organization,
    }: {
      card: ICardEntry;
      organization: IOrganization;
      reissueType: number;
      user: IUserBase;
    },
  ): Promise<ComdataSOAP.IAddCardV02Output> {
    await Service.validateSanctionsForCardOperation(ctx, user.ID, "replace");

    await Service.setCtxUser(ctx, { orgID: organization.ID, userID: user.ID, profile: user });
    const client = await Service.getProxyClient(ctx, card.comdataID);

    try {
      const body = await client.orderReplacementCard(ctx, {
        userID: card.cardholderID,
        existingCardReferenceID: card.cardReferenceID,
        reissueType,
        // @ts-expect-error TS2345
        cardRequest: Service.getCreditCardRequestObject(ctx, {
          card,
          user,
          organization,
        }),
      });

      ctx.logger.verbose(`successfully reissued card for card ${card.cardReferenceID}`, { body });
      let cardResponse = {};
      cardResponse = _.isEqual(card.type, "credit")
        ? body
        : {
            // @ts-expect-error TS2339
            NewCardReferenceID: body.NewCardReferenceID,
          };

      return cardResponse as unknown as ComdataSOAP.IAddCardV02Output;
    } catch (err) {
      ctx.logger.error("error for reissue card", { error: err });
      throw err;
    }
  }

  static async orderNewSupplementaryCard(
    ctx: IContext,
    {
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
    }: OrderNewSupplementaryCardInput,
  ): Promise<{ cardReferenceID: string; last4: string }> {
    await Service.validateSanctionsForCardOperation(ctx, user.ID, "issue");

    const card: ICardRequest = {
      // card
      startingNumbers: program.startingNumbers,
      cardProgramID: programInstance.programID,
      stakeholderID: organization.stakeholderID,
      primaryCardReferenceID: programInstance.masterFundingAccountReferenceID,
      memberNumber: user.ID,
      cardStatus: "B", // A = active; B = blocked; C = clear; F = fraud; L = lost; S = stolen
      comdataID: programInstance.comdataID,
      limit,

      // Just use the last 16 characters of the user ID to fit the length constraint and it should be unique enough
      //   Note: Comdata limits this field to 16 alpha-numeric characters and does not preserve case.
      //         The last 16 characters of the user ID are the most random so we'll use them until we change
      //         the employeeNumber to be the cardToken
      employeeNumber: user.ID,

      // profile
      email: user.emailAddress,
      firstName,
      lastName,
    };

    if (cardFormat !== CardFormat.virtual) {
      // if user has billing address use that, or fall back to use org's shipping address
      const orgAddress: IAddress = Service.getCanonicalAddress(
        organization,
        organization?.shippingAddress,
      );
      const userAddress: IAddress = Service.getCanonicalAddress(
        organization,
        user?.billingAddress || orgAddress,
      );

      ctx.logger.verbose("user billing address", { userAddress });
      ctx.logger.verbose("org shipping address", { orgAddress });

      const billingAddress: IAddress = {
        address1: userAddress?.address1,
        address2: userAddress?.address2,
        address3: userAddress?.address3,
        city: userAddress?.city,
        state: userAddress?.state,
        postalCode: userAddress?.postalCode,
        country: userAddress?.country,
      };

      const shippingAddress: IAddress = {
        address1: orgAddress?.address1,
        address2: orgAddress?.address2,
        address3: orgAddress?.address3,
        city: orgAddress?.city,
        state: orgAddress?.state,
        country: orgAddress?.country,
        postalCode: orgAddress?.postalCode,
      };

      card.shipToFirstName = user.firstName;
      card.shipTolastName = user.lastName;
      card.billingAddress = billingAddress;
      card.shippingAddress = shippingAddress;
      card.shippingMethod = shippingMethod;
    }

    if (programInstance.defaultLimitProfile && programInstance.defaultLimitProfile !== "000") {
      card.profileFlag = "Y";
      card.profileValue = programInstance.defaultLimitProfile;
    } else {
      card.profileFlag = "N";
    }

    if (!_.isNil(user.phone)) {
      card.phone = user.phone;

      if (!_.isNil(user.fraudEnrolled)) {
        card.fraudEnrolled = user.fraudEnrolled;
      }
    }

    if (user.DOB) {
      card.DOB = moment(user.DOB).utc().format("MM/DD/YYYY");
    }

    if (user.phone) {
      card.cellNumber = user.phone.replace(/[^0-9]/g, "");
    }

    if (cardBehavior == CardBehavior.customCycle) {
      const client = Service.getRESTClient(ctx, card.comdataID!);
      try {
        const misc = `${ctx.env}:${card.employeeNumber}`;
        const createCardRequest: ICreateCardRequest = {
          amount: limit,
          // TODO: will we need this new attribute eventually?
          // currency: "USD",
          emailAddress: card.email!,
          // Copied from ComdataProxyClient.orderNewSupplementaryCard
          employeeNumber: `CIDP${randomBytes(6).toString("hex")}`,
          firstName: card.firstName,
          individualControls: {
            cycleTransactionCount: 999999,
            dailyAmountLimit: limit,
            dailyTransactionCount: 999999,
            transactionAmountLimit: limit,
            billingCycle: getCadenceFrequency(cadence),
            billingCycleDay: cadence === "never" || cadence === "daily" ? undefined : cadence,
          },
          individualMccControls: [],
          lastName: card.lastName,
          mccGroupControls: [],
          mobilePhoneNumber: card.cellNumber!,
          setAlertServiceFlag: !!card.fraudEnrolled,
          ...(card.billingAddress
            ? {
                billingAddress: {
                  addressLine1: card.billingAddress.address2!,
                  addressLine2: card.billingAddress.address3!,
                  city: card.billingAddress.city,
                  country: card.billingAddress.country,
                  state: card.billingAddress.state,
                  zipCode: card.billingAddress.postalCode,
                },
                // TODO: in the future we can start using shipping address that is different from billing address
                shippingAddress: {
                  addressLine1: card.billingAddress.address2!,
                  addressLine2: card.billingAddress.address3!,
                  city: card.billingAddress.city,
                  country: card.billingAddress.country,
                  state: card.billingAddress.state,
                  shipToName: card.billingAddress.address1,
                  zipCode: card.billingAddress.postalCode,
                },
                shippingMethod:
                  card.shippingMethod === ShippingMethod.Priority
                    ? CANADIAN_POSTAL_CODE_REGEX.test(card.billingAddress.postalCode)
                      ? 9
                      : 1
                    : 0,
                type: "Physical",
              }
            : { type: "Ghost" }),
          statusCode: "B",
          metadata: {
            misc1: misc.slice(0, 15),
            misc2: misc.slice(15),
          },
        };
        const { token, number } = await client.createCard(createCardRequest);
        return {
          cardReferenceID: token,
          last4: number?.slice(-4),
        };
      } catch (error) {
        ctx.logger.error("Error from Cards API REST client for order card details", {
          error: CIDError.exposeErrorProperties(error),
        });

        throw error;
      }
    }

    await Service.setCtxUser(ctx, { orgID: user.orgID, userID: user.ID, profile: user });
    const client = await Service.getProxyClient(ctx, programInstance.comdataID);
    try {
      const body = await client.orderNewSupplementaryCard(card, ctx);

      ctx.logger.verbose("order card proxy client response", { body });

      return {
        cardReferenceID: body.response.cardToken,
        last4: body.response.cardNumber?.slice(-4),
      };
    } catch (err) {
      ctx.logger.error("Error from proxy client for order card details", { error: err });

      throw err;
    }
  }

  /**
   * Set the card limit at Corpay
   */
  static async setCardLimit(
    ctx: IContext,
    {
      card,
      profileLimits,
    }: {
      card: ICardEntry;
      profileLimits: IProfileLimits;
    },
  ) {
    ctx.logger.verbose("going to set card limit for card", {
      cardReferenceID: card.cardReferenceID,
    });
    const client = await Service.getProxyClient(ctx, card.comdataID);

    // The client here will call ComdataProxyClient.setCardLimit
    // TODO COR-3561 Make sure this is compatible with advanced card controls
    const body = await client.setCardLimit(card.cardReferenceID, ctx, profileLimits);
    const responseCode = _.get(body, "responseCode") || _.get(body, "ResponseCode");

    ctx.logger.verbose("response code from card proxy set card limit", { responseCode });
    if (0 === Number(responseCode)) {
      return body;
    }

    ctx.logger.verbose(`set card limit for card ${card.cardReferenceID} resulted in error.`, {
      body,
    });

    return body;
  }

  static isAuthTransaction = (transaction: IMFACardTransactionHistoryTransaction) => {
    let { messageType } = transaction;
    if (!messageType) messageType = _.get(transaction, "MessageType") as unknown as string;
    return Card.getMessageType(messageType) == "01";
  };

  static getCreditCardRequestObject(
    ctx: IContext,
    { card, user, organization }: GetCreditCardRequestObjectInput,
  ) {
    if (!card || !user || !organization) return null;

    // if user has billing address use that, or fall back to use org's shipping address
    let orgAddress: IAddress = organization?.shippingAddress;
    let userAddress: IAddress = user?.billingAddress || orgAddress;

    orgAddress = Service.getCanonicalAddress(organization, orgAddress);
    userAddress = Service.getCanonicalAddress(organization, userAddress);

    ctx.logger.verbose("user billing address", { userAddress });
    ctx.logger.verbose("org shipping address", { orgAddress });

    const billingAddress: IAddress = {
      address1: userAddress?.address1,
      address2: userAddress?.address2,
      address3: userAddress?.address3,
      city: userAddress?.city,
      state: userAddress?.state,
      postalCode: userAddress?.postalCode,
      country: userAddress?.country,
    };

    const shippingAddress: IAddress = {
      address1: orgAddress?.address1,
      address2: orgAddress?.address2,
      address3: orgAddress?.address3,
      city: orgAddress?.city,
      state: orgAddress?.state,
      country: orgAddress?.country,
      postalCode: orgAddress?.postalCode,
    };

    const cardRequest: ICardRequest = {
      // card
      firstName: card.hasCustomCardName ? (card.firstName ?? user.firstName) : user.firstName,
      lastName: card.hasCustomCardName ? (card.lastName ?? user.lastName) : user.lastName,
      email: user.emailAddress,
      comdataID: card.comdataID,
      limit: card.limit,
      cardStatus: "B", // A = active; B = blocked; C = clear; F = fraud; L = lost; S = stolen
      employeeNumber: user.ID,
      billingAddress: card.cardFormat === CardFormat.virtual ? undefined : billingAddress,
      shippingAddress,
      shippingMethod: card.shippingMethod,
    };

    const programInstance = organization.cardPrograms.find(
      (p) => p.ID === card.cardProgramInstanceID,
    );
    if (card.limitProfile && card.limitProfile != "000") {
      cardRequest.profileFlag = "Y";
      cardRequest.profileValue = card.limitProfile;
    } else if (
      programInstance?.defaultLimitProfile &&
      programInstance.defaultLimitProfile !== "000"
    ) {
      cardRequest.profileFlag = "Y";
      cardRequest.profileValue = programInstance.defaultLimitProfile;
    } else {
      cardRequest.profileFlag = "N";
    }

    if (!_.isNil(user.phone)) {
      cardRequest.phone = user.phone;

      if (!_.isNil(user.fraudEnrolled)) {
        cardRequest.fraudEnrolled = user.fraudEnrolled;
      }
    }

    return cardRequest;
  }

  static getRESTClient(ctx: IContext, customerID: IComdataCustomerID): ICorpayCardsApiRestClient {
    return (
      ctx.params!.Processor.ProcessorProxyClientFactory as typeof ProcessorProxyClientFactory
    ).getRESTClient({
      ctx,
      ...customerID,
    });
  }

  static async getProxyClient(
    ctx: IContext,
    customerID?: IComdataCustomerID,
  ): Promise<IProcessorProxyClient> {
    const allowNewLockingMechanism = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: ctx.user.orgID },
        user: { key: ctx.user.ID },
      },
      "release-new-locking-mechanism",
    );
    return (
      ctx.params!.Processor.ProcessorProxyClientFactory as typeof ProcessorProxyClientFactory
    ).getInstance(customerID, { useNewLockingMechanism: allowNewLockingMechanism });
  }

  static getOrgID(request: Api.IRequest, ctx: IContext) {
    if (ctx.user.hasRole(RoleCode.CR)) {
      return request?.queryParams?.orgid || ctx.user.orgID;
    }

    return ctx.user.orgID;
  }

  static checkCardStatus(card: ICardEntry) {
    if (card.isProvisioning === "Y") {
      throw ApiResponse.conflict("The Card is provisioning!");
    }

    return card;
  }

  static validateCardStatus(card: ICardEntry, statusCode: CardStatus, allowAdminLock?: boolean) {
    if (CardStatus.Inactive === statusCode && card.statusCode === CardStatus.Open) {
      return card;
    }

    if (CardStatus.Open === statusCode && card.statusCode === CardStatus.Inactive) {
      return card;
    }

    if (
      allowAdminLock &&
      ((CardStatus.Inactive === statusCode && card.statusCode === CardStatus.IssuedInactive) ||
        (CardStatus.IssuedInactive === statusCode && card.statusCode === CardStatus.Inactive) ||
        (CardStatus.Inactive === statusCode && card.statusCode === CardStatus.Inactive))
    ) {
      return card;
    }

    if (CardStatus.Open === statusCode || CardStatus.Inactive === statusCode) {
      throw ApiResponse.forbidden("Impossible to change the card status!");
    }
    return card;
  }

  static updateLockInfo(card: ICardEntry, statusCode: CardStatus, isAdminLocked: boolean) {
    let newStatus = statusCode;

    switch (statusCode) {
      case CardStatus.Inactive:
        card.lockInfo = {
          isAdminLocked: !!isAdminLocked,
        };
        break;

      case CardStatus.Open:
        if (
          (card.statusCode === CardStatus.Inactive && card.isActive) ||
          card.cardFormat === CardFormat.virtual ||
          card.cardBehavior === CardBehavior.singleTransaction
        ) {
          card.lockInfo = undefined;
        } else if (
          card.statusCode === CardStatus.Inactive &&
          "isActive" in card &&
          !card.isActive &&
          card.lockInfo
        ) {
          /* if card is inactive we must change status to IssuedInactive */
          card.lockInfo = undefined;
          newStatus = CardStatus.IssuedInactive;
        }
        break;

      case CardStatus.IssuedInactive:
        if (
          card.statusCode === CardStatus.Inactive &&
          "isActive" in card &&
          card.isActive &&
          card.lockInfo
        ) {
          /* if card is active we must change status to Open */
          card.lockInfo = undefined;
          newStatus = CardStatus.Open;
        } else if (card.statusCode === CardStatus.Inactive && !card.isActive && card.lockInfo) {
          card.lockInfo = undefined;
        }
        break;

      default:
        break;
    }

    return newStatus;
  }

  static async checkCardPermissions({
    ctx,
    card,
    orgID,
    isAdminLocked,
  }: {
    card: ICardEntry;
    ctx: IContext;
    orgID: string;
    isAdminLocked?: boolean;
  }) {
    const allowAdminLock = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: ctx.user.orgID },
        user: { key: ctx.user.ID, email: ctx.user.emailAddress },
      },
      "release-admin-lock",
    );
    const canLockCards = AccessChecker.callerHasAccess(ctx.user, {
      roles: [RoleCode.FM],
      permissions: [Permissions.cards.action.lock],
    });
    const canViewCards = AccessChecker.callerHasAccess(ctx.user, {
      roles: [RoleCode.FM],
      permissions: [
        Permissions.cards.read,
        Permissions.cards.edit,
        Permissions.cards.action.lock,
        Permissions.cards.action.close,
        Permissions.cards.action.limits,
        Permissions.cards.action.replace,
      ],
    });

    if (
      allowAdminLock &&
      typeof isAdminLocked === "boolean" &&
      (card.lockInfo?.isAdminLocked || isAdminLocked) &&
      ctx.user.hasRole(RoleCode.SP) &&
      !canLockCards &&
      !ctx.user.hasRole(RoleCode.TM) &&
      !ctx.user.hasRole(RoleCode.travelArranger)
    ) {
      throw ApiResponse.forbidden("Spender can not change admin locked card status");
    } else if (canViewCards || ctx.user.ID === card.cardholderID) {
      return card;
    } else if (ctx.user.hasRole(RoleCode.TM)) {
      try {
        const users = await extract("users", ["ID", "roles"], orgID, null, ctx);
        const usersByID = _.keyBy(users, "ID");
        const cardholder = usersByID[card.cardholderID];

        if (!cardholder?.roles.includes(RoleCode.guestTraveler)) {
          throw ApiResponse.forbidden();
        }

        return card;
      } catch (err) {
        ctx.logger.error("Failed to get users for org", { error: err });

        throw ApiResponse.forbidden();
      }
    } else if (ctx.user.hasRole(RoleCode.travelArranger)) {
      // @ts-expect-error TS18048
      ctx.params.useCacheInjector = true;

      try {
        const users = await UsersService.getTravelArrangerUsers(ctx, {
          userID: ctx.user.ID,
          includeArchived: false,
          onlyGuestsTravelers: true,
        });

        const usersByID = _.keyBy(users, "ID");

        if (!usersByID[card.cardholderID]) {
          throw ApiResponse.forbidden();
        }

        return card;
      } catch (err) {
        ctx.logger.error("Failed to get users for travel arranger", { error: err });

        throw ApiResponse.forbidden();
      }
    } else {
      throw ApiResponse.forbidden("You're not the Card owner!");
    }
  }

  public static async setCtxUser(
    ctx: IContext,
    {
      orgID,
      userID,
      profile,
    }: {
      orgID: string;
      userID: string;
      profile?: IUserBase;
    },
  ): Promise<void> {
    ctx.user.orgID = orgID;
    let userFound = !!profile; // use given profile to save a call
    if (!userFound && userID) {
      const relatedUser = await Users.getByID_private(userID, ctx);
      if (relatedUser) {
        ctx.logger.verbose("Adding a real user to ctx from EventBus event");
        ctx.user = relatedUser;
        userFound = true;
      }
    }
    if (!userFound) {
      // hack until we promote org-level toggles to first-class concept
      // set org-level toggles - we need this to enable feature flag evaluations
      ctx.logger.verbose(`getting toggles for org ${orgID}`);
      ctx.user.toggles = await FeatureTogglesV2.getForOrg(orgID, ctx);
      ctx.user.hasToggle = (toggleName: string): boolean =>
        _.includes(ctx.user.toggles, toggleName);
    }
  }

  public static async getComdataCardsByOrg(
    ctx: IContext,
    org: IOrganization,
  ): Promise<ComdataSOAP.ICardListingV02OutputCard[]> {
    const comdataCards: ComdataSOAP.ICardListingV02OutputCard[] = [];
    const cardPrograms = org?.cardPrograms;
    if (cardPrograms?.length) {
      for (const cardProgram of cardPrograms) {
        if (!cardProgram.comdataID?.accountCode || !cardProgram.comdataID?.customerID) {
          continue;
        }
        const { accountCode, customerID } = cardProgram.comdataID;
        const cardsFromCardProgram = await Service.getCardListing(ctx, {
          accountCode,
          customerID,
          maskCardFlag: "Y",
        });
        comdataCards.push(...cardsFromCardProgram);
      }
    }
    return comdataCards;
  }

  public static async getBillingAddressByUser(
    ctx: IContext,
    userID: string,
  ): Promise<{
    cards: Record<
      string,
      {
        mailAddress1: string;
        mailAddress2: string;
        mailAttentionTo: string;
        mailCity: string;
        mailCountry: string;
        mailMethod: string;
        mailName: string;
        mailState: string;
        mailZip: string;
      }
    >;
    user: IAddress | undefined;
  }> {
    const db = getDBClient(ctx);
    const user = await db.get<IUserWithData>("UsersMapping", { key: userID });
    ctx.logger.verbose("User found", { user });
    if (!user) {
      throw ApiResponse.notFound("User not found");
    }

    const cards = await Service.getAllCardsForUser(user.ID, ctx);
    ctx.logger.verbose("Cards found", { cards });

    if (cards.length === 0) {
      throw ApiResponse.notFound("No cards found for user");
    }

    const result = {
      user: user.billingAddress,
      cards: {},
    };

    const cardPromises = cards.map(async (card) => {
      const rawCard = await Service.getRawCardProfileByCard(ctx, card);

      if (!rawCard.mailingDetails) {
        ctx.logger.verbose("Card has no mailing details", { rawCard });
        return null;
      }

      if (rawCard.cardDetails.cardStatus !== "A") {
        ctx.logger.verbose("Card has not Open status", { rawCard });
        return null;
      }

      return { cardReferenceID: card.cardReferenceID, mailingDetails: rawCard.mailingDetails };
    });

    const resolvedCards = await Promise.all(cardPromises);

    resolvedCards.forEach((resolvedCard) => {
      if (resolvedCard) {
        result.cards[resolvedCard.cardReferenceID] = resolvedCard.mailingDetails;
      }
    });
    ctx.logger.verbose("Billing address by user", { result });
    return result;
  }

  public static async getCardVehicleNumber(
    ctx: IContext,
    {
      referenceID,
      customerID,
      accountCode,
    }: {
      accountCode: string;
      customerID: string;
      referenceID: string;
    },
  ) {
    const client = await Service.getProxyClient(ctx, {
      accountCode,
      customerID,
    });
    try {
      return await client.getCardVehicleNumber(ctx, {
        referenceID,
        customerID,
        accountCode,
      });
    } catch (err) {
      ctx.logger.error(
        "error from provider for vehicle Number",
        CIDError.exposeErrorProperties(err),
      );
      throw err;
    }
  }

  public static async syncBillingAddressByUser(
    ctx: IContext,
    userID: string,
  ): Promise<{ skipped: number; updated: number; virtual: number }> {
    const db = getDBClient(ctx);
    const user = await db.get<IUserWithData>("UsersMapping", { key: userID });
    ctx.logger.verbose("User found", { user });
    if (!user) {
      throw ApiResponse.notFound("User not found");
    }

    const cards = await Service.getAllCardsForUser(user.ID, ctx);
    ctx.logger.verbose("Cards found", { cards });

    if (cards.length === 0) {
      throw ApiResponse.notFound("No cards found for user");
    }

    const result = {
      virtual: 0,
      skipped: 0,
      updated: 0,
    };

    const cardPromises = cards.map(async (card) => {
      if (card.statusCode !== CardStatus.Open) {
        ctx.logger.verbose("Card is not Open", { card });
        result.skipped += 1;
        return;
      }

      const rawCard = await Service.getRawCardProfileByCard(ctx, card);

      if (!rawCard.mailingDetails) {
        ctx.logger.verbose("Card has no mailing details", { card });
        result.virtual += 1;
        result.skipped += 1;
        return;
      }

      const comdataMailingDetails = rawCard.mailingDetails;

      const address1 = (user.billingAddress?.address || "").toUpperCase().trim();
      const address2 = (user.billingAddress?.address2 || "").toUpperCase().trim();
      const city = user.billingAddress?.city.toUpperCase().trim();
      const state = user.billingAddress?.state.toUpperCase().trim();
      const zip = user.billingAddress?.postalCode.toUpperCase().trim();

      const userAddress = `${address1}|${address2}|${city}|${state}|${zip}`;
      const cardAddress = `${comdataMailingDetails.mailAddress1}|${
        comdataMailingDetails.mailAddress2 || ""
      }|${comdataMailingDetails.mailCity}|${comdataMailingDetails.mailState}|${
        comdataMailingDetails.mailZip
      }`;

      if (userAddress === cardAddress) {
        ctx.logger.verbose("Card address is the same as user address", { card });
        result.skipped += 1;
        return;
      }

      const updateCardInput: ComdataSOAP.IUpdateCardV02Input = {
        cardIdentifierType: "T",
        cardIdentifier: card.cardReferenceID,
        maskCardFlag: "Y",
        cardDetails: {
          accountCode: rawCard.cardDetails.accountCode,
          customerId: rawCard.cardDetails.customerId,
          profileFlag: card.limitProfile && card.limitProfile !== "000" ? "Y" : "N",
        },
        mailingDetails: {
          mailAttentionTo: user.firstName + " " + user.lastName,
          mailAddress1: address1,
          mailAddress2: address2,
          mailCity: city!,
          mailState: state!,
          mailZip: zip!,
          mailCountry: user.billingAddress!.country,
        },
      };

      const comdataAPI = await Service.getProxyClient(ctx, card.comdataID);

      try {
        const output = await comdataAPI.updateCard(ctx, card.cardReferenceID, updateCardInput);
        ctx.logger.verbose(
          `Updated card address for customer ${output.response.customerId} cardToken ${card.cardReferenceID}`,
          { output, updateCardInput },
        );
        result.updated += 1;
      } catch (err) {
        ctx.logger.error("Error updating card address", { error: err });
        result.skipped += 1;
      }
    });

    await Promise.all(cardPromises);

    return result;
  }

  public static async isOpPermittedByConstraints(
    ctx: IContext,
    op: string,
    data: { card?: ICardEntry; cardID?: string; defaultCostCenterID?: string },
  ): Promise<boolean> {
    const constraints = Constraints.getConstraintsData(ctx, "Cards", op);
    const { defaultCostCenterID, cardID } = data;
    let { card } = data;

    if (!constraints) {
      return true;
    }

    if (defaultCostCenterID) {
      return Constraints.isItemActionPermitted(constraints, { defaultCostCenterID });
    }

    if (!card && cardID) {
      card = await this.getCardByID(ctx, cardID);
    }

    if (!card) {
      return false;
    }

    return Constraints.isItemActionPermitted(constraints, card);
  }
}
