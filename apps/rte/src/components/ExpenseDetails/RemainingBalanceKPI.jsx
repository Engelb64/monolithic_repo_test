import { useContext } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { FormattedNumber, Icon, KPI, OverlineLabel } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { sansProps } from "@core/ui-legacy/utils/styledSansProps";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import { ExpenseValidationErrors } from "../../utils/expense";

const RunningBalance = sansProps(styled, { forexEnabled: true })(KPI)`
	${({ forexEnabled }) => (forexEnabled ? "" : `margin-top: 1rem;`)}
  margin-right: 1.125rem;
`;

const RemainingBalanceKPI = ({
  splits,
  isForexTransaction,
  forexTotal,
  foreignCurrencyCode,
  remainingBalance,
  currencyCode,
}) => {
  const { SplitAmountAllocationsIncomplete, SplitOnlyOneSplitAdded, SplitsZeroAmount } =
    ExpenseValidationErrors;
  const errorMessages = [];
  const { form } = useContext(ExpenseDetailsContext);
  const splitsErrors = form.getFieldError("splits");

  if (splitsErrors?.includes(SplitAmountAllocationsIncomplete)) {
    errorMessages.push(
      <div key={SplitAmountAllocationsIncomplete}>
        <Icon type="exclamation-circle" />
        {" Remaining balance must be "}
        <FormattedNumber value={0} currencyCode={currencyCode} decimalPrecision={0} />
      </div>,
    );
  }
  if (splitsErrors?.includes(SplitOnlyOneSplitAdded)) {
    errorMessages.push(
      <div key={SplitOnlyOneSplitAdded}>
        <Icon type="exclamation-circle" />
        {" You can't submit an expense with only one split"}
      </div>,
    );
  }

  if (splitsErrors?.includes(SplitsZeroAmount)) {
    errorMessages.push(
      <div key={SplitsZeroAmount}>
        <Icon type="exclamation-circle" />
        Spender can't submit split expense with 0 amount
      </div>,
    );
  }

  const color = errorMessages.length ? Colors.danger_red : Colors.monumental;

  const forexRunningBalance = isForexTransaction
    ? forexTotal -
      splits.reduce((total, s) => total + (s.fields?.forex?.originatingCurrency?.amountRaw ?? 0), 0)
    : 0;

  let runningBalanceLabel;
  if (errorMessages.length) {
    runningBalanceLabel = errorMessages;
  } else if (isForexTransaction) {
    runningBalanceLabel = null;
  } else {
    runningBalanceLabel = "Remaining balance";
  }

  if (isForexTransaction) {
    return (
      <OverlineLabel
        label="Remaining balance"
        styleLabel={{
          fontSize: "0.75rem",
          display: "block",
          textAlign: "right",
          marginRight: "1.25rem",
          color,
        }}
        text={
          <RunningBalance forexEnabled>
            <KPI.Value
              value={remainingBalance}
              numberFormat={{ currencyCode }}
              styling={{
                color,
                fontSize: "1.125rem",
                fontWeight: 600,
                textAlign: "right",
              }}
            />
            <KPI.Value
              data-testid="forex-remaining-balance"
              value={forexRunningBalance}
              numberFormat={{
                currencyCode: foreignCurrencyCode,
                options: {
                  style: "currency",
                  currencyDisplay: "narrowSymbol",
                  suffix: foreignCurrencyCode,
                },
              }}
              styling={{
                color,
                fontWeight: 500,
                fontSize: "0.75rem",
                textAlign: "right",
              }}
            />
            <KPI.Label
              label={runningBalanceLabel}
              styling={{
                color,
                fontWeight: 500,
                fontSize: "0.75rem",
                textAlign: "right",
              }}
            />
          </RunningBalance>
        }
      />
    );
  }

  return (
    <RunningBalance>
      <KPI.Value
        value={remainingBalance}
        numberFormat={{ currencyCode }}
        styling={{
          color,
          fontSize: "1.125rem",
          fontWeight: 300,
          textAlign: "right",
        }}
      />
      <KPI.Label
        label={runningBalanceLabel}
        styling={{
          color,
          fontSize: "0.75rem",
        }}
      />
    </RunningBalance>
  );
};

RemainingBalanceKPI.propTypes = {
  splits: PropTypes.array,
  isForexTransaction: PropTypes.bool,
  forexTotal: PropTypes.number,
  foreignCurrencyCode: PropTypes.string,
  remainingBalance: PropTypes.number,
  currencyCode: PropTypes.string,
};

export default RemainingBalanceKPI;
