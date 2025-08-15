import { useContext } from "react";
import PropTypes from "prop-types";
import styled from "styled-components";

import { Ellipsis, FormattedNumber, Icon, Inline, KPI, OverlineLabel } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { convertToPennies } from "@core/ui-legacy/utils";

import ExpenseDetailsContext from "../../common/ExpenseDetailsContext";
import useConnectedERPConnector from "../../common/useConnectedERPConnector";
import { ExpenseValidationErrors } from "../../utils/expense";
import FlagTags from "../FlagTags";
import { ErrorIcon, SuccessIcon } from "../ProgressStatusIcons";

const KPIStyled = styled(KPI)`
  display: inline-block !important;
  width: 100%;
`;

const ExportStatus = styled.span`
  margin-left: 1.5rem;
`;

const containerId = "splits-list";

const SplitHeader = ({ expense, hideExportSync, isForexTransaction, foreignCurrencyCode }) => {
  const {
    splitID,
    amount,
    currencyCode,
    costCenterName,
    expenseTypeName,
    purpose,
    bubbles,
    exportInfo,
    fields,
  } = expense;

  const { connectedErpConnector } = useConnectedERPConnector();
  const { validation, isSubmitOrApprovePressedRef } = useContext(ExpenseDetailsContext);

  const renderValidationError = (message) => (
    <>
      <Icon type="exclamation-circle" /> {message}
    </>
  );

  const { RequiredFieldMissing, SplitHasZeroAmount, SplitExpenseGT100K, SplitExpenseLTNeg100K } =
    ExpenseValidationErrors;

  let isMissingRequiredFields = false;
  let isAmountZero = false;
  let isGT100K = false;
  let isLTNeg100K = false;
  let hasValidationErr = false;

  const exportStatus = exportInfo?.status ?? null;
  const exportErrorMessages = exportInfo?.errors ?? [];
  const exportErrorMessage =
    (exportErrorMessages || []).join() ||
    `Oh no! Something went wrong and this expense has not been synced with ${
      connectedErpConnector?.shortName ?? "the ERP"
    }.`;

  const isValidated = !!validation[splitID] && isSubmitOrApprovePressedRef.current;

  if (isValidated) {
    isMissingRequiredFields = validation[splitID]?.errs?.some(
      (x) => x.type === RequiredFieldMissing,
    );
    isAmountZero = validation[splitID]?.errs?.some((x) => x.type === SplitHasZeroAmount);
    isGT100K = validation[splitID]?.errs?.some((x) => x.type === SplitExpenseGT100K);
    isLTNeg100K = validation[splitID]?.errs?.some((x) => x.type === SplitExpenseLTNeg100K);
  }

  const getPurposeLabel = () => {
    if (isMissingRequiredFields) {
      return renderValidationError("Required fields missing");
    }

    const purposeLabel = purpose || "No purpose added";
    return (
      <Ellipsis length={35} tooltip>
        {purposeLabel}
      </Ellipsis>
    );
  };

  const getAmountLabel = () => {
    if (isAmountZero) {
      hasValidationErr = true;
      return renderValidationError("Split cannot have 0 amount");
    }
    if (isGT100K) {
      hasValidationErr = true;
      return renderValidationError(
        <>
          Split amount cannot exceed{" "}
          <FormattedNumber
            value={convertToPennies(100000)}
            currencyCode={currencyCode}
            decimalPrecision={0}
          />
        </>,
      );
    }
    if (isLTNeg100K) {
      hasValidationErr = true;
      return renderValidationError(
        <>
          Split amount cannot be less than{" "}
          <FormattedNumber
            value={convertToPennies(-100000)}
            currencyCode={currencyCode}
            decimalPrecision={0}
          />
        </>,
      );
    }
    return <FlagTags flags={bubbles} multipleFlag />;
  };

  return (
    <Inline
      left={
        <OverlineLabel
          label={
            <Ellipsis lines={1}>
              {costCenterName} • {expenseTypeName}
            </Ellipsis>
          }
          text={getPurposeLabel()}
          styleText={{
            color: isMissingRequiredFields ? Colors.danger_red : Colors.monumental,
            fontWeight: 600,
            fontSize: "0.75rem",
          }}
        />
      }
      right={
        <>
          <OverlineLabel
            label={
              <KPIStyled>
                <KPI.Value
                  value={amount}
                  numberFormat={{ currencyCode }}
                  styling={{
                    fontSize: "1.125rem",
                    fontWeight: 400,
                    textAlign: "right",
                  }}
                />
              </KPIStyled>
            }
            text={
              /** we might not have instantiated fields on split yet */
              isForexTransaction ? (
                <FormattedNumber
                  data-testid="forex-amount"
                  value={fields?.forex?.originatingCurrency?.amountRaw || 0}
                  currencyCode={foreignCurrencyCode}
                  decimalPrecision={2}
                  options={{
                    style: "currency",
                    currencyDisplay: "narrowSymbol",
                    suffix: foreignCurrencyCode,
                  }}
                />
              ) : null
            }
            styleText={{
              color: Colors.monumental,
              fontWeight: 600,
              fontSize: "0.75rem",
              textAlign: "right",
            }}
          />
          <KPI.Label
            label={getAmountLabel()}
            styling={{
              color: hasValidationErr ? Colors.danger_red : Colors.monumental,
              fontSize: "0.75rem",
              textAlign: "end",
            }}
          />
          {!hideExportSync && (
            <>
              {exportStatus === "success" && (
                <ExportStatus>
                  <SuccessIcon data-testid="split-sync-success-icon" />
                </ExportStatus>
              )}
              {exportStatus === "error" && (
                <ExportStatus>
                  <ErrorIcon
                    data-testid="split-sync-error-icon"
                    containerId={containerId}
                    message={exportErrorMessage}
                  />
                </ExportStatus>
              )}
            </>
          )}
        </>
      }
    />
  );
};

SplitHeader.propTypes = {
  expense: PropTypes.object,
  hideExportSync: PropTypes.bool,
  isForexTransaction: PropTypes.bool,
  foreignCurrencyCode: PropTypes.string,
};

SplitHeader.defaultProps = {
  hideExportSync: true,
};

export default SplitHeader;
