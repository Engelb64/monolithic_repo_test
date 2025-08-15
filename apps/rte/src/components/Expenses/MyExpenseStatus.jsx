import { memo } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import Colors from "@core/ui-legacy/themes/colors";

import { ExpenseStatuses } from "../../utils/expense";

const {
  PendingSettlement,
  Unsubmitted,
  ReadyToSubmit,
  Submitted,
  Approved,
  ReadyToPost,
  Rejected,
} = ExpenseStatuses;

const getStatusStyle = (statusCode) => {
  const styles = {
    [`${PendingSettlement}-background-color`]: "transparent",
    [`${PendingSettlement}-border`]: `1px solid ${Colors.monumental}`,
    [`${PendingSettlement}-color`]: Colors.monumental,
    [`${PendingSettlement}-font-size`]: `0.5rem`,
    [`${PendingSettlement}-font-weight`]: 500,
    [`${PendingSettlement}-padding`]: "0.25rem 0.375rem",

    [`${Unsubmitted}-background-color`]: "transparent",
    [`${Unsubmitted}-border`]: `1px solid ${Colors.success_green}`,
    [`${Unsubmitted}-color`]: Colors.success_green,
    [`${Unsubmitted}-font-weight`]: 700,
    [`${Unsubmitted}-padding`]: "0.25rem 0.375rem",

    [`${ReadyToSubmit}-background-color`]: Colors.success_green,
    [`${ReadyToSubmit}-border`]: `1px solid ${Colors.success_green}`,
    [`${ReadyToSubmit}-color`]: Colors.white,
    [`${ReadyToSubmit}-font-weight`]: 700,
    [`${ReadyToSubmit}-padding`]: "0.25rem 0.375rem",

    [`${Submitted}-background-color`]: "transparent",
    [`${Submitted}-border`]: `1px solid ${Colors.link_blue}`,
    [`${Submitted}-color`]: Colors.link_blue,
    [`${Submitted}-font-weight`]: 700,
    [`${Submitted}-padding`]: "0.25rem 0.375rem",

    [`${Approved}-background-color`]: Colors.link_blue,
    [`${Approved}-border`]: `1px solid ${Colors.link_blue}`,
    [`${Approved}-color`]: Colors.white,
    [`${Approved}-font-weight`]: 700,
    [`${Approved}-padding`]: "0.25rem 0.375rem",

    [`${ReadyToPost}-background-color`]: "transparent",
    [`${ReadyToPost}-border`]: `1px solid ${Colors.link_blue}`,
    [`${ReadyToPost}-color`]: Colors.link_blue,
    [`${ReadyToPost}-font-weight`]: 700,
    [`${ReadyToPost}-padding`]: "0.25rem 0.375rem",

    [`${Rejected}-background-color`]: Colors.danger_red,
    [`${Rejected}-border`]: `1px solid ${Colors.danger_red}`,
    [`${Rejected}-color`]: Colors.white,
    [`${Rejected}-font-weight`]: 700,
    [`${Rejected}-padding`]: "0.25rem 0.375rem",
  };

  return styles[statusCode];
};

const Wrapper = styled.div`
  font-size: 0.5rem;
  letter-spacing: 0;
  display: inline-block;
  padding: ${({ statusCode }) => getStatusStyle(`${statusCode}-padding`)};
  border-radius: 4px;
  border: ${({ statusCode }) => getStatusStyle(`${statusCode}-border`)};
  background-color: ${({ statusCode }) => getStatusStyle(`${statusCode}-background-color`)};
  color: ${({ statusCode }) => getStatusStyle(`${statusCode}-color`)};
`;

const MyExpenseStatus = (props) => {
  const { status, requiresAttention, ...otherProps } = props;

  const getText = (statusCode) => {
    let text = "";
    switch (statusCode) {
      case Unsubmitted:
        text = "NEEDS REVIEW";
        break;
      case PendingSettlement:
        text = "PENDING TRANSACTION";
        break;
      case ReadyToSubmit:
        text = "READY TO SUBMIT";
        break;
      case Submitted:
        text = "PENDING APPROVAL";
        break;
      case Approved:
        text = "APPROVED";
        break;
      case ReadyToPost:
        text = "ARCHIVED";
        break;
      case Rejected:
        text = "DENIED";
        break;
      default:
        break;
    }
    return text;
  };

  return (
    <Wrapper {...otherProps} statusCode={status}>
      {getText(status)}
    </Wrapper>
  );
};

MyExpenseStatus.propTypes = {
  authUser: PropTypes.object,
  status: PropTypes.string,
  requiresAttention: PropTypes.bool,
};

export default memo(MyExpenseStatus);
