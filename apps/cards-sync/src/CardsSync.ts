import moment from "moment";

import { CardFormat, CardStatus, type ICard, type ICardProgramInstance } from "@core/cards-sdk";
import { Card, type IOrganization, type ISendMailParams } from "@core/center-sdk";
import { CardReissuanceReminders, CIDError, Time, type IContext, type IUser } from "@core/common";
import { EventStoreBase, getDBClient, type IWriteItem } from "@core/dynamodb";
import { getCardStatus, i2cMsg, ProcessorProxyClientFactory } from "@core/processor-client";

import Fetch from "./Fetch";
import type {
  CardsSyncRequest,
  GetCenterCardStatusInput,
  GetWriteItemsInput,
  NotificationSeed,
  UpdateCenterCardInput,
} from "./types";

export const startCardsSync = async (ctx: IContext, request: CardsSyncRequest) => {
  try {
    ctx.logger.info("Starting to sync cards");

    for await (const organization of Fetch.organizations(request.orgs, ctx)) {
      await processOrganization(ctx, organization, request.cardStatuses);
    }
  } catch (err) {
    ctx.logger.error("Error syncing cards", err);
  } finally {
    ctx.logger.info("Finished syncing cards");
  }
};

const processOrganization = async (
  ctx: IContext,
  organization: IOrganization,
  cardStatuses: CardsSyncRequest["cardStatuses"],
): Promise<void> => {
  try {
    ctx.logger.info(`Processing organization ${organization.ID}`);

    for (const cardProgram of organization.cardPrograms) {
      await processCardProgram(ctx, cardProgram, cardStatuses);
    }
  } catch (err) {
    ctx.logger.error(`Error processing organization ${organization.ID}`, err);
  } finally {
    ctx.logger.info(`Finished processing organization ${organization.ID}`);
  }
};

const processCardProgram = async (
  ctx: IContext,
  cardProgram: ICardProgramInstance,
  cardStatuses: CardsSyncRequest["cardStatuses"],
): Promise<void> => {
  try {
    ctx.logger.info(`Processing card program ${cardProgram.ID}`);

    const centerCards = await Fetch.centerCards(ctx, cardProgram);
    ctx.logger.info(`Found ${centerCards.length} cards in Center`);

    if (centerCards.length === 0) {
      ctx.logger.info(`No cards in card program ${cardProgram.ID}`);

      return;
    }

    const centerCardsByCardReferenceID = Object.fromEntries(
      centerCards.map((card) => [card.cardReferenceID, card]),
    );

    for await (const comdataCards of Fetch.comdataCardListing(ctx, cardProgram, cardStatuses)) {
      const [writeItems, notificationsToSend] = await getWriteItems(ctx, {
        cardProgram,
        comdataCards,
        centerCardsByCardReferenceID,
      });

      await saveChangesToCenter(ctx, writeItems);
      if (notificationsToSend?.length) {
        await informUsersOfNewCardExpiration(ctx, notificationsToSend);
      }
    }
  } catch (err) {
    ctx.logger.error(`Error processing card program ${cardProgram.ID}`, err);
  } finally {
    ctx.logger.info(`Finished processing card program ${cardProgram.ID}`);
  }
};

const saveChangesToCenter = async (ctx: IContext, rawWriteItems: IWriteItem[][]) => {
  const dbClient = getDBClient(ctx);

  for (const batch of getWriteItemBatches(rawWriteItems)) {
    await dbClient.write(...batch);
  }
};

const getWriteItemBatches = (rawWriteItems: IWriteItem[][]) => {
  return rawWriteItems.reduce(
    (batches, writeItems) => {
      const lastBatch = batches.at(-1);
      if (lastBatch && lastBatch.length + writeItems.length <= 25) {
        lastBatch.push(...writeItems);
      } else {
        batches.push(writeItems);
      }

      return batches;
    },
    [[]] as IWriteItem[][],
  );
};

const getWriteItems = async (
  ctx: IContext,
  { cardProgram, comdataCards, centerCardsByCardReferenceID }: GetWriteItemsInput,
): Promise<[IWriteItem[][], NotificationSeed[]]> => {
  const result: IWriteItem[][] = [];
  const usersToInform = new Set<string>();
  const notificationsToSend: NotificationSeed[] = [];
  // All virtual cards for one organization have the same expiration date: one year after the first use of a virtual card in the organization.
  let allVirtualCardExpiration = "";

  for (const comdataCard of comdataCards) {
    const centerCard = centerCardsByCardReferenceID[comdataCard.cardToken];
    if (!centerCard) {
      continue;
    }

    if (comdataCard.cardToken.startsWith("423U3")) {
      ctx.logger.info(`The card expiration for card ${comdataCard.cardToken}`, {
        centerExpYYMM: centerCard.expirationYYMM,
        comdataExpYYMM: comdataCard.expirationYYMM,
      });
    }

    const isCardReissuanceEnabled = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: centerCard.orgID },
        user: { key: centerCard.cardholderID },
      },
      "release-card-reissuance-backend",
    );
    const shouldUpdateExpiryForEnabledOrgs =
      centerCard.cardFormat === CardFormat.virtual &&
      isCardReissuanceEnabled &&
      comdataCard.expirationYYMM !== centerCard.expirationYYMM &&
      Card.shouldUpdateCardExpiration(
        Number.parseInt(centerCard?.expirationYYMM ?? "0"),
        Number.parseInt(comdataCard.expirationYYMM),
        centerCard.cardFormat,
      );
    const shouldUpdateExpiryForDefaultOrgs =
      centerCard.cardFormat === CardFormat.virtual &&
      moment(comdataCard.expirationYYMM, "YYMM").subtract(1, "months").isBefore(moment());
    if (shouldUpdateExpiryForDefaultOrgs || shouldUpdateExpiryForEnabledOrgs) {
      try {
        if (!allVirtualCardExpiration) {
          const {
            cardDetails: { cardExpiration },
          } = await Fetch.comdataCardDetails(ctx, cardProgram, centerCard.cardReferenceID);
          ctx.logger.info(`Updated card expiration for card ${comdataCard.cardToken}`, {
            centerCardExpirationYYMM: centerCard.expirationYYMM,
            comdataExpirationYYMM: comdataCard.expirationYYMM,
            newExpirationYYMM: moment(cardExpiration).format("YYMM"),
          });
          allVirtualCardExpiration = moment(cardExpiration).format("YYMM");
        }

        comdataCard.expirationYYMM = allVirtualCardExpiration;
        if (isCardReissuanceEnabled) {
          notificationsToSend.push({
            userID: centerCard.cardholderID,
            cardID: centerCard.ID,
          });
          usersToInform.add(centerCard.cardholderID);
        }
      } catch (err) {
        ctx.logger.error(`Error updating card expiration for card ${comdataCard.cardToken}`, err);
      }
    }

    if (
      isCardReissuanceEnabled &&
      centerCard.cardFormat === CardFormat.physical &&
      comdataCard.expirationYYMM !== centerCard.expirationYYMM
    ) {
      try {
        await resetBillingAddressVerification(ctx, centerCard);
      } catch (err) {
        ctx.logger.error(
          `Error resetting billing address verification for card ${comdataCard.cardToken}`,
          err,
        );
      }
    }

    const updatedCard = await updateCenterCard(ctx, { cardProgram, comdataCard, centerCard });
    const cardRecord: IWriteItem = {
      tableName: "Cards",
      itemToPut: updatedCard,
    };

    if (centerCard.statusCode === updatedCard.statusCode) {
      result.push([cardRecord]);

      continue;
    }

    const statusEvent = getUpdateCardStatusEvent(updatedCard);
    const eventRecord: IWriteItem = {
      tableName: "EventStore",
      itemToPut: statusEvent,
    };

    result.push([cardRecord, eventRecord]);
  }

  return [result, notificationsToSend];
};

const informUsersOfNewCardExpiration = async (
  ctx: IContext,
  notificationSeed: NotificationSeed[],
) => {
  const userMapWithCards: Record<string, string[]> = {};
  for (const { userID, cardID } of notificationSeed) {
    if (!userMapWithCards[userID]) {
      userMapWithCards[userID] = [];
    }
    userMapWithCards[userID]!.push(cardID);
  }
  const usersToInform = new Set(notificationSeed.map((seed) => seed.userID));
  ctx.logger.info(`Informing ${usersToInform.size} users of card expiration`, { notificationSeed });
  const batchedUsers = [...usersToInform].reduce<string[][]>(
    (acc, item) => {
      const lastBatch = acc.at(-1);
      if (lastBatch && lastBatch.length + item.length <= 25) {
        lastBatch.push(...item);
      } else {
        acc.push([item]);
      }
      return acc;
    },
    [[]],
  );

  for (const batch of batchedUsers) {
    await informBatchedUsersOfNewCardExpiration(ctx, batch, userMapWithCards);
  }
};

const informBatchedUsersOfNewCardExpiration = async (
  ctx: IContext,
  usersToInform: string[],
  userMapWithCards: Record<string, string[]>,
) => {
  let usersWithEmails: IUser[] | undefined = [];
  try {
    usersWithEmails = await Fetch.userByIDs(usersToInform, ctx, ctx.user.orgID);
    if (!usersWithEmails) {
      ctx.logger.error("No users found");
    }
  } catch (err) {
    ctx.logger.error("Error informing users of card expiration", {
      error: CIDError.exposeErrorProperties(err),
    });
    throw err;
  }
  for (const user of usersWithEmails || []) {
    if (!user.emailAddress) {
      throw new Error(`User ${user.ID} has no email address`);
    }
    const emailContent: ISendMailParams = {
      emails: [user.emailAddress], // sending individually as we need firstName field
      // TODO: replace once https://github.com/touchstone-id/core/pull/2026 is merged
      template: CardReissuanceReminders.EMAIL_NEW_EXPIRATION_DETECTED_SPENDERS,
      fields: { emailSupport: "support@getcenter.com", userFirstName: user.firstName },
    };
    const notificationsContent = {
      receipient: user,
      content: {
        pushNotificationTitle: "Virtual cards have been renewed",
        pushNotificationBody:
          "Please update any subscriptions or accounts with the new CVV and expiry date.",
        meta: {
          cardID: "",
          userID: user.ID,
          orgID: user.orgID,
        },
        userID: user.ID,
        orgID: user.orgID,
      },
      userId: user.ID,
    };
    await ctx.params?.EmailProcessorQueueClient.send({ Message: emailContent as object });
    const userCards = userMapWithCards[user.ID];
    for (const cardID of userCards || []) {
      notificationsContent.content.meta.cardID = cardID;
      await ctx.params?.NotificationsProcessorQueueClient.send({
        Message: notificationsContent as object,
      });
    }
  }
};
const getUpdateCardStatusEvent = (updatedCard: ICard) => {
  return EventStoreBase.createEvent(
    "card",
    "updateCardStatus",
    updatedCard.ID,
    updatedCard.orgID,
    updatedCard,
  );
};

const updateCenterCard = async (
  ctx: IContext,
  { cardProgram, comdataCard, centerCard }: UpdateCenterCardInput,
): Promise<ICard> => {
  const rawBalance = comdataCard.amountLimits?.cycleAmountLimitAvailable.toString();
  const shouldUpdateExpiry = Card.shouldUpdateCardExpiration(
    Number(centerCard.expirationYYMM),
    Number(comdataCard.expirationYYMM),
    centerCard.cardFormat,
  );
  let cardItem = {
    ...centerCard,
    balance: rawBalance ? i2cMsg.i2cAmountToPennies(rawBalance) : undefined,
    balanceLastSyncedAt: Time.now(),
    statusCode: await getCenterCardStatus(ctx, { cardProgram, comdataCard, centerCard }),
    expirationYYMM: shouldUpdateExpiry ? comdataCard.expirationYYMM : centerCard.expirationYYMM,
  };

  if (
    !centerCard.previousExpirationYYMM ||
    centerCard.expirationYYMM !== comdataCard.expirationYYMM
  ) {
    cardItem = {
      ...cardItem,
      previousExpirationYYMM: centerCard.expirationYYMM,
    };
  }

  return cardItem;
};

const resetBillingAddressVerification = async (ctx: IContext, card: ICard) => {
  const operations = [
    {
      op: "replace",
      path: "/billingAddress/isChanged",
      value: false,
    },
    {
      op: "replace",
      path: "/billingAddress/isVerified",
      value: false,
    },
    {
      op: "replace",
      path: "/billingAddress/timestamp",
      value: new Date().toISOString(),
    },
  ];

  const event = EventStoreBase.createEvent("user", "patch", card.orgID, card.cardholderID, {
    ID: card.cardholderID,
    patch: operations,
  });

  const dbClient = getDBClient(ctx);

  await dbClient.write({
    tableName: "EventStore",
    itemToPut: event,
  });
};

const getCenterCardStatus = async (
  ctx: IContext,
  { cardProgram, comdataCard, centerCard }: GetCenterCardStatusInput,
): Promise<CardStatus> => {
  try {
    const allowNewLockingMechanism = await ctx.params?.featureFlags?.getFlagValue(
      {
        organization: { key: ctx.user.orgID },
        user: { key: ctx.user.ID },
      },
      "release-new-locking-mechanism",
    );

    let cardBlockReasonCode: string | undefined;
    let productAvailableFlag: string | undefined;

    if (allowNewLockingMechanism || comdataCard.cardStatus === "B") {
      // ICardListingV02OutputCard doesn't provide block reason code, so we have to fetch that from the card details
      const {
        cardDetails: { cardBlockReasonCode: code, employeeNumber },
      } = await Fetch.comdataCardDetails(ctx, cardProgram, centerCard.cardReferenceID);

      cardBlockReasonCode = code;

      if (allowNewLockingMechanism) {
        const client = ProcessorProxyClientFactory.getInstance(cardProgram.comdataID, {
          useNewLockingMechanism: allowNewLockingMechanism,
        });
        productAvailableFlag = await client.getProductAvailableFlag(ctx, employeeNumber);
      }
    }

    const newStatus = getCardStatus(comdataCard.cardStatus, {
      cardBlockReasonCode,
      productAvailableFlag,
    });

    if (centerCard.statusCode === CardStatus.IssuedInactive && newStatus === CardStatus.Inactive) {
      return CardStatus.IssuedInactive;
    }

    if (centerCard.statusCode === CardStatus.Closed && newStatus === CardStatus.FraudBlocked) {
      return CardStatus.Closed;
    }

    return newStatus;
  } catch (err) {
    ctx.logger.error(`Error getting card status for card ${comdataCard.cardToken}`, err);

    return centerCard.statusCode;
  }
};
