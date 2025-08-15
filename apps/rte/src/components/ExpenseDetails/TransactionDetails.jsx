import PropTypes from "prop-types";
import styled from "styled-components";

import { Date, Heading, Inline, KPI, Popover, Spin } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { convertToDollars, formatNumber } from "@core/ui-legacy/utils";

import { autoSendBackCheck, ExpenseStatuses } from "../../utils/expense";
import ExpenseDetailsStatus from "../Expenses/ExpenseDetailsStatus";
import ExpenseSyncStatus from "../Expenses/ExpenseSyncStatus";
import { ErrorIcon } from "../ProgressStatusIcons";
import CurrencyInfoTooltip from "./CurrencyInfoTooltip";

const StyledContainer = styled("div")`
  padding: 0.6875rem 2.5rem;
  flex-grow: 1;
  justify-content: center;
  align-items: center;
  flex-basis: 60%;
`;

const StyledDiv = styled("div")`
  display: flex;
  justify-content: flex-end;
`;

const StyledErrorIcon = styled(ErrorIcon)`
  font-size: 0.75rem;
  position: relative;
  top: 0.438rem;
  right: 0.125rem;
`;

const StyledSlash = styled("div")`
  color: ${Colors.monumental};
  font-size: "1rem";
  font-weight: 300;
  line-height: "1.3";
  padding: 0 0.25rem;
  display: flex;
  align-items: center;
`;

const DateContainer = styled("div")`
  display: flex;
  align-items: flex-end;
  flex-wrap: wrap;
`;

const TxInline = styled(Inline)`
  display: flex;
  align-items: center;
  ${(props) => props.minWidth && `min-width: ${props.minWidth}rem`};
`;

const TxLabel = styled.label`
  color: ${Colors.monumental};
  font-weight: 500;
  font-size: 0.75rem;
  display: none;
`;

const TxName = styled(Heading)`
  word-wrap: break-word;
  white-space: normal;
  font-weight: 600;
`;

const TxDate = styled.div`
  color: ${Colors.monumental};
  font-size: 0.75rem;
  margin-right: 3px;
`;

const DetailsButtonWrapper = styled.div`
  margin-left: 0.25rem;
`;

const DetailsButton = styled.span`
  color: ${Colors.link_blue};
  font-size: 0.75rem;
  border-bottom: 1px solid ${Colors.link_blue};
  cursor: pointer;

  :active {
    color: ${Colors.classic_blue};
    border-color: ${Colors.classic_blue};
  }
`;

const StyledText = styled.div`
  ${(props) => props.isHidden && "display: none"};
  font-weight: 600;
  color: ${Colors.midnight};
  font-size: 1rem;
  line-height: 2rem;
`;

const StyledTextRight = styled(StyledText)`
  text-align: right;
  font-weight: 500;
`;

const TxAmount = styled(KPI)`
  justify-content: flex-end !important;
  margin-top: auto;
`;

const DetailsWrapper = styled.div`
  display: flex;
`;

const DetailsPart = styled.div`
  display: flex;
  margin: 0;
  align-items: center;
  line-height: 1.25rem;
`;
const CurrencyValueDiv = styled.div`
  display: flex;
  justify-content: flex-end;
  align-items: center;
`;

const LoadingText = styled("p")`
  font-size: 0.75rem;
  color: ${Colors.monumental};
  margin-left: 1em;
  margin-top: 0.2em;
  margin-bottom: 0;
`;

const TransactionDetailsTitle = styled.h1`
  font-size: 0.75rem;
  font-weight: 800;
  color: ${Colors.monumental};
`;

const TransactionDetails = ({
  data,
  orgDwollaCustomerData,
  isApprover,
  className,
  hideExportSyncStatus,
  isCurrencyLoading,
}) => {
  if (!data) {
    return null;
  }

  const {
    amount,
    currencyCode,
    merchant,
    isMileage,
    isOOP,
    sentBack,
    dateTime,
    postedDateTime,
    status,
    exportInfo,
    hasSplits,
    fields,
    transactionData,
    merchantData,
    mileage,
  } = data;

  const isDirectReimbursable = orgDwollaCustomerData?.orgDwollaCustomerInfo?.isDirectReimbursable;
  const limit = isDirectReimbursable
    ? orgDwollaCustomerData?.orgDwollaCustomerInfo?.maxExpenseAmount
    : 1000000000;

  const formattedLimit = formatNumber({
    currencyCode,
    value: limit,
    decimalPrecision: 0,
    transform: (value) => convertToDollars(value),
  });

  const exchangeRateFromFields = fields?.forex?.exchangeRate;
  const billingCurrencyName = fields?.forex?.billingCurrency?.name;
  const originatingCurrencyName = fields?.forex?.originatingCurrency?.name;
  const isDifferentCurrencies = !!(
    billingCurrencyName &&
    originatingCurrencyName.toUpperCase() !== billingCurrencyName.toUpperCase()
  );
  const getKPIStatusLabels = () => {
    const isAutoSentBack = sentBack && autoSendBackCheck(sentBack.type, status);
    if (isAutoSentBack && isApprover === false) return null;

    if (exportInfo && !hideExportSyncStatus) {
      return (
        <>
          <ExpenseDetailsStatus
            data={data}
            styling={{ fontWeight: 600 }}
            data-testid="expense-details-status"
          />{" "}
          <ExpenseSyncStatus exportStatus={exportInfo} withSplits={hasSplits} />
        </>
      );
    }

    return (
      <ExpenseDetailsStatus
        data={data}
        styling={{ fontWeight: 600 }}
        data-testid="expense-details-status"
      />
    );
  };

  const formatDate = (date) => date.format("MM/DD/YYYY");
  const formatDateTime = (date) => date.format("MM/DD/YYYY hh:mm A");

  const popoverContent = (
    <>
      <TransactionDetailsTitle>Transaction</TransactionDetailsTitle>
      <TxInline
        minWidth={22.88}
        left={
          <>
            <StyledText isHidden={!postedDateTime}>Settlement date</StyledText>
            <StyledText>Transaction date</StyledText>
            <StyledText isHidden={!transactionData?.cardPresence}>Card presence</StyledText>
          </>
        }
        right={
          <>
            <StyledTextRight isHidden={!postedDateTime}>
              <Date
                date={postedDateTime}
                transformDateTime={formatDateTime}
                styling={{ fontSize: "inherit" }}
              />
            </StyledTextRight>
            <StyledTextRight>
              <Date
                date={dateTime}
                transformDateTime={formatDateTime}
                styling={{ fontSize: "inherit" }}
              />
            </StyledTextRight>
            <StyledTextRight isHidden={!transactionData?.cardPresence}>
              {transactionData?.cardPresence}
            </StyledTextRight>
          </>
        }
      />
      {merchantData && (
        <>
          <TransactionDetailsTitle>Merchant</TransactionDetailsTitle>
          <TxInline
            minWidth={22.88}
            left={
              <>
                <StyledText isHidden={!merchantData.name}>Full Name</StyledText>
                <StyledText isHidden={!merchantData.location}>Accept Location</StyledText>
                <StyledText isHidden={!merchant?.categoryCode}>Category Code</StyledText>
                <StyledText isHidden={!merchantData.addressLine1}>Address</StyledText>
                <StyledText isHidden={!merchantData.city}>City</StyledText>
                <StyledText isHidden={!merchantData.state && !merchantData?.zip}>
                  State/Zip
                </StyledText>
              </>
            }
            right={
              <>
                <StyledTextRight isHidden={!merchantData.name}>{merchantData.name}</StyledTextRight>
                <StyledTextRight isHidden={!merchantData.location}>
                  {merchantData.location}
                </StyledTextRight>
                <StyledTextRight isHidden={!merchant?.categoryCode}>
                  {merchant?.categoryCode}
                </StyledTextRight>
                <StyledTextRight isHidden={!merchantData.addressLine1}>
                  {merchantData.addressLine1}
                </StyledTextRight>
                <StyledTextRight isHidden={!merchantData.city}>{merchantData.city}</StyledTextRight>
                <StyledTextRight isHidden={!merchantData.state && !merchantData.zip}>
                  {`${merchantData.state} ${merchantData.zip}`}
                </StyledTextRight>
              </>
            }
          />
        </>
      )}
    </>
  );

  return (
    <StyledContainer className={className}>
      <TxInline
        left={
          <DetailsWrapper>
            <DetailsPart>
              <div>
                <TxLabel>{isMileage ? "Distance" : "Transaction"}</TxLabel>
                <TxName as="h5" data-testid="merchant">
                  {isMileage
                    ? formatNumber({
                        value: mileage?.distance,
                        suffix: mileage?.units,
                        setPrecision: false,
                      })
                    : merchant?.rawName || merchant?.name || "Untitled Expense"}
                </TxName>
                <DateContainer>
                  <TxDate>
                    {postedDateTime ? "Settled" : "Transaction"}:{" "}
                    <Date
                      date={postedDateTime || dateTime}
                      transformDateTime={formatDate}
                      styling={{ fontSize: "inherit" }}
                    />
                  </TxDate>
                  <DetailsButtonWrapper>
                    <Popover content={popoverContent} trigger="click" placement="bottom">
                      <DetailsButton>More details</DetailsButton>
                    </Popover>
                  </DetailsButtonWrapper>
                </DateContainer>
              </div>
            </DetailsPart>
          </DetailsWrapper>
        }
        right={
          <TxAmount>
            <StyledDiv>
              {isDirectReimbursable && amount > limit && isOOP && (
                <StyledErrorIcon
                  message={`There is an ACH transfer limit of $${formattedLimit} per expense. Please submit additional expenses without exceeding $${formattedLimit} per expense.`}
                  placement="top"
                />
              )}
              {isCurrencyLoading ? (
                <StyledDiv>
                  <Spin size="small" spinning loadingOutlined />
                  <LoadingText>updating amount....</LoadingText>
                </StyledDiv>
              ) : (
                <KPI.Value
                  value={isMileage ? (mileage?.amount ?? amount) : amount}
                  numberFormat={{ currencyCode }}
                  styling={{
                    color: status === ExpenseStatuses.PendingSettlement && Colors.monumental,
                    fontWeight: 700,
                    fontSize: "1rem",
                    lineHeight: "1.5",
                    textAlign: "right",
                  }}
                  data-testid="transaction-amount"
                />
              )}
              {(isDifferentCurrencies || isMileage) && <StyledSlash>/</StyledSlash>}
              {isDifferentCurrencies ? (
                <CurrencyValueDiv>
                  <KPI.Value
                    value={fields.forex.originatingCurrency.amountTotal}
                    numberFormat={{
                      currencyCode: fields.forex.originatingCurrency.name,
                      options: {
                        style: "currency",
                        currencyDisplay: "narrowSymbol",
                        suffix: fields.forex.originatingCurrency.name,
                      },
                    }}
                    styling={{
                      color: Colors.monumental,
                      fontWeight: 300,
                      fontSize: "1rem",
                      lineHeight: "1.5",
                      textAlign: "right",
                    }}
                  />
                  <CurrencyInfoTooltip
                    originatingCurrency={fields.forex.originatingCurrency}
                    billingCurrency={fields.forex.billingCurrency}
                    exchangeRate={exchangeRateFromFields}
                  />
                </CurrencyValueDiv>
              ) : (
                <KPI.Label
                  label={
                    isMileage &&
                    `${formatNumber({
                      value: mileage?.distance,
                      setPrecision: false,
                      suffix: mileage?.units?.toLocaleLowerCase(),
                    })} x ${formatNumber({
                      value: mileage?.rate,
                      transform: convertToDollars,
                      currencyCode,
                      setPrecision: false,
                      style: "currency",
                      decimalPrecision: 4,
                    })}`
                  }
                  styling={{
                    fontSize: "1rem",
                    lineHeight: "1.5",
                    textAlign: "right",
                  }}
                />
              )}
            </StyledDiv>
            <KPI.Label label={getKPIStatusLabels()} styling={{ textAlign: "right" }} />
          </TxAmount>
        }
      />
    </StyledContainer>
  );
};

TransactionDetails.propTypes = {
  data: PropTypes.object,
  className: PropTypes.string,
  hideExportSyncStatus: PropTypes.bool,
  isApprover: PropTypes.bool,
  isCurrencyLoading: PropTypes.bool,
};

TransactionDetails.defaultProps = {
  hideExportSyncStatus: true,
  isCurrencyLoading: false,
};

export default TransactionDetails;
