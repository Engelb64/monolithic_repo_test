import { memo } from "react";
import moment from "moment-timezone";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Tag } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { styleConstructor } from "@core/ui-legacy/utils";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import { ExpenseStatuses } from "../../utils/expense";

export const TagStyled = sansProps(styled, {
  styling: true,
  textColor: true,
})(Tag)`
  font-size: 0.625rem !important;
  font-weight: 500 !important;
  ${({ styling }) => styling && styleConstructor(styling)};
  line-height: 14px !important;
  padding: 0.0625rem 0.5rem !important;
  border: none;
  border-radius: 0.625rem !important;
  color: ${({ textColor }) => textColor} !important;
  letter-spacing: 0 !important;
  margin-right: 0 !important;
  margin-bottom: 0 !important;
  text-transform: uppercase;
`;

const ExpenseDetailsStatus = (props) => {
  const {
    data: { approvedDateTime, isTransactionSettled, status, sentBackDateTime, rejectedDateTime },
    viewName,
    isCardExpense,
    ...otherProps
  } = props;

  const getTextColorV2 = (text) => {
    const displayText = text.toLowerCase();
    if (!text) return null;
    if (displayText.includes("approved")) {
      return Colors.success_green;
    }
    if (displayText.includes("sent")) {
      return Colors.danger_red;
    }
    if (displayText.includes("denied")) {
      return Colors.danger_red;
    }
    return Colors.monumental;
  };

  const getTextV2 = () => {
    let text = "";
    const statusCode = status;

    switch (true) {
      // spender has presubmitted an unsettled card expense
      case statusCode === ExpenseStatuses.Submitted && !isTransactionSettled:
      case statusCode === ExpenseStatuses.ReadyToSubmit && !isTransactionSettled:
      case statusCode === ExpenseStatuses.PendingSettlement:
        text = "Pending Transaction";
        break;
      // archived expenses will show approved/denied date instead of "Archived"
      case statusCode === ExpenseStatuses.Approved || !!approvedDateTime:
        text = `Approved on ${moment(approvedDateTime).format("MM/DD/YYYY")}`;
        break;
      case statusCode === ExpenseStatuses.Rejected || !!rejectedDateTime:
        text = `Denied on ${moment(rejectedDateTime).format("MM/DD/YYYY")}`;
        break;
      case !!sentBackDateTime:
        text = `Sent back on ${moment(sentBackDateTime).format("MM/DD/YYYY")}`;
        break;
      case statusCode === ExpenseStatuses.Unsubmitted:
      case statusCode === ExpenseStatuses.ReadyToSubmit && isTransactionSettled:
        text = "Unsubmitted";
        break;
      case statusCode === ExpenseStatuses.Submitted:
        text = "In Review";
        break;

      default:
        break;
    }
    return text;
  };

  const text = getTextV2();
  return (
    <TagStyled {...otherProps} color={Colors.lunar_gray} textColor={getTextColorV2(text)}>
      {text}
    </TagStyled>
  );
};

ExpenseDetailsStatus.propTypes = {
  data: PropTypes.object,
  status: PropTypes.string,
  viewName: PropTypes.string,
  rejectedDateTime: PropTypes.string,
  approvedDateTime: PropTypes.string,
  isCardExpense: PropTypes.bool,
};

export default memo(ExpenseDetailsStatus);
