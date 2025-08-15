import type { CardRequest } from "../../ReviewCardRequestModalV2/types";
import ReviewActions from "../ActionColumn/ReviewActions";
import { CARD_REQUEST_TABLE_MODE } from "../constants";
import CardRequestStatus from "./CardRequestStatus";

type ActionColumnV2Props = {
  cardRequest: CardRequest;
  mode: "REVIEW" | "HISTORY";
};

const ActionColumnV2 = ({ cardRequest, mode }: ActionColumnV2Props) => {
  if (mode === CARD_REQUEST_TABLE_MODE.REVIEW) {
    return <ReviewActions {...{ cardRequest, virtualMultiCardsEnabled: true, mode }} />;
  }

  return <CardRequestStatus {...{ cardRequest, mode }} />;
};

export default ActionColumnV2;
