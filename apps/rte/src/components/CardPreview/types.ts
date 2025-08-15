import type { CardBehavior, CardFormat, CardRequestStatus, CardStatus } from "../../common/types";

export type FormatCardNumberProps = {
  cardNumber: string;
};

export type CardNameWrapperProps = {
  hasVirtualMultiCardsFlag: boolean;
  name: string;
};

export type CardPreviewProps = {
  amount: number;
  amountDescription: string;
  cardBehavior: CardBehavior;
  cardType: CardFormat;
  name: string;
  statusColor: string;
  statusText: string;
  statuses: CardStatus[];
  isAdminLocked?: boolean;
  isPendingClose?: boolean;
  last4?: string;
  loading?: boolean;
  securityInfo?: SecurityInfo;
  showAmountDecimals?: boolean;
  showStatus?: boolean;
};

export type CardPreview = {
  cardFormat: CardFormat;
  isProvisioning: boolean;
  limit: number;
  ID?: string;
  balance?: number;
  cardBehavior?: CardBehavior;
  expirationYYMM?: string;
  isActive?: boolean;
  isAdminLocked?: boolean;
  isPendingClose?: boolean;
  last4?: string;
  limitDescriptionCard?: string;
  statusCode?: CardStatus;
};

export type CardRequest = {
  ID: string;
  cardFormat: CardFormat;
  limit: number;
  requestedFor: {
    ID: string;
    name: string;
  };
  requestor: {
    ID: string;
    name: string;
  };
  status: CardRequestStatus;
  cardBehavior?: CardBehavior;
  firstName?: string | null;
  lastName?: string | null;
  purpose?: string | null;
};

export type CardPreviewWrapperProps = {
  card: CardPreview;
  fullName: string;
  amountDescription?: string;
  amountKind?: "limit" | "balance";
  securityInfo?: Omit<SecurityInfo, "cardExpiration">;
  showAmountDecimals?: boolean;
  showStatus?: boolean;
};

export type CardRequestPreviewWrapperProps = {
  cardRequest: CardRequest;
  showAmountDecimals?: boolean;
};

export type SecurityInfo = {
  cardExpiration: string;
  securityCode: string;
  unmaskedCardNumber: string;
};
