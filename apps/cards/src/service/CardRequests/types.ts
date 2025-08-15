import type {
  CardApprovalRequestStatus,
  CardFormat,
  ICardInfo,
  ShippingMethod,
  TCardBehavior,
} from "@core/cards-sdk";
import { CIDError } from "@core/common";

export type CardRequestUser = {
  ID: string;
  name: string;
  avatarBackgroundColor?: string;
};

export type CardRequest = InReviewCardRequest | ProcessedCardRequest;

export type BaseCardRequest = {
  ID: string;
  cardBehavior: TCardBehavior;
  cardFormat: CardFormat;
  firstName: string;
  isGuest: boolean;
  lastName: string;
  limit: number;
  requestedDateTime: string;
  requestedFor: CardRequestUser;
  requestor: CardRequestUser;
  shippingAddress: ICardInfo["address"];
  shippingMethod: ShippingMethod;
  status: CardApprovalRequestStatus;
  purpose?: string;
};

export type InReviewCardRequest = BaseCardRequest & {
  status: CardApprovalRequestStatus.InReview;
};

export type ProcessedCardRequest = BaseCardRequest & {
  processedAt: string;
  status: CardApprovalRequestStatus.Approved | CardApprovalRequestStatus.Denied;
};

export class CardRequestHandlingError extends CIDError {
  constructor(message, statusCode: number, details = undefined) {
    super(message, {
      cause: {
        statusCode,
      },
      details,
    });
  }
}
