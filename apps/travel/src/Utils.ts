import { isEmpty } from "lodash";

import { CardStatus } from "@core/cards-sdk";
import { Card, Users } from "@core/center-sdk";
import { CIDError, DateTime, type IContext, type IUser, type IUserReference } from "@core/common";

import type { TNormalizedCard } from "./Types";

export async function extractUsersByTravelArranger(
  ctx: IContext,
  user: IUser,
): Promise<IUserReference[]> {
  const guestTravelerFeatureToggle = "web.ui.travel.guestTraveler";

  let travelArrangerOfUsers: IUserReference[] = [];

  if (!ctx.user.hasToggle(guestTravelerFeatureToggle)) {
    if (user.travelArrangerOf) {
      travelArrangerOfUsers = user.travelArrangerOf;
    }
  } else if (!isEmpty(user.travelArrangerOfInfo)) {
    ctx.logger.info(`User ${user.ID} has travelArrangerOfInfo. Extracting users from the data.`);
    try {
      const usersFromTravelArrangerOfInfo = await Users.getTravelArrangerUsers(ctx, {
        userID: user.ID,
      });
      ctx.logger.verbose(
        `Extracted ${usersFromTravelArrangerOfInfo.length} users from travelArrangerOfInfo for user ${user.ID}.`,
      );
      if (usersFromTravelArrangerOfInfo?.length) {
        ctx.logger.verbose(
          `Extracted ${usersFromTravelArrangerOfInfo.length} users from travelArrangerOfInfo for user ${user.ID}.`,
          usersFromTravelArrangerOfInfo,
        );
        travelArrangerOfUsers = usersFromTravelArrangerOfInfo;
      }
    } catch (error) {
      ctx.logger.error("Error extracting users from travelArrangerOfInfo", {
        userID: user.ID,
        error: CIDError.exposeErrorProperties(error),
      });
    }
  }

  return travelArrangerOfUsers;
}

export async function getNormalizedCardsForOrg(
  ctx: IContext,
  orgID: string,
): Promise<TNormalizedCard[]> {
  const cards: TNormalizedCard[] = [];
  let offset: string | undefined = undefined;
  do {
    const response = await Card.getCards(ctx, {
      orgID,
      limit: 500,
      statuses: [CardStatus.Open, CardStatus.Closed],
      offset,
      // 1 day should be enough, but let's cast a wide net just in case there's a hiccup somewhere.
      excludeClosedBefore: DateTime.now().minus({ days: -3 }).toISO(),
    });

    for (const card of response.items) {
      // safe to skip these if they can't have been used?
      if (card.isProvisioning) {
        continue;
      }

      // The type allows these to be optional but they really should exist
      if (!card.last4 || !card.expirationYYMM) {
        continue;
      }

      cards.push({
        ID: card.ID,
        cardFormat: card.cardFormat,
        cardholderFirstName: card.cardholder?.firstName || "",
        cardholderLastName: card.cardholder?.lastName || "",
        cardFirstName: card.firstName || "",
        cardLastName: card.lastName || "",
        cardholderID: card.cardholderID,
        last4: card.last4,
        statusCode: card.statusCode,
        expirationYYMM: card.expirationYYMM,
      });
    }
    offset = response.pagination?.offset ?? undefined;
  } while (offset);

  return cards;
}

/**
 * Normalize 14-digit-only airfare ticket numbers to strip off the last check digit and only use 13-digit number.
 * Airfare tickets that have letters in the ticket number are not affected.
 */
export function normalizeAirfareTicket(ticketNumber: string | undefined): string | undefined {
  if (ticketNumber && ticketNumber.length === 14 && /^\d+$/.test(ticketNumber)) {
    return ticketNumber.slice(0, -1);
  }
  return ticketNumber;
}
