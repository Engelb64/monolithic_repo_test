import moment from "moment-timezone";
import PropTypes from "prop-types";

import Colors from "@core/ui-legacy/themes/colors";

import { CARD_REQUEST_STATUS } from "../../../utils/constants";
import { CARD_REQUEST_TABLE_MODE } from "../constants";
import ReviewActions from "./ReviewActions";
import { TagStyled } from "./styles";

const ActionColumn = ({ cardRequest, mode }) => {
  if (mode === CARD_REQUEST_TABLE_MODE.REVIEW) {
    return <ReviewActions {...{ cardRequest }} />;
  }

  const processedAt =
    cardRequest.processedAt && moment(cardRequest.processedAt).format("MM/DD/YYYY");

  if (cardRequest.status === CARD_REQUEST_STATUS.APPROVED && processedAt) {
    return (
      <TagStyled {...{ color: Colors.lunar_gray, textColor: Colors.success_green }}>
        Approved on {processedAt}
      </TagStyled>
    );
  }

  if (cardRequest.status === CARD_REQUEST_STATUS.DENIED && processedAt) {
    return (
      <TagStyled {...{ color: Colors.lunar_gray, textColor: Colors.danger_red }}>
        Denied on {processedAt}
      </TagStyled>
    );
  }

  return (
    <TagStyled {...{ color: Colors.lunar_gray, textColor: Colors.danger_red }}>
      Unknown status
    </TagStyled>
  );
};

ActionColumn.propTypes = {
  cardRequest: PropTypes.object,
  mode: PropTypes.oneOf(Object.values(CARD_REQUEST_TABLE_MODE)).isRequired,
};

export default ActionColumn;
