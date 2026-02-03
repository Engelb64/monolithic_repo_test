import type { ICard } from "@core/cards-sdk";
import { ApiResponse, CIDError, RoleCode, type Api, type IContext } from "@core/common";

import AuthProviderUserManagementServiceFactory from "./authProviderUtils/userManagement";
import { UserUtilities } from "./utils";

type IRequest = Api.IRequest;
export default class DeleteUser {
  /*
   *Policies service expects this service will one day exist and will produce events whose data field contains a field called "ID"
   *which is the user's ID.
   *
   *data: {
   *ID: "id-of-the-deleted-user"
   *}
   *
   *Policy expects to hear about this event through an ARN that looks like:
   *"arn:aws:sns:${AWS::Region}:${AWS::AccountId}:eventbus-user-delete-${DBEnv}"
   */

  static async deleteUser(request: IRequest, ctx: IContext): Promise<ApiResponse> {
    try {
      const { pathParams, queryParams } = request;
      const userID = pathParams?.userID;
      if (!userID) {
        ctx.logger.error("DELETE requires userID");
        throw ApiResponse.invalidRequest("userID required to delete the user.");
      }

      let { orgID } = ctx.user;
      if (ctx.user.hasRole(RoleCode.CR)) {
        if (queryParams?.orgid) {
          orgID = queryParams.orgid;
        } else throw ApiResponse.invalidRequest("CR must provide the query param orgid.");
      }

      if (
        !ctx.callerHasAdminAccess() &&
        (ctx.user.hasRole(RoleCode.TM) || ctx.user.hasRole(RoleCode.travelArranger))
      ) {
        const canChange = await UserUtilities.hasUserTravelPermissionToChangeGuestTraveler(
          ctx.user,
          userID,
          ctx,
        );

        if (!canChange) {
          throw ApiResponse.forbidden("Authorized user can't deactivate employees");
        }
      }

      const response = await UserUtilities.getUserProjection(ctx, {
        orgID,
        userID,
      });

      const projection = response.user;
      if (!projection) throw ApiResponse.notFound();

      const opPermitted = await UserUtilities.editAllowedByConstraints(ctx, { user: projection });
      if (!opPermitted) {
        return ApiResponse.forbidden();
      }

      if (UserUtilities.isSupportUser(projection)) {
        throw ApiResponse.invalidRequest("Can not delete Support User");
      }

      if (!projection.loginID) {
        throw ApiResponse.invalidRequest("User loginID is required for deletion");
      }

      const authProviderUserManagement = await AuthProviderUserManagementServiceFactory.create(
        ctx,
        projection,
      );

      await authProviderUserManagement.disableUser({
        email: projection.loginID,
        orgID,
        orgUserID: userID,
      });

      await UserUtilities.addDeleteEvent(ctx, orgID, userID); // Handle user cards on deactivation (only if feature flag enabled)

      try {
        await DeleteUser.handleUserCardsOnDeactivation(userID, ctx);
      } catch (cardError) {
        ctx.logger.warn(`Card handling failed for user ${userID}`, {
          error: CIDError.exposeErrorProperties(cardError),
          userID,
          orgID,
        });
      }
    } catch (err) {
      ctx.logger.error("Failed to delete user.", { error: CIDError.exposeErrorProperties(err) });
      // Check if error has statusCode property
      if (err && typeof err === "object" && "statusCode" in err) {
        throw err;
      }
      throw ApiResponse.serverError(err);
    }

    // Return response with card processing info for dynamic frontend messaging
    // The existing card cleanup system will handle cards via events
    const response = ApiResponse.noContent();

    // Add header to indicate card processing will happen asynchronously
    // This allows the frontend to show appropriate messaging
    response.headers = {
      ...response.headers,
      "X-Card-Processing-Result": JSON.stringify({
        closedCount: 0,
        adminLockedCount: 0,
        processingMode: "async",
      }),
    };
    return response;
  } /**
   * Handle user cards when deactivating - only runs if feature flag enabled
   */

  private static async handleUserCardsOnDeactivation(userID: string, ctx: IContext): Promise<void> {
    // Check if feature flags are available
    const featureFlags = ctx.params?.featureFlags;
    if (!featureFlags) {
      ctx.logger.verbose(`Feature flags not available for user: ${userID}`);
      return;
    } // Feature flag for auto-closing cards on user deactivation

    let isAutoCloseCardsEnabled = false;
    try {
      const flagValue = await featureFlags.getFlagValue(
        {
          organization: { key: ctx.user.orgID || "" },
          user: { key: ctx.user.ID || "", email: ctx.user.emailAddress || "" },
        },
        "release-scheduled-card-closure",
      );
      isAutoCloseCardsEnabled = Boolean(flagValue);
    } catch (error) {
      ctx.logger.warn("Failed to get feature flag value for release-scheduled-card-closure", {
        error: CIDError.exposeErrorProperties(error),
      });
      isAutoCloseCardsEnabled = false;
    }

    if (!isAutoCloseCardsEnabled) {
      ctx.logger.verbose(`Auto-close cards feature flag disabled for user: ${userID}`);
      return;
    }

    ctx.logger.info(`Starting card handling for deactivated user: ${userID}`);

    try {
      const userCards = await DeleteUser.getUserActiveCards(userID, ctx);
      if (userCards.length === 0) {
        ctx.logger.verbose(`No active cards found for user: ${userID}`);
        return;
      }

      ctx.logger.info(`Found ${userCards.length} active cards for deactivated user: ${userID}`);

      for (const card of userCards) {
        await DeleteUser.processCardForDeactivatedUser(card, ctx);
      }

      ctx.logger.info(
        `Successfully processed ${userCards.length} cards for deactivated user: ${userID}`,
      );
    } catch (error) {
      ctx.logger.error(`Failed to handle cards for deactivated user: ${userID}`, {
        error: CIDError.exposeErrorProperties(error),
      });
      throw error;
    }
  } /**
   * Process individual card for deactivated user
   */

  private static async processCardForDeactivatedUser(card: ICard, ctx: IContext): Promise<void> {
    const cardRef = card.cardReferenceID;
    try {
      ctx.logger.verbose(`Attempting to close card: ${cardRef} for deactivated user`);
      await DeleteUser.closeCard(card, ctx);
      ctx.logger.info(`Successfully closed card: ${cardRef} for deactivated user`);
    } catch (error) {
      if (DeleteUser.isPendingAuthorizationError(error)) {
        ctx.logger.warn(`Card ${cardRef} has pending authorization, setting admin lock`, {
          error: CIDError.exposeErrorProperties(error),
        });
        await DeleteUser.setAdminLock(card, ctx);
        ctx.logger.info(`Card ${cardRef} set to admin locked due to pending authorization`);
      } else {
        ctx.logger.error(`Unexpected error closing card: ${cardRef}`, {
          error: CIDError.exposeErrorProperties(error),
        });
        throw error;
      }
    }
  } /**
   * Attempt to close card using existing service
   */

  private static async closeCard(card: ICard, ctx: IContext): Promise<void> {
    try {
      // Dynamic import to avoid circular dependencies
      const { Service: CardService } = await import("../../../cards/src/service/service");
      const { CardStatus } = await import("@core/cards-sdk");
      await CardService.setCardStatus(card, CardStatus.Closed, ctx);
    } catch (error) {
      ctx.logger.warn(`Failed to close card ${card.cardReferenceID}`, {
        error: CIDError.exposeErrorProperties(error),
      });
      throw error;
    }
  } /**
   * Mark card as Inactive and Admin Locked
   */

  private static async setAdminLock(card: ICard, ctx: IContext): Promise<void> {
    try {
      const { Service: CardService } = await import("../../../cards/src/service/service");
      const { CardStatus } = await import("@core/cards-sdk"); // Create a copy to avoid mutating the original card object
      const cardCopy = { ...card };
      cardCopy.statusCode = CardStatus.Inactive;
      cardCopy.lockInfo = { isAdminLocked: true };
      await CardService.persistCardStatus(cardCopy, ctx); // Write audit event
      try {
        const { writeCardEvent } = await import("../../../cards/src/service/EventStore");
        await writeCardEvent(ctx, {
          eventType: "updateCardStatus",
          orgID: card.orgID,
          data: {
            ...cardCopy,
            ID: card.ID || card.cardReferenceID,
            previousStatus: card.statusCode,
            reason: "User deactivation with pending authorization",
          },
        });
      } catch (eventError) {
        ctx.logger.warn("Failed to write card event for admin lock", {
          eventError: CIDError.exposeErrorProperties(eventError),
        });
      }
    } catch (error) {
      ctx.logger.warn(`Failed to set admin lock for card ${card.cardReferenceID}`, {
        error: CIDError.exposeErrorProperties(error),
      });
      throw error;
    }
  } /**
   * Check if error is due to pending authorization
   */

  private static isPendingAuthorizationError(error: unknown): boolean {
    const errorMessage =
      error && typeof error === "object" && "message" in error
        ? String((error as { message: unknown }).message)
        : String(error);
    const pendingAuthPatterns = [
      /outstanding auth cannot stop/i,
      /card has an outstanding auth cannot stop/i,
      /pending authorization/i,
      /authorization pending/i,
      /01215/i, // Corpay specific error code
    ];
    return pendingAuthPatterns.some((pattern) => pattern.test(errorMessage));
  } /**
   * Get active cards for a user
   */

  private static async getUserActiveCards(userID: string, ctx: IContext): Promise<ICard[]> {
    const { getDBClient } = await import("@core/dynamodb/src/dependencies");
    const { CARDS_TABLE_NAME } = await import("../../../cards/src/service/service");
    const { CardStatus } = await import("@core/cards-sdk");
    const dbClient = getDBClient(ctx);
    try {
      const cards = await dbClient.read(CARDS_TABLE_NAME, {
        indexName: "cardholderID-index",
        key: { cardholderID: userID },
        filter: {
          in: [
            { attr: "statusCode" },
            [
              CardStatus.Open,
              CardStatus.Inactive,
              CardStatus.IssuedInactive,
              CardStatus.FraudBlocked,
            ],
          ],
        },
      }); // Ensure we return an array of ICard objects
      return Array.isArray(cards) ? (cards as ICard[]) : [];
    } catch (error) {
      ctx.logger.error(`Failed to retrieve cards for user: ${userID}`, {
        error: CIDError.exposeErrorProperties(error),
      });

      throw error;
    }
  }
}
