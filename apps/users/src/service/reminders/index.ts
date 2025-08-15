import moment from "moment";

import {
  ApiResponse,
  type CardReissuanceManagement,
  type IContext,
  type IUser,
} from "@core/common";
import { ShippingPreference } from "@core/common/src/interfaces/CardReissuance";
import { getDBClient } from "@core/dynamodb";

import { CARD_REISSUANCE_MANAGEMENT_TABLE, UserUtilities } from "../utils";

export class Reminders {
  static async getCardReissuanceReminders({
    ctx,
    user,
    userHasPhysicalCards,
    virtualExpirationYYMM,
    virtualPreviousExpirationYYMM,
  }: {
    ctx: IContext;
    user: IUser;
    userHasPhysicalCards: boolean;
    virtualExpirationYYMM?: string;
    virtualPreviousExpirationYYMM?: string;
  }) {
    const reminders = {
      cardReissuance: {
        "ui-did-receive-card": false,
        "ui-new-expiration-detected": false,
        "ui-card-renewal-notification": false,
        "ui-approaching-new-expiration-spender": false,
        "ui-approaching-new-expiration-admin": false,
        "ui-set-shipping-preference-selection": false,
        "ui-set-shipping-preference-edit": false,
      },
    };

    const featureFlags = ctx.params?.featureFlags;
    if (!featureFlags) {
      throw ApiResponse.serverError("Feature flags not available");
    }

    const orgFlags = await featureFlags.getAllFlags({
      organization: { key: user.orgID },
      user: { key: user.ID },
    });

    const timeline = orgFlags["configure-card-reissuance-timeline"];

    if (!timeline) {
      return ApiResponse.serviceUnavailable("LaunchDarkly service is not available");
    }

    const isReissuanceEnabled = orgFlags["release-card-reissuance-backend"];

    if (!isReissuanceEnabled) {
      ctx.logger.verbose(`Card reissuance is disabled for org ${user.orgID}`);
      return ApiResponse.ok(reminders);
    }

    const db = getDBClient(ctx);
    const [cardReissuanceManagement] = await db.read<CardReissuanceManagement>(
      CARD_REISSUANCE_MANAGEMENT_TABLE,
      {
        key: { PK: `ORGID#${user.orgID}` },
      },
    );

    if (!cardReissuanceManagement) {
      ctx.logger.info(`Card reissuance management not found for org ${user.orgID}`);
      return ApiResponse.notFound("Card reissuance management entity is not found");
    }

    // The expirationYYMM on the VC is updated mid-reissuance cycle,
    // so the expirationYYMM on the VC and in org will differ until the reissuance cycle ends
    const cardReissuanceKeys = {
      "ui-did-receive-card": () => {
        const { isWithinTimeframe } = UserUtilities.getExpirationTimeline({
          expirationYYMM: cardReissuanceManagement.expirationYYMM,
          timeline,
          type: "ui-did-receive-card",
          cardVersion: "both",
        });

        return isWithinTimeframe && userHasPhysicalCards;
      },

      "ui-new-expiration-detected": () => {
        if (!virtualExpirationYYMM) return false;
        const { isWithinTimeframe } = UserUtilities.getExpirationTimeline({
          expirationYYMM: virtualExpirationYYMM,
          timeline,
          type: "ui-new-expiration-detected",
          cardVersion: "reissued",
          startDaysDefault: 90,
          endDaysDefault: 30,
          previousExpirationYYMM: virtualPreviousExpirationYYMM,
        });

        return isWithinTimeframe;
      },

      "ui-card-renewal-notification": () => {
        if (!virtualExpirationYYMM) return false;
        const { isWithinTimeframe } = UserUtilities.getExpirationTimeline({
          expirationYYMM: virtualExpirationYYMM,
          timeline,
          type: "ui-card-renewal-notification",
          cardVersion: "old",
          startDaysDefault: 90,
          endDaysDefault: 30,
          previousExpirationYYMM: virtualPreviousExpirationYYMM,
        });

        return isWithinTimeframe;
      },

      "ui-approaching-new-expiration-spender": () => {
        const { isWithinTimeframe, startDate } = UserUtilities.getExpirationTimeline({
          expirationYYMM: cardReissuanceManagement.expirationYYMM,
          timeline,
          type: "ui-approaching-new-expiration-spender",
        });

        if (
          isWithinTimeframe &&
          cardReissuanceManagement.shippingPreference?.preference ===
            ShippingPreference.individual_verified &&
          !user?.billingAddress?.isVerified &&
          !user?.billingAddress?.isChanged &&
          userHasPhysicalCards
        ) {
          return user?.createdAt ? moment(user?.createdAt).isBefore(startDate) : true;
        }

        return false;
      },

      "ui-approaching-new-expiration-admin": () => {
        const { isWithinTimeframe } = UserUtilities.getExpirationTimeline({
          expirationYYMM: cardReissuanceManagement.expirationYYMM,
          timeline,
          type: "ui-approaching-new-expiration-admin",
        });

        return isWithinTimeframe;
      },

      "ui-set-shipping-preference-selection": () => {
        const { isWithinTimeframe } = UserUtilities.getExpirationTimeline({
          expirationYYMM: cardReissuanceManagement.expirationYYMM,
          timeline,
          type: "ui-set-shipping-preference-selection",
        });

        if (isWithinTimeframe && !cardReissuanceManagement.shippingPreference) {
          return true;
        }

        return false;
      },

      "ui-set-shipping-preference-edit": () => {
        const { isWithinTimeframe } = UserUtilities.getExpirationTimeline({
          expirationYYMM: cardReissuanceManagement.expirationYYMM,
          timeline,
          type: "ui-set-shipping-preference-edit",
        });

        return isWithinTimeframe;
      },
    };

    Object.keys(cardReissuanceKeys).forEach((key) => {
      reminders.cardReissuance[key] = cardReissuanceKeys[key]();
    });

    return ApiResponse.ok(reminders);
  }
}
