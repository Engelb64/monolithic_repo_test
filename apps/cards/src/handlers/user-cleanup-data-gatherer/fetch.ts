import { CardApprovalRequestStatus, CardStatus } from "@core/cards-sdk";
import type { IContext } from "@core/common";

import { MongoCardApprovalRequests } from "../../service/MongoCardApprovalRequests";
import { Service as CardsService } from "../../service/service";

export const getCardIDsToClose = async (ctx: IContext, userIDs: string[]): Promise<string[]> => {
  const cards = await CardsService.getCardsInOrg(ctx, ctx.user.orgID, {
    statuses: [
      CardStatus.Open,
      CardStatus.Inactive,
      CardStatus.IssuedInactive,
      CardStatus.FraudBlocked,
    ],
    idsFilter: { key: "cardholderID", values: new Set<string>(userIDs) },
  });

  return cards.map((card) => card.ID);
};

export const getCardRequestIDsToDelete = async (
  ctx: IContext,
  userIDs: string[],
): Promise<string[]> => {
  const cardRequests = await MongoCardApprovalRequests.searchCardApprovalRequests(ctx, {
    orgID: ctx.user.orgID,
    requestedForIDs: userIDs,
    statuses: [CardApprovalRequestStatus.InReview],
  });

  return cardRequests.map((cardRequest) => cardRequest.ID);
};
