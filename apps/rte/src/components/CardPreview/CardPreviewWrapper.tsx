import { useMemo } from "react";

import Colors from "@core/ui-legacy/themes/colors";

import type { CardStatus } from "../../common/types";
import { cardStatusCodesEnums, getExpiresAt } from "../../utils";
import CardPreview from "./index";
import type { CardPreviewWrapperProps, SecurityInfo } from "./types";

const statusToText = (status: CardStatus) => {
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
      return "LOCKED";
    case cardStatusCodesEnums.Reissued:
      return "REISSUED";
    case cardStatusCodesEnums.FraudBlocked:
      return "FRAUD BLOCKED";
    default:
      return "UNKNOWN";
  }
};

const statusToColor = (status: CardStatus) => {
  switch (status) {
    case cardStatusCodesEnums.Closed:
    case cardStatusCodesEnums.Lost:
    case cardStatusCodesEnums.Stolen:
    case cardStatusCodesEnums.StolenCardNotCaptured:
    case cardStatusCodesEnums.LostCardNotCaptured:
    case cardStatusCodesEnums.FraudBlocked:
    case cardStatusCodesEnums.Inactive:
      return Colors.danger_red;
    case cardStatusCodesEnums.Open:
      return Colors.jade_green;
    case cardStatusCodesEnums.IssuedInactive:
    default:
      return Colors.dark_gray;
  }
};

const CardPreviewWrapper = ({
  card,
  fullName,
  amountKind = "limit",
  securityInfo,
  showStatus,
  amountDescription = "AVAILABLE",
  showAmountDecimals,
}: CardPreviewWrapperProps) => {
  const {
    isPendingClose,
    isProvisioning,
    cardBehavior,
    cardFormat,
    balance = 0,
    limit,
    statusCode,
    isAdminLocked,
    isActive,
    last4,
  } = card;

  let statusText = "";
  let statusColor = "";

  if (statusCode) {
    statusText = statusToText(statusCode);
    statusColor = statusToColor(statusCode);
  }

  const statuses = useMemo(() => {
    if (!statusCode) return [];
    const values = [statusCode];
    if (statusCode === cardStatusCodesEnums.Inactive && isActive === false) {
      values.push(cardStatusCodesEnums.IssuedInactive as CardStatus);
    }
    return values;
  }, [isActive, statusCode]);

  const preparedSecurityInfo = useMemo<SecurityInfo | undefined>(() => {
    if (!securityInfo) {
      return undefined;
    }

    const cardExpiration = getExpiresAt(card.expirationYYMM);
    if (!cardExpiration) {
      return undefined;
    }

    return {
      ...securityInfo,
      cardExpiration,
    };
  }, [card.expirationYYMM, securityInfo]);

  return (
    <CardPreview
      name={fullName}
      isPendingClose={isPendingClose}
      cardBehavior={cardBehavior ?? "standard"}
      statusText={statusCode ? statusText : ""}
      statusColor={statusCode ? statusColor : ""}
      amountDescription={amountDescription}
      amount={amountKind === "limit" ? limit : balance}
      cardType={cardFormat}
      securityInfo={preparedSecurityInfo}
      showStatus={showStatus}
      showAmountDecimals={showAmountDecimals}
      statuses={statuses}
      loading={isProvisioning}
      last4={last4}
      isAdminLocked={isAdminLocked}
    />
  );
};

export default CardPreviewWrapper;
