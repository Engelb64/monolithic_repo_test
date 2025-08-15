import _ from "lodash";

import { extract } from "@core/cache-injector";
import {
  CardApprovalRequestStatus,
  type ICardApprovalRequest,
  type ICardInfo,
} from "@core/cards-sdk";
import { CIDError, type IContext, type IUser } from "@core/common";

import { API } from "../api";
import { writeUserEvent } from "../EventStore";
import {
  MongoCardApprovalRequests,
  type CardApprovalRequestChanges,
} from "../MongoCardApprovalRequests";
import { CardRequestHandlingError, type CardRequest } from "./types";

export class Handlers {
  public static async handleGetAll(
    statuses: CardApprovalRequestStatus[],
    ctx: IContext,
  ): Promise<CardRequest[]> {
    const cardRequests = await MongoCardApprovalRequests.getCardApprovalRequestsByStatuses(
      ctx,
      ctx.user.orgID,
      statuses,
    );

    return await Handlers.mapCardRequests(ctx, cardRequests);
  }

  public static async handleGetByID(cardRequestID: string, ctx: IContext): Promise<CardRequest> {
    const cardRequest = await MongoCardApprovalRequests.getCardApprovalRequestByID(
      ctx,
      ctx.user.orgID,
      cardRequestID,
    );
    if (_.isNil(cardRequest)) {
      // @ts-expect-error TS2345
      throw new CardRequestHandlingError("Card request not found", 404, {
        cardRequestID,
      });
    }

    return await Handlers.mapCardRequest(ctx, cardRequest);
  }

  public static async handleApprove(
    cardRequestID: string,
    ctx: IContext,
    cardInfo?: Partial<ICardInfo>,
  ): Promise<CardRequest> {
    const cardRequest = await Handlers.checkProcessingReadiness(cardRequestID, ctx);
    const baseChanges = {
      status: CardApprovalRequestStatus.Approved,
      processedAt: new Date(),
    };

    const changes: CardApprovalRequestChanges = _.isNil(cardInfo?.limit)
      ? baseChanges
      : {
          ...baseChanges,
          cardInfo: { ...cardRequest.cardInfo, ...cardInfo },
        };

    await MongoCardApprovalRequests.updateCardApprovalRequest(ctx, {
      orgID: ctx.user.orgID,
      requestID: cardRequestID,
      changes,
    });

    const updatedCardRequest = await MongoCardApprovalRequests.getCardApprovalRequestByID(
      ctx,
      ctx.user.orgID,
      cardRequestID,
    );

    try {
      const requestedCard = await API._requestCard(
        updatedCardRequest.cardInfo,
        ctx.user.orgID,
        ctx,
      );

      // Note that we do not return an error here e.g. if the card program does not exist
      // we receive a 400 statusCode. This can make things more difficult to test.
      if (
        requestedCard?.statusCode &&
        requestedCard.statusCode >= 200 &&
        requestedCard.statusCode < 300
      ) {
        ctx.logger.verbose("Successfully requested card after approval", {
          statusCode: requestedCard?.statusCode,
        });
      } else {
        ctx.logger.error("Failed to request card after approval", {
          response: requestedCard,
        });
        // This has been living in production not-throwing the error for many years,
        // so until we figure out a better solution for that ... at least don't let
        // unit tests get by with passing in bad data.
        if (ctx.params?.IsUnitTest) {
          throw new CIDError("Failed to request card", { cause: requestedCard });
        }
      }
    } catch (err) {
      ctx.logger.error("Failed to request card after approval. Resetting card request", {
        error: err,
      });

      await MongoCardApprovalRequests.updateCardApprovalRequest(ctx, {
        orgID: ctx.user.orgID,
        requestID: cardRequestID,
        changes: {
          status: CardApprovalRequestStatus.InReview,
          // @ts-expect-error TS2322
          processedAt: null,
        },
      });

      throw err;
    }

    await Handlers.clearCardOrderingStatus(ctx, updatedCardRequest.cardInfo.userID);

    return await Handlers.mapCardRequest(ctx, updatedCardRequest);
  }

  public static async handleDeny(cardRequestID: string, ctx: IContext): Promise<CardRequest> {
    await Handlers.checkProcessingReadiness(cardRequestID, ctx);
    await MongoCardApprovalRequests.updateCardApprovalRequest(ctx, {
      orgID: ctx.user.orgID,
      requestID: cardRequestID,
      changes: {
        status: CardApprovalRequestStatus.Denied,
        processedAt: new Date(),
      },
    });

    const updatedCardRequest = await MongoCardApprovalRequests.getCardApprovalRequestByID(
      ctx,
      ctx.user.orgID,
      cardRequestID,
    );

    await Handlers.clearCardOrderingStatus(ctx, updatedCardRequest.cardInfo.userID);

    return await Handlers.mapCardRequest(ctx, updatedCardRequest);
  }

  public static async search(
    requestedForIDs: string[],
    statuses: CardApprovalRequestStatus[],
    ctx: IContext,
  ): Promise<CardRequest[]> {
    const cardRequests = await MongoCardApprovalRequests.searchCardApprovalRequests(ctx, {
      orgID: ctx.user.orgID,
      requestedForIDs,
      statuses,
    });

    return await Handlers.mapCardRequests(ctx, cardRequests);
  }

  public static async handleUpdate(
    cardRequestID: string,
    ctx: IContext,
    cardApprovalRequest: Partial<ICardApprovalRequest>,
  ): Promise<CardRequest> {
    await Handlers.checkProcessingReadiness(cardRequestID, ctx);
    await MongoCardApprovalRequests.updateCardApprovalRequest(ctx, {
      orgID: ctx.user.orgID,
      requestID: cardRequestID,
      changes: cardApprovalRequest,
    });
    const updatedCardRequest = await MongoCardApprovalRequests.getCardApprovalRequestByID(
      ctx,
      ctx.user.orgID,
      cardRequestID,
    );
    return await Handlers.mapCardRequest(ctx, updatedCardRequest);
  }

  public static async handleDelete(cardRequestID: string, ctx: IContext): Promise<void> {
    await Handlers.checkProcessingReadiness(cardRequestID, ctx);
    await MongoCardApprovalRequests.deleteCardApprovalRequest(ctx, ctx.user.orgID, cardRequestID);
  }

  private static async checkProcessingReadiness(
    cardRequestID: string,
    ctx: IContext,
  ): Promise<ICardApprovalRequest> {
    const cardRequest = await MongoCardApprovalRequests.getCardApprovalRequestByID(
      ctx,
      ctx.user.orgID,
      cardRequestID,
    );
    if (_.isNil(cardRequest)) {
      // @ts-expect-error TS2345
      throw new CardRequestHandlingError("Card request not found", 404, {
        cardRequestID,
      });
    }

    if (cardRequest.status !== CardApprovalRequestStatus.InReview) {
      // @ts-expect-error TS2345
      throw new CardRequestHandlingError("Card request has already been processed", 400, {
        cardRequestID,
        processedAt: cardRequest.processedAt,
      });
    }

    return cardRequest;
  }

  private static async mapCardRequests(
    ctx: IContext,
    cardRequests: ICardApprovalRequest[],
  ): Promise<CardRequest[]> {
    const mappedCardRequests: CardRequest[] = [];

    for (const cardRequest of cardRequests) {
      const mappedCardRequest = await Handlers.mapCardRequest(ctx, cardRequest);

      mappedCardRequests.push(mappedCardRequest);
    }

    return mappedCardRequests;
  }

  private static async mapCardRequest(
    ctx: IContext,
    cardRequest: ICardApprovalRequest,
  ): Promise<CardRequest> {
    const requestorID = cardRequest.requestor;
    const requestedForID = cardRequest.cardInfo.userID;
    const requestor = await Handlers.getUserByID(ctx, requestorID);
    const requestedFor = await Handlers.getUserByID(ctx, requestedForID);
    return {
      ID: cardRequest.ID,
      status: cardRequest.status,
      limit: cardRequest.cardInfo.limit,
      // @ts-expect-error TS2322
      firstName: cardRequest.cardInfo.firstName,
      // @ts-expect-error TS2322
      lastName: cardRequest.cardInfo.lastName,
      // @ts-expect-error TS2322
      cardBehavior: cardRequest.cardInfo.cardBehavior,
      // @ts-expect-error TS2322
      cardFormat: cardRequest.cardInfo.cardFormat,
      requestedDateTime: cardRequest.requestedDateTime?.toISOString(),
      requestor: {
        ID: requestorID,
        name: requestor ? `${requestor.firstName} ${requestor.lastName}` : "Unknown User",
        avatarBackgroundColor: requestor?.avatarBackgroundColor,
      },
      requestedFor: {
        ID: requestedForID,
        name: requestedFor ? `${requestedFor.firstName} ${requestedFor.lastName}` : "Unknown User",
        avatarBackgroundColor: requestedFor?.avatarBackgroundColor,
      },
      processedAt: cardRequest.processedAt?.toISOString(),
      shippingAddress: cardRequest.cardInfo.address,
      shippingMethod: cardRequest.cardInfo.shippingMethod,
      isGuest: true,
      purpose: cardRequest.purpose,
    };
  }

  private static getUserByID(ctx: IContext, ID: string): Promise<IUser> {
    return extract(
      "users",
      ["ID", "firstName", "lastName", "avatarBackgroundColor"],
      ctx.user.orgID,
      ID,
      ctx,
    );
  }

  private static async clearCardOrderingStatus(ctx: IContext, userID: string) {
    const event = {
      ID: userID,
      cardOrdering: null,
    };

    await writeUserEvent(ctx, {
      eventType: "cardOrderingStatus",
      orgID: ctx.user.orgID,
      data: event,
      skipEvent: false,
    });
  }
}
