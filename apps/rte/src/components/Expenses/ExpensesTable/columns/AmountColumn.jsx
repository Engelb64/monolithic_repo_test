import { memo } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { KPI } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";

import { ExpenseStatuses } from "../../../../utils/expense";
import ExpenseStatus from "../../ExpenseStatus";

const KPIWrapper = styled.div`
  width: 100%;
`;

export const AmountColumn = memo(
  ({
    amount,
    currencyCode,
    expenseStatus,
    isTransactionSettled,
    viewName,
    rejectedDateTime,
    approvedDateTime,
    isOOP,
    isMileage,
  }) => (
    <KPIWrapper>
      <KPI>
        <KPI.Value
          value={amount}
          numberFormat={{ currencyCode }}
          styling={{
            fontSize: "1.125rem",
            fontWeight: 500,
            color:
              (expenseStatus === ExpenseStatuses.PendingSettlement || !isTransactionSettled) &&
              Colors.monumental,
          }}
        />
        <KPI.Label
          label={
            <ExpenseStatus
              status={isTransactionSettled ? expenseStatus : ExpenseStatuses.PendingSettlement}
              viewName={viewName}
              rejectedDateTime={rejectedDateTime}
              approvedDateTime={approvedDateTime}
              isCardExpense={!(isOOP || isMileage)}
            />
          }
        />
      </KPI>
    </KPIWrapper>
  ),
);

AmountColumn.propTypes = {
  amount: PropTypes.number,
  currencyCode: PropTypes.string,
  expenseStatus: PropTypes.string,
  isTransactionSettled: PropTypes.bool,
  viewName: PropTypes.string,
  rejectedDateTime: PropTypes.string,
  approvedDateTime: PropTypes.string,
  isOOP: PropTypes.bool,
  isMileage: PropTypes.bool,
};
