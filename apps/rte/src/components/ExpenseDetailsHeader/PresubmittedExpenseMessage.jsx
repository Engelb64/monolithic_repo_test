import PropTypes from "prop-types";
import styled from "styled-components";

import { ExpenseStatuses } from "../../utils/expense";

const DivStyled = styled.div`
  height: 3.375rem;
  line-height: 1.5;
  margin-left: -5%;
  padding: 1rem 0 1rem 5%;
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
`;

const BoldStyled = styled.span`
  font-weight: 600;
`;

const SubTitleStyled = styled.span`
  font-weight: 300;
  font-size: 0.8rem;
  margin-top: -0.25rem;
`;

const PresubmittedExpenseMessage = ({ expenseStatus }) => (
  <DivStyled>
    <BoldStyled>This expense is pending settlement.</BoldStyled>{" "}
    <SubTitleStyled>
      {expenseStatus === ExpenseStatuses.Unsubmitted ||
      expenseStatus === ExpenseStatuses.PendingSettlement ||
      expenseStatus === ExpenseStatuses.ReadyToSubmit
        ? "The transaction must settle before this expense can be approved"
        : "It will move to In Review once the transaction settles."}
    </SubTitleStyled>
  </DivStyled>
);

PresubmittedExpenseMessage.propTypes = {
  expenseStatus: PropTypes.oneOf(Object.values(ExpenseStatuses)),
};

export default PresubmittedExpenseMessage;
