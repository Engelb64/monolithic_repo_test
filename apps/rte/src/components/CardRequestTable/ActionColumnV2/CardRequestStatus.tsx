import moment from "moment-timezone";

import Colors from "@core/ui-legacy/themes/colors";

import { CARD_REQUEST_STATUS } from "../../../utils/constants";
import type { CardRequest } from "../../ReviewCardRequestModalV2/types";
import { CardRequestStatusContainer, FixedWidth, TagStyled } from "../ActionColumn/styles";

type CardRequestStatusProps = {
  cardRequest: CardRequest;
  mode: "REVIEW" | "HISTORY";
};

const CardRequestStatus = ({ cardRequest, mode }: CardRequestStatusProps) => {
  const renderContent = () => {
    const processedAt =
      cardRequest.processedAt && moment(cardRequest.processedAt).format("MM/DD/YYYY");

    if (cardRequest.status === CARD_REQUEST_STATUS.APPROVED && processedAt) {
      return (
        <TagStyled
          {...{
            color: Colors.lunar_gray,
            textColor: Colors.success_green,
            virtualMultiCardsEnabled: true,
          }}
        >
          Approved on {processedAt}
        </TagStyled>
      );
    }

    if (cardRequest.status === CARD_REQUEST_STATUS.DENIED && processedAt) {
      return (
        <TagStyled
          {...{
            color: Colors.lunar_gray,
            textColor: Colors.danger_red,
            virtualMultiCardsEnabled: true,
          }}
        >
          Denied on {processedAt}
        </TagStyled>
      );
    }

    return (
      <TagStyled
        {...{
          color: Colors.lunar_gray,
          textColor: Colors.danger_red,
          virtualMultiCardsEnabled: true,
        }}
      >
        Unknown status
      </TagStyled>
    );
  };

  return (
    <CardRequestStatusContainer {...{ mode }}>
      <FixedWidth>{renderContent()}</FixedWidth>
    </CardRequestStatusContainer>
  );
};

export default CardRequestStatus;
