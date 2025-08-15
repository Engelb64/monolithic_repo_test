import Colors from "@core/ui-legacy/themes/colors";

import type { CardRequestStatus } from "../../common/types";
import { CARD_REQUEST_STATUS } from "../../utils/constants";
import CardPreview from "./index";
import type { CardRequestPreviewWrapperProps } from "./types";

const statusToText = (status: CardRequestStatus) => {
  switch (status) {
    case CARD_REQUEST_STATUS.IN_REVIEW:
      return "IN REVIEW";
    case CARD_REQUEST_STATUS.APPROVED:
      return "APPROVED";
    case CARD_REQUEST_STATUS.DENIED:
      return "DENIED";
    default:
      return "UNKNOWN";
  }
};

const statusToColor = (status: CardRequestStatus) => {
  switch (status) {
    case CARD_REQUEST_STATUS.IN_REVIEW:
      return Colors.dark_gray;
    case CARD_REQUEST_STATUS.APPROVED:
      return Colors.jade_green;
    case CARD_REQUEST_STATUS.DENIED:
    default:
      return Colors.danger_red;
  }
};

const statusToAmountDescription = (status: CardRequestStatus) => {
  switch (status) {
    case CARD_REQUEST_STATUS.IN_REVIEW:
      return "LIMIT";
    case CARD_REQUEST_STATUS.APPROVED:
    case CARD_REQUEST_STATUS.DENIED:
      return "AVAILABLE";
    default:
      return "UNKNOWN";
  }
};

const CardRequestPreviewWrapper = ({
  cardRequest,
  showAmountDecimals,
}: CardRequestPreviewWrapperProps) => {
  const { requestedFor, status, limit, cardFormat, firstName, lastName } = cardRequest;
  const { name } = requestedFor;

  const statusText = statusToText(status);
  const statusColor = statusToColor(status);
  const amountDescription = statusToAmountDescription(status);

  return (
    <CardPreview
      name={firstName ? `${firstName} ${lastName}` : name}
      cardBehavior="standard"
      statuses={[]}
      statusText={statusText}
      statusColor={statusColor}
      amountDescription={amountDescription}
      amount={limit}
      cardType={cardFormat}
      showAmountDecimals={showAmountDecimals}
    />
  );
};

export default CardRequestPreviewWrapper;
