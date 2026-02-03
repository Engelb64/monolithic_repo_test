import type { SNSEvent } from "aws-lambda";
import type { Operation } from "fast-json-patch";
import _ from "lodash";
import momentTZ from "moment-timezone";

import {
  CardBehavior,
  CardFormat,
  CardStatus,
  createProfileLimits,
  type ICard,
  type ICardEntry,
  type IProfileLimits,
} from "@core/cards-sdk";
import { Organizations, Users, type IOrganization } from "@core/center-sdk";
import type {
  ICardCustomer,
  ICardStatusElement,
  ICardStatusEventEnvelope,
  ICardTransactionEventEnvelope,
} from "@core/comdata";
import {
  ApiResponse,
  CIDError,
  FeatureTogglesV2,
  UserBase,
  Utils,
  type IAddress,
  type IContext,
  type IDependencies,
  type ILambdaContext,
  type IUser,
  type IUserBase,
  type IUserEventData,
} from "@core/common";
import { ComdataAPI, i2cMsg, type ComdataSOAP } from "@core/processor-client";
import { MicroService } from "@core/service";

import { writeCardEvent } from "./EventStore";
import { Service } from "./service";

// TODO: share with users service
export type IUserPatchEventData = {
  ID: string;
  patch: Operation[]; // userID
};

export class SNSService extends MicroService {
  static NO_CARD_FOUND = "No card found for user.";

  params: IDependencies | undefined;

  constructor(packageJSON: unknown, params?: IDependencies) {
    super(packageJSON);
    this.params = params;
  }

  static toUTCISOString(i2cDate: string, i2cTime: string): string {
    //i2c sends events in our local time regardless of the timezone of the transaction
    const localMoment = momentTZ.tz(`${i2cDate}T${i2cTime}`, "US/Pacific");
    return localMoment.utc().toISOString(); // convert to utc
  }

  static IsCardInTerminalState(status: CardStatus): boolean {
    return [
      CardStatus.FraudBlocked, // these can be resurrected by Comdata but we can't update them in this state
      CardStatus.Stolen,
      CardStatus.Closed,
      CardStatus.StolenCardNotCaptured,
    ].includes(status);
  }

  async invoke(event: SNSEvent, lambdaContext: ILambdaContext) {
    const ctx = this.createCIDContext(lambdaContext);

    const isRedirected = await Utils.redirectEvent(ctx, event);

    if (isRedirected) {
      return null;
    }

    const SNS = event?.Records?.[0]?.Sns;
    if (!SNS) {
      throw new Error("Invalid SNS event");
    }

    const messageID = SNS.MessageId;
    if (messageID) {
      ctx.logger.set("requestid", messageID);
    }
    ctx.requestID = messageID;
    ctx.params = this.params;
    ctx.user = new UserBase({
      ID: "CARD_SERVICE",
      loginID: "cards-service@centerid.com",
    } as unknown as IUser); // ok to override the required fields here

    const requestMeta = this.getRequestMeta(event);
    ctx.logger.set({ requestmeta: requestMeta });
    ctx.calledBy = requestMeta.calledBy;

    ctx.logger.verbose("Cards SNS message topic arn:", { TopicArn: SNS.TopicArn });
    const _topicArn = _(SNS.TopicArn);
    const transactionType = SNS.Subject;

    ctx.logger.verbose(`SNS message subject: ${SNS.Subject} MessageId: ${SNS.MessageId}`, {
      Message: SNS.Message,
    });

    try {
      const snsMessage = JSON.parse(SNS.Message);

      switch (true) {
        case transactionType == "card-status-events":
          ctx.logger.verbose("Received card-status-event ", { transactionType });
          return await SNSService.cardChangeEvent(ctx, snsMessage as ICardStatusEventEnvelope);
        case _topicArn.includes("card-transaction"):
          ctx.logger.verbose("Received card-transaction event ", { transactionType });
          return await SNSService.cardTransactionEvent(
            ctx,
            snsMessage as ICardTransactionEventEnvelope,
          );
        case _topicArn.includes("eventbus-user-update"):
          return await SNSService.userUpdateEvent(ctx, snsMessage);
        case _topicArn.includes("eventbus-user-patch"):
          return await SNSService.userPatchEvent(ctx, snsMessage);
        case _topicArn.includes("eventbus-organization-upsert"):
          ctx.logger.verbose("Organizations update event received.");
          return await SNSService.orgUpdateEvent(ctx, snsMessage);
      }
    } catch (e) {
      const error = CIDError.exposeErrorProperties(e);
      ctx.logger.error(`Failed to process sns event from ${SNS.TopicArn}`, {
        error,
        message: SNS.Message,
      });
      throw error;
    }

    ctx.logger.verbose("Ignoring non-card transaction type", {
      transactionType,
      topicArn: SNS.TopicArn,
    });
    return true;
  }

  private static isProvisionRequired(card: ICardStatusElement): boolean {
    const { status, token, employeeId } = card;

    return (
      status === "BLOCKED" && token !== employeeId && employeeId.toLowerCase().startsWith("cidp")
    );
  }

  /**
   * Responds to a card-status event and updates the card with the values passed into the event.
   *
   * Note: This risks a last-write-wins scenario overwriting new data with old. However, we do
   *       not expect a high volume of card-status events for the same card, and will also be
   *       updating these values live from CorPay with each card-transaction event.
   */
  static async cardChangeEvent(
    ctx: IContext,
    event: ICardStatusEventEnvelope,
  ): Promise<ApiResponse> {
    const cardChange = event.content;
    const cardToken = cardChange.token;

    ctx.logger.verbose(`Considering card-status-event for ${cardToken}`, { event });

    // CV3-11422 only follow this path when dealing with a freshly issued card
    // cardToken can be different than employeeId when a card is marked as FRAUD blocked on the Comdata side.
    if (SNSService.isProvisionRequired(cardChange)) {
      await SNSService.completeCardProvision(ctx, cardChange, event.customer);
    } else {
      try {
        const card = await Service.getCardByReferenceID(ctx, cardToken);
        if (!card) {
          throw new Error(`Card not found for ${cardToken}`);
        }

        const cardStatus: CardStatus = SNSService.getCardStatus(ctx, cardChange);
        if (
          cardStatus != card.statusCode &&
          !(cardStatus == CardStatus.Inactive && card.statusCode == CardStatus.IssuedInactive)
        ) {
          ctx.logger.verbose(
            `WebHooks: Changing cardStatus for ${cardToken} from ${card.statusCode} to ${cardStatus}`,
          );
          await Service.updateCardStatus(ctx, {
            card,
            newStatus: cardStatus,
            corpayStatus: cardChange.status,
          });
        }

        if (card && cardChange.cardLimits) {
          await SNSService.processCardAmounts(ctx, card, {
            cycleAmountLimit: cardChange.cardLimits.cycleAmountLimit.toString(),
            cycleAmountLimitAvailable: cardChange.cardLimits.cycleAmountLimitAvailable.toString(),
            cycleAmountLimitHold: cardChange.cardLimits.cycleAmountLimitHold.toString(),
            cycleTxnLimit: cardChange.cardLimits.cycleTransactionLimit.toString(),
            cycleTxnLimitHold: cardChange.cardLimits.cycleTransactionLimitHold.toString(),
            cycleTxnLimitAvailable: cardChange.cardLimits.cycleTransactionLimitAvailable.toString(),
          });
        }

        let userProfile: IUserBase;
        try {
          // @ts-expect-error TS2322
          userProfile = await Users.getByID_private(card.cardholderID, ctx);

          // try checking new status and user profile and disable fraud alert for non-active cards
          if (SNSService.IsCardInTerminalState(cardStatus)) {
            // @ts-expect-error TS2345
            await Service.unenrollCard(card, ctx);
          }

          // handle the odd case where a fraudblocked card gets resurrected - we may get profile out of sync
          if (
            !SNSService.IsCardInTerminalState(cardStatus) &&
            card.statusCode == CardStatus.FraudBlocked
          ) {
            await SNSService.forwardUserChange(ctx, {
              orgID: userProfile.orgID,
              userID: userProfile.ID,
              profile: userProfile,
            });
          }
        } catch (e) {
          // continue as usual, we don't want to break process here
          ctx.logger.error("Error occurred while trying to disable fraud alert for card", {
            card,
            // @ts-expect-error TS2454
            user: userProfile,
            error: CIDError.exposeErrorProperties(e),
          });
        }
      } catch (err) {
        const error = CIDError.exposeErrorProperties(err);
        ctx.logger.error("WebHooks: Error handling cardStatus event", {
          event,
          error,
        });
        throw error;
      }
    }

    return ApiResponse.noContent();
  }

  static async cardTransactionEvent(
    ctx: IContext,
    event: ICardTransactionEventEnvelope,
  ): Promise<ApiResponse> {
    try {
      const response = await Service.getCardRaw(ctx, event.cardToken);
      const card = response.body?.dynamo;
      const amountLimits = response.body?.comdata?.amountLimits;

      if (!amountLimits) {
        ctx.logger.warn("No amount limits returned from Corpay for card transaction event.", {
          cardToken: event.cardToken,
        });
      }

      if (amountLimits && card) {
        // Values in amountLimits are numbers now, so we convert them to strings
        await SNSService.processCardAmounts(ctx, card, {
          cycleAmountLimit: amountLimits.cycleAmountLimit.toString(),
          cycleAmountLimitAvailable: amountLimits.cycleAmountLimitAvailable.toString(),
          cycleAmountLimitHold: amountLimits.cycleAmountLimitHold.toString(),
          cycleTxnLimit: amountLimits.cycleTxnLimit.toString(),
          cycleTxnLimitHold: amountLimits.cycleTxnLimitHold.toString(),
          cycleTxnLimitAvailable: amountLimits.cycleTxnLimitAvailable.toString(),
        });
      }
    } catch (e) {
      const error = CIDError.exposeErrorProperties(e);
      ctx.logger.error("WebHooks: Error handling cardTransaction event", { event, error });

      throw error;
    }

    return ApiResponse.noContent();
  }

  static async processCardAmounts(
    ctx: IContext,
    card: ICardEntry,
    {
      cycleAmountLimit,
      cycleAmountLimitAvailable,
      cycleAmountLimitHold,
      cycleTxnLimit,
      cycleTxnLimitAvailable,
      cycleTxnLimitHold,
    }: Pick<
      ComdataSOAP.IAmountLimits,
      | "cycleAmountLimit"
      | "cycleAmountLimitAvailable"
      | "cycleAmountLimitHold"
      | "cycleTxnLimit"
      | "cycleTxnLimitAvailable"
      | "cycleTxnLimitHold"
    >,
  ): Promise<void> {
    const limit = i2cMsg.i2cAmountToPennies(cycleAmountLimit);
    if (!limit) {
      // No point in proceeding if there is no limit configured.
      return;
    }

    const balance = i2cMsg.i2cAmountToPennies(cycleAmountLimitAvailable);

    const cycleTransactionLimit = _.toNumber(cycleTxnLimit) || 0;
    const cycleTransactionLimitAvailable = _.toNumber(cycleTxnLimitAvailable) || 0;
    const cycleTransactionLimitHold = _.toNumber(cycleTxnLimitHold) || 0;

    const limitChanged = limit !== card.limit;
    const balanceChanged = balance !== card.balance;
    const cyleLimitChanged = cycleTransactionLimit !== card.cardLimits?.cycleTxnLimit;
    const cyleTxnLimitChanged =
      cycleTransactionLimitAvailable !== card.cardLimits?.cycleTxnLimitAvailable;
    const cyleHoldLimitChanged = cycleTransactionLimitHold !== card.cardLimits?.cycleTxnLimitHold;

    if (
      limitChanged ||
      balanceChanged ||
      cyleLimitChanged ||
      cyleTxnLimitChanged ||
      cyleHoldLimitChanged
    ) {
      const cardLimits = {
        cycleAmountLimit: limit,
        cycleAmountLimitAvailable: balance,
        cycleAmountLimitHold: i2cMsg.i2cAmountToPennies(cycleAmountLimitHold),
        cycleTxnLimit: cycleTransactionLimit,
        cycleTxnLimitAvailable: cycleTransactionLimitAvailable,
        cycleTxnLimitHold: cycleTransactionLimitHold,
      };

      const cardBehavior = card.cardBehavior || CardBehavior.standard;
      const isActive = "isActive" in card ? card.isActive : card.statusCode === CardStatus.Open;
      const isPendingClose = Boolean(
        isActive &&
          cardBehavior == CardBehavior.singleTransaction &&
          cardLimits?.cycleTxnLimit &&
          (cardLimits.cycleTxnLimitHold ||
            cardLimits.cycleTxnLimitAvailable != cardLimits.cycleTxnLimit),
      );

      const changes = {
        balance,
        cardLimits,
        cardReferenceID: card.cardReferenceID,
        isPendingClose,
        limit,
      };

      ctx.logger.verbose(
        `WebHooks: Changing limit/balance for ${card.cardReferenceID} from ${card.limit}/${card.balance} to ${limit}/${balance}`,
        { changes },
      );

      await Service.persistCardAmounts(ctx, changes);

      // Notify about pending closure?
      const newlyPendingClose = isPendingClose && !card.isPendingClose;

      // Update the card details so the auto-close check has up-to-date info.
      card.balance = balance;
      card.limit = limit;
      card.cardLimits = cardLimits;
      card.isPendingClose = isPendingClose;

      const updatedCard = await Service.autoCloseCardIfAppropriate(ctx, card);

      // If we didn't end up closing the card, we can potentially send the isPendingClose notification
      if (newlyPendingClose && updatedCard.statusCode == CardStatus.Open) {
        await writeCardEvent(ctx, {
          eventType: "isPendingClose",
          orgID: card.orgID,
          data: card,
        });
      }
    }
  }

  static async completeCardProvision(
    ctx: IContext,
    cardChange: ICardStatusElement,
    customer: ICardCustomer,
  ): Promise<void> {
    const {
      cardLimits,
      cardProfile,
      cardLastFour,
      employeeId,
      expirationDate,
      token: cardToken,
    } = cardChange;

    ctx.logger.verbose("complete card provision for card", { cardToken });

    try {
      const card = await Service.getCardByReferenceID(ctx, cardToken);
      if (!card) {
        throw new Error(`Card not found for ${cardToken}`);
      }

      const accountCode = customer.accountNumber;
      const customerId = customer.id;
      const comdataAPI = new ComdataAPI(ctx);
      let limit: number = i2cMsg.i2cAmountToPennies(cardLimits.cycleAmountLimit.toString());
      let balance: number | undefined = i2cMsg.i2cAmountToPennies(
        cardLimits.cycleAmountLimitAvailable.toString(),
      );

      // If the card has a company standard limit profile and the card is not locked to the profile
      // then we need to:
      //  1) Update card to set the Comdata profileFlag to 'N'
      //  2) Update card to set the Comdata profileValue to '000' (cannot be combined with above)
      //  3) Set the limit based using the old employeeId
      if (cardProfile?.companyStandardId && !card.isLimitProfileLocked) {
        const updateCardInput: ComdataSOAP.IUpdateCardV02Input = {
          cardIdentifierType: "T",
          cardIdentifier: cardToken,
          maskCardFlag: "Y",
          cardDetails: {
            accountCode,
            customerId,
            profileFlag: "N",
          },
        };

        await comdataAPI
          .updateCard(updateCardInput)
          .then(() => {
            ctx.logger.verbose(`Updated card ${cardToken} to be off company standard profile.`);
            limit = 0; // change to 0 to set the limit below
          })
          .catch((ex) =>
            ctx.logger.error(
              `Failed to update card ${cardToken} to be off company standard profile.`,
              { error: ex },
            ),
          );
      }

      let isFailure = false;

      // If the card is not locked to a limit profile then we need to set the card limit
      let profileLimits: IProfileLimits | undefined = undefined;
      if (card.isLimitProfileLocked) {
        card.limit = i2cMsg.i2cAmountToPennies(cardLimits.cycleAmountLimit.toString(10));
        card.balance = i2cMsg.i2cAmountToPennies(cardLimits.cycleAmountLimitAvailable.toString(10));
      } else {
        if (limit === 0) {
          const { limit: oldLimit, balance: oldBalance } = card;

          limit = oldLimit;
          balance = oldBalance;
        }

        // TODO COR-3561 This needs to be aware of card templates. Maybe consolidated with applyLimitsAndUpdateCorpay()?
        profileLimits = createProfileLimits({
          cardLimit: limit,
          cardBehavior: card.cardBehavior ?? CardBehavior.standard,
        });

        const limitRequest: ComdataSOAP.IUpdateCardProfileLimitsInput = {
          requestUtil: {
            accountCode: customer.accountNumber,
            customerId: customer.id,
            productCode: "10000",
          },
          empNumCardNumFlag: "E",
          empNumCardNumValue: employeeId,
          profileLimits,
        };

        isFailure = await comdataAPI
          .cardProfileLimitUpdateRequest(limitRequest)
          .then((output) => {
            ctx.logger.verbose(`Set cycleType for card ${cardToken}`, { output });
            return isFailure;
          })
          .catch((error) => {
            ctx.logger.error(`Failed to set cycleType for card ${cardToken}`, { error });
            return true;
          });
      }

      // Now we need to set the employeeId to the cardToken.
      //
      // Note: If we try to set the employeeId before we set the limit on the card then update request to
      //       set the limit occasionally fails due to a race condition within Comdata/Corpay.
      if (employeeId !== cardToken) {
        const updateParams: ComdataSOAP.IUpdateCardV02Input = {
          cardIdentifierType: "T",
          cardIdentifier: cardToken,
          maskCardFlag: "Y",
          cardDetails: {
            accountCode: customer.accountNumber,
            customerId: customer.id,
            employeeNumber: cardToken,
          },
        };

        isFailure = await comdataAPI
          .updateCard(updateParams)
          .then((output) => {
            ctx.logger.verbose(`Updated employeeId for ${cardToken} was ${employeeId}`, { output });
            return isFailure;
          })
          .catch((error) => {
            ctx.logger.error(`Failed to update employeeID for card ${cardToken}`, { error });
            return true;
          });
      }

      // try to get data and enable fraud alert if needed
      let userProfile: IUser | undefined;
      try {
        userProfile = await Users.getByID_private(card.cardholderID, ctx);

        if (!userProfile) {
          throw new Error("User profile not found");
        }

        if (!!userProfile.phone || !!userProfile.emailAddress) {
          await Service.updateCardProfile(ctx, {
            card,
            stakeholderID: "",
            profile: userProfile,
          });
          ctx.logger.verbose(`Called updateMasterCard for card ${cardToken}`);
        }
      } catch (err) {
        // continue as usual, we don't want to break process here
        ctx.logger.error("Error occurred while trying to enable fraud alert for card", {
          card,
          user: userProfile,
          error: CIDError.exposeErrorProperties(err),
        });
      }

      if (!isFailure) {
        let cardStatus: CardStatus;

        if (card.lockInfo) {
          /* For just issued locked cards we must set Inactive on provision */
          cardStatus = CardStatus.Inactive;
        } else if (card.cardFormat === CardFormat.virtual) {
          // Pre-emptively set card status to Active for virtual cards in our system
          // to avoid unnecessary card status change handling after the card is activated in CorPay.
          // Otherwise, we'd have unintentional events sent to the user.
          cardStatus = CardStatus.Open;
        } else {
          cardStatus = CardStatus.IssuedInactive;
        }

        await Service.completeProvision(ctx, {
          cardReferenceID: cardToken,
          cardStatus,
          lastFour: cardLastFour?.slice(-4),
          expirationYYMM: expirationDate,
          balance,
          profileLimits,
        });

        // Automatically activate virtual card in CorPay only after we've provisioned the card in our system to avoid
        // a race condition where CorPay sends a card status event with active status before we've completed provisioning.
        // Otherwise, "isProvisioning: 'Y'" flag could be restored by card activation handler.
        if (card.cardFormat === CardFormat.virtual && !card.lockInfo) {
          const updateParams: ComdataSOAP.IUpdateCardV02Input = {
            cardIdentifierType: "T",
            cardIdentifier: cardToken,
            maskCardFlag: "Y",
            cardDetails: {
              accountCode: customer.accountNumber,
              customerId: customer.id,
              cardStatus: "A",
            },
          };

          await comdataAPI.updateCard(updateParams);

          ctx.logger.verbose(`Updated card status for virtual card ${cardToken} to Active`);
        }
      }
    } catch (err) {
      const error = CIDError.exposeErrorProperties(err);
      ctx.logger.error(`Unhandled exception configuring new card in Comdata for ${cardToken}`, {
        error,
      });
      throw error;
    }
  }

  static async userUpdateEvent(ctx: IContext, event: any): Promise<void> {
    ctx.logger.verbose("user update event arrived", { event });
    const data: IUserEventData = event?.data;
    const changes = data?.changes;
    ctx.logger.verbose("user update changes", { changes });
    const defaultCostCenterUpdate = changes?.find(
      (o) => o === "defaultCostCenterID" || o === "defaultCostCenter",
    );
    const addressUpdate = changes?.find((o) => o === "billingAddress");
    const phoneUpdate = changes?.find((o) => o === "phone");
    const emailUpdated = changes?.includes("emailAddress");
    if (addressUpdate || phoneUpdate || emailUpdated) {
      ctx.logger.verbose("user updated address/phone/email, notify processor.", { data });
      await SNSService.forwardUserChange(ctx, {
        orgID: event?.data?.orgID,
        userID: event?.data?.ID,
      });
    }

    if (defaultCostCenterUpdate) {
      ctx.logger.verbose("user updated defaultCostCenter, updating card record.", { data });
      await SNSService.updateCardDefaultCostCenter(ctx, {
        userID: event?.data?.ID,
      });
    }
  }

  static async userPatchEvent(ctx: IContext, event: any): Promise<void> {
    ctx.logger.verbose("user patch event arrived", { event });
    const data: IUserPatchEventData = event?.data;

    // figure out what changed
    let addressUpdate = false;
    let phoneUpdate = false;
    let fraudEnrolledUpdate = false;
    let emailUpdate = false;
    let defaultCostCenterUpdate = false;
    for (const op of data.patch) {
      if (op.path == "/phone") {
        phoneUpdate = true;
      } else if (op.path == "/billingAddress") {
        addressUpdate = true;
      } else if (op.path == "/emailAddress") {
        emailUpdate = true;
      } else if (op.path == "/fraudEnrolled") {
        fraudEnrolledUpdate = true;
      } else if (op.path == "/defaultCostCenter") {
        defaultCostCenterUpdate = true;
      }
    }

    if (
      addressUpdate ||
      phoneUpdate ||
      fraudEnrolledUpdate ||
      emailUpdate ||
      defaultCostCenterUpdate
    ) {
      ctx.logger.verbose("user updated address/phone/fraudEnrolled, notify processor.", { data });
      await SNSService.forwardUserChange(ctx, {
        orgID: event.key,
        userID: event?.data?.ID,
      });
    }

    if (defaultCostCenterUpdate) {
      ctx.logger.verbose("user updated defaultCostCenter, updating card record.", { data });
      await SNSService.updateCardDefaultCostCenter(ctx, {
        userID: event?.data?.ID,
      });
    }
  }

  /**
   * call this for PATCH or UPDATE that should be reflected in issuer processor (address/phone)
   * @param ctx
   * @param allDone
   */
  static async forwardUserChange(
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
    ctx.logger.verbose(
      `user change event arrived that should be shared with issuer processor for user ${userID}`,
    );
    const org = await Organizations.getOrganizationPrivate(orgID, ctx);

    let profileToUse = profile;
    // only get this once
    if (!profileToUse) {
      profileToUse = await Users.getByID_private(userID, ctx);
    }

    if (!profileToUse) {
      throw new Error(`User ${userID} not found`);
    }

    const billingAddress = profileToUse?.billingAddress;
    if (billingAddress) {
      // reconcile various formats with that we expect
      // address || address1 can arrive as "first line"
      // as well address2 can arrive as "second line"
      // we need to convert to address1 and/or address2.
      // @ts-expect-error TS2345
      const canonical: IAddress = Service.getCanonicalAddress(null, billingAddress);
      ctx.logger.verbose("updated Billing address", { canonical });
      profileToUse.billingAddress = canonical;
    }

    // cards are not related in Comdata - need to update each open card
    const cards = await Service.getAllCardsForUser(userID, ctx);
    ctx.logger.verbose(`${cards.length} cards retrieved for user ID ${userID} from DB.`);

    // for every card not in a terminal state
    // don't update stolen or closed cards
    const activeCards =
      cards?.filter((card) => !SNSService.IsCardInTerminalState(card.statusCode)) ?? [];

    for (const activeCard of activeCards) {
      await SNSService.forwardUserChangeForCard(ctx, {
        org,
        profile: profileToUse,
        card: activeCard,
      });
    }
  }

  /**
   * call this for PATCH or UPDATE that should be reflected in issuer processor (address/phone)
   * @param ctx
   * @param allDone
   */
  static async forwardUserChangeForCard(
    ctx: IContext,
    {
      org,
      profile,
      card,
    }: {
      card: ICardEntry;
      org: IOrganization;
      profile: IUserBase;
    },
  ): Promise<void> {
    ctx.logger.verbose("going to update card holder profile for card", { card });

    // update Comdata
    await Service.updateCardProfile(ctx, {
      card,
      stakeholderID: org.stakeholderID,
      profile,
    });

    // log in EventStore
    const profileUpdateEvent = {
      ID: card.ID,
      cardReferenceID: card.cardReferenceID,
      cardholderID: card.cardholderID,
      cardProgramInstanceID: card.cardProgramInstanceID,
      profile,
    };

    await writeCardEvent(ctx, {
      eventType: "updateProfile",
      orgID: org.ID,
      data: profileUpdateEvent,
    });
  }

  static async orgUpdateEvent(ctx: IContext, event: any): Promise<void> {
    const { changes, data } = event;
    if (changes?.includes("shippingAddress")) {
      const orgID = data.ID;
      const orgAddressSyncWithUserAddress = await FeatureTogglesV2.orgHasToggle(
        orgID,
        "organization.address.syncUserAddresses",
        ctx,
      );
      if (!orgAddressSyncWithUserAddress) {
        ctx.logger.verbose(
          `organization.address.syncUserAddresses toggle undefined for org ${orgID} - not propagating address change to user profiles`,
        );
        return;
      }

      ctx.logger.verbose(
        `Organization update event includes changes in shippingAddress for ${orgID}. Propagating to user and card profiles.`,
      );
      ctx.logger.verbose(`Getting all the users for orgID ${orgID}`);
      const users: IUserBase[] = await SNSService.getAllUsersForOrg(ctx, orgID);

      if (users && users.length > 0) {
        const promises: Promise<void>[] = [];
        users.forEach((user) =>
          promises.push(SNSService.updateUserShippingAddress(ctx, event, user)),
        );
        await Promise.all(promises);
      }
    }
  }

  static async updateUserShippingAddress(
    ctx: IContext,
    event: any,
    userProfile: IUserBase,
  ): Promise<void> {
    ctx.logger.verbose("Going to update user's shipping address in i2c.");

    const orgName = event.data.name;
    const { stakeholderID } = event.data;
    const userID = userProfile.ID;
    const { shippingAddress } = event.data;

    const results: Record<string, any> = {};
    ctx.logger.verbose(`Getting cards for user ID ${userID}`);

    let cards = await Service.getAllCardsForUser(userID, ctx);

    ctx.logger.verbose(`${cards.length} cards retrieved for user ID ${userID} from DB.`, { cards });
    let card: ICardEntry | undefined;

    if (cards.length > 0) {
      // find the latest card
      cards = _.sortBy(cards, ["timeStamp"]);
      ctx.logger.verbose("Cards sorted by timeStamp", { cards });
      card = cards.at(-1);
      ctx.logger.verbose("Latest card", { card });
    }

    if (!card) {
      throw SNSService.NO_CARD_FOUND;
    }

    ctx.logger.verbose("going to update card holder profile shipping address for card", {
      card: results.card,
    });

    const canonical: IAddress = Service.getCanonicalShippingAddress(orgName, shippingAddress);
    ctx.logger.verbose("updated shipping address", { canonical });

    try {
      await Service.updateCardProfileShippingAddress(ctx, {
        card,
        stakeholderID,
        shippingAddress: canonical,
      });
    } catch (err) {
      const error = CIDError.exposeErrorProperties(err);
      ctx.logger.error("update card profile shipping address error", { error });
      throw error;
    }
  }

  static async getAllUsersForOrg(ctx: IContext, orgID: string) {
    const request = Utils.getLambdaServiceRequest("users", 3, 0, "GET", "/v3.0/private", ctx);
    request.queryParams = { orgid: orgID };
    return await request.send();
  }

  /**
   * whenever user's defaultCostCenter is changed, all user's cards must be updated with new defaultCostCenterID
   * @param ctx
   * @param allDone
   */
  static async updateCardDefaultCostCenter(
    ctx: IContext,
    {
      userID,
      profile,
    }: {
      userID: string;
      profile?: IUserBase;
    },
  ): Promise<void> {
    ctx.logger.verbose(`user change event arrived for user ${userID}, updating cards`);
    let profileToUse = profile;
    // only get this once
    if (!profileToUse) {
      profileToUse = await Users.getByID_private(userID, ctx);
    }

    if (!profileToUse) {
      throw new Error(`User ${userID} not found`);
    }

    const defaultCostCenterID = profileToUse?.defaultCostCenter?.ID;

    const cards = await Service.getAllCardsForUser(userID, ctx);
    ctx.logger.verbose(`${cards.length} cards retrieved for user ID ${userID} from DB.`);

    // for every card not in a terminal state
    // don't update stolen or closed cards
    const activeCards =
      cards?.filter((card) => !SNSService.IsCardInTerminalState(card.statusCode)) ?? [];

    for (const activeCard of activeCards) {
      activeCard.defaultCostCenterID = defaultCostCenterID;
      await Service.updateCardDefaultCostCenter(activeCard, ctx);
    }
  }

  private static getCardStatus(ctx: IContext, card: ICardStatusElement): CardStatus {
    switch (card.status) {
      case "ACTIVE":
        return CardStatus.Open;
      case "LOST": // Just a guess for this one
        return CardStatus.Lost;
      case "STOLEN":
        return CardStatus.Stolen;
      case "BLOCKED":
        switch (Number.parseInt(card.cardBlockReasonCode)) {
          case 58: // FRAUD-OVERRIDE MODE
            return CardStatus.FraudBlocked;
          default:
            // 0: No Reason
            // 1: COMDATA INTERNAL - PAYEE OPT OUT
            return CardStatus.Inactive;
        }
      case "PERMANENT BLOCK":
        return CardStatus.Closed;
      case "FRAUD":
        return CardStatus.FraudBlocked;
      default:
        ctx.logger.warn(`unknown card statue ${card.status}`);
        return CardStatus.Inactive;
    }
  }
}
