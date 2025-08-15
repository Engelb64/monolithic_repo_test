import { type BadgeProps } from "@core/ui";
import { convertToDollars } from "@core/ui-legacy/utils";

import CardTemplatePhysical from "../../assets/imgs/card-physical-bg.svg";
import CardTemplateVirtual from "../../assets/imgs/card-virtual-bg.svg";
import CardTemplateVirtualOneTime from "../../assets/imgs/card-virtual-one-time-bg.svg";
import type { CardBehavior, CardStatus } from "../../common/types";
import { cardStatusCodesEnums } from "../../utils";

export const getCardBackgroundUrl = (isVirtual: boolean, cardBehavior?: CardBehavior): string => {
  if (!isVirtual) return CardTemplatePhysical;
  switch (cardBehavior) {
    case "singleTransaction": {
      return CardTemplateVirtualOneTime;
    }
    default: {
      return CardTemplateVirtual;
    }
  }
};

export const getCardTypeText = (isVirtual: boolean, cardBehavior?: CardBehavior): string => {
  if (!isVirtual) return "Physical card";
  if (cardBehavior === "singleTransaction") return "One-Time Virtual card";
  return "Virtual card";
};

export const getBadgeVariant = (
  status: CardStatus,
): Exclude<BadgeProps["variant"], null | undefined> => {
  switch (status) {
    case cardStatusCodesEnums.Closed:
    case cardStatusCodesEnums.Lost:
    case cardStatusCodesEnums.Stolen:
    case cardStatusCodesEnums.StolenCardNotCaptured:
    case cardStatusCodesEnums.LostCardNotCaptured:
    case cardStatusCodesEnums.FraudBlocked:
    case cardStatusCodesEnums.Inactive:
      return "error";
    case cardStatusCodesEnums.Open:
      return "success";
    case cardStatusCodesEnums.IssuedInactive:
      return "neutral";
    default:
      return "neutral";
  }
};

export const getStatusText = (status: CardStatus, isAdminLocked = false) => {
  switch (status) {
    case cardStatusCodesEnums.IssuedInactive:
      return "NOT ACTIVATED";
    case cardStatusCodesEnums.Open:
      return "ACTIVE";
    case cardStatusCodesEnums.Lost:
      return "LOST";
    case cardStatusCodesEnums.Stolen:
      return "STOLEN";
    case cardStatusCodesEnums.NoWithdrawals:
      return "NO WITHDRAWALS";
    case cardStatusCodesEnums.Closed:
      return "CLOSED";
    case cardStatusCodesEnums.LostCardNotCaptured:
      return "LOST CARD NOT CAPTURED";
    case cardStatusCodesEnums.StolenCardNotCaptured:
      return "STOLEN CARD NOT CAPTURED";
    case cardStatusCodesEnums.Inactive:
      return isAdminLocked ? "ADMIN LOCKED" : "LOCKED";
    case cardStatusCodesEnums.Reissued:
      return "REISSUED";
    case cardStatusCodesEnums.FraudBlocked:
      return "FRAUD BLOCKED";
    default:
      return "UNKNOWN";
  }
};

export const convertAmountToDollars = (amount: number, minimumFractionDigits = 2): string => {
  const amountInDollars = convertToDollars(amount);
  return new Intl.NumberFormat("en-US", {
    style: "decimal",
    minimumFractionDigits,
  }).format(amountInDollars);
};
