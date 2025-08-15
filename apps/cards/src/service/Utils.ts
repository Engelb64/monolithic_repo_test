import { toLower } from "lodash";

import { CardBehavior, type TCardBehavior } from "@core/cards-sdk";
import type { IContext } from "@core/common";
import { i2cMsg, type ComdataSOAP } from "@core/processor-client";

export const DEFAULT_CARD_LIMIT = 500000;

export const getCardBalance = (card: ComdataSOAP.ICardListingV02OutputCard) => {
  return {
    accountCode: card.accountCode,
    cardholderID: getUserIDFromMisc(card),
    limit: i2cMsg.i2cAmountToPennies(card?.amountLimits?.cycleAmountLimit || "0"),
    balance: i2cMsg.i2cAmountToPennies(card?.amountLimits?.cycleAmountLimitAvailable || "0"),
    statusCode: card["statusCode"],
  };
};

const isValidMisc1 = (misc1?: string) => misc1 && misc1.split(":").length === 2;

export const getUserIDFromMisc = (data?: { misc1?: string; misc2?: string }): string => {
  // @ts-expect-error TS2322
  if (!data || !isValidMisc1(data.misc1) || !data.misc2) return null;
  return toLower(`${data.misc1?.split(":")[1]}${data.misc2}`);
};

export const isCardBelongEnv = (env: string, card: { misc1?: string }) => {
  if (!isValidMisc1(card.misc1)) return false;
  return toLower(card.misc1?.split(":")[0]) === toLower(env);
};

/**
 * Returns true if card or org supports advanced controls
 * Once turned on for the organization, the flag is not supposed to ever be reverted to "off"
 * but we don't want to risk data corruption on cards if someone accidentally does so.
 */
export const isAdvancedCardControlsEnabled = async (
  ctx: IContext,
  card?: {
    cardBehavior?: TCardBehavior;
  },
): Promise<boolean> => {
  return Boolean(
    card?.cardBehavior === CardBehavior.customCycle ||
      card?.cardBehavior === CardBehavior.singleTransaction ||
      (await ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: ctx.user.orgID },
          user: { key: ctx.user.ID, email: ctx.user.emailAddress },
        },
        "release-advanced-card-controls-and-templates",
      )),
  );
};
