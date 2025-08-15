import type { ICard, ICardProgramInstance } from "@core/cards-sdk";
import { Organizations, Users, type IOrganization } from "@core/center-sdk";
import type { IContext, IUser } from "@core/common";
import { getDBClient } from "@core/dynamodb";
import { ProcessorProxyClientFactory, type ComdataSOAP } from "@core/processor-client";

import type { CardsSyncRequest, ComdataCardStatus } from "./types";

const organizations = async function* (
  organizationsToProcess: CardsSyncRequest["orgs"],
  ctx: IContext,
): AsyncGenerator<IOrganization, void> {
  if (organizationsToProcess === "all") {
    const limit = 100;
    let skip = 0;

    do {
      try {
        const organizationsPage = (await Organizations.getOrganizationsPrivate(ctx, {
          limit,
          skip,
        })) as IOrganization[];

        for (const organization of organizationsPage) {
          yield organization;
        }

        skip += limit;
      } catch (err) {
        // @ts-expect-error TS18046
        if (err.statusCode === 404) {
          break;
        }

        throw err;
      }
    } while (true);
  } else {
    for (const orgID of organizationsToProcess) {
      yield await Organizations.getOrganization(orgID, ctx);
    }
  }
};
const userByIDs = async function (
  userIDs: string[],
  ctx: IContext,
  orgID: string,
): Promise<IUser[] | undefined> {
  return await Users.getBatchUsers_private(ctx, { userIDs, orgID });
};

const centerCards = async (ctx: IContext, cardProgram: ICardProgramInstance): Promise<ICard[]> => {
  const dbClient = getDBClient(ctx);

  return dbClient.read<ICard>("Cards", {
    indexName: "cardProgramInstanceID-index",
    key: {
      cardProgramInstanceID: cardProgram.ID,
    },
  });
};

const comdataCardDetails = (
  ctx: IContext,
  cardProgram: ICardProgramInstance,
  cardReferenceID: string,
): Promise<ComdataSOAP.IInquireCardV02Output> => {
  return ProcessorProxyClientFactory.getInstance(cardProgram.comdataID).getRawProfileWithID(
    ctx,
    cardReferenceID,
    "T",
  );
};

const comdataCardListing = async function* (
  ctx: IContext,
  cardProgram: ICardProgramInstance,
  cardStatuses: CardsSyncRequest["cardStatuses"],
): AsyncGenerator<ComdataSOAP.ICardListingV02OutputCard[], void> {
  if (cardStatuses === "all") {
    yield* comdataCardListingByStatus(ctx, cardProgram);
  } else {
    for (const cardStatus of cardStatuses) {
      yield* comdataCardListingByStatus(ctx, cardProgram, cardStatus);
    }
  }
};

const comdataCardListingByStatus = async function* (
  ctx: IContext,
  cardProgram: ICardProgramInstance,
  status?: ComdataCardStatus,
): AsyncGenerator<ComdataSOAP.ICardListingV02OutputCard[], void> {
  if (!cardProgram.comdataID) {
    ctx.logger.warn(`Card program ${cardProgram.ID} does not have a Comdata ID`);

    yield [];
    return;
  }

  const client = ProcessorProxyClientFactory.getInstance(cardProgram.comdataID);

  let currentPage = 1;
  let totalPages = 1;

  do {
    const output = await client.getCardListing(ctx, {
      accountCode: cardProgram.comdataID.accountCode,
      customerId: cardProgram.comdataID.customerID,
      maskCardFlag: "Y",
      maxRows: 100,
      pageNumber: currentPage,
      status,
    });

    if (!output) {
      return;
    }

    yield output.records.card;

    totalPages = output.pageCount;
    currentPage++;
  } while (currentPage <= totalPages);
};

export default {
  organizations,
  centerCards,
  comdataCardDetails,
  comdataCardListing,
  userByIDs,
};
