import { compact, flatMap, uniqBy } from "lodash";

import { Date, Ellipsis, KPI, OverlineLabel } from "@core/ui-legacy";
import Colors from "@core/ui-legacy/themes/colors";
import { formatNumber } from "@core/ui-legacy/utils";

import { EmployeeColumn } from "../../components/Expenses/ExpensesTable/columns";
import ExpenseStatus from "../../components/Expenses/ExpenseStatus";
import FlagTags from "../../components/FlagTags";
import ReceiptIcon from "../../components/ReceiptIcon";
import { convertToWholeDistance, ExpenseStatuses } from "../../utils/expense";
import { FlexCellWrapper, GrayCell, TransactionStyled } from "./styledComponents";

const getMileage = (customFields) => {
  const fields = JSON.parse(customFields);
  const distance = convertToWholeDistance(fields.distance || 0);
  const units = fields.distanceUnits;
  return formatNumber({ value: distance, suffix: units });
};

export const renderTransactionCell = (
  val,
  {
    postedDateTime,
    dateTime,
    isMileage,
    customFields,
    hasReceipts,
    receiptAffidavit,
    typesOfReceipts,
    thumbnailURI,
  },
) => (
  <TransactionStyled>
    <ReceiptIcon
      isMileage={isMileage}
      hasReceipts={hasReceipts}
      receiptAffidavit={receiptAffidavit}
      typesOfReceipts={typesOfReceipts || []}
      thumbnailURI={thumbnailURI}
    />
    <OverlineLabel
      label={
        isMileage ? (
          <Ellipsis lines={1}>{getMileage(customFields)}</Ellipsis>
        ) : (
          <Ellipsis lines={1}>{val}</Ellipsis>
        )
      }
      text={
        <GrayCell>
          {postedDateTime || dateTime ? (
            <Date
              date={postedDateTime || dateTime}
              mode="horizontal"
              styling={{ fontSize: "0.75rem", fontWeight: 500 }}
              showYear
            />
          ) : (
            "N/A"
          )}
        </GrayCell>
      }
      styleLabel={{ fontWeight: 600 }}
      styleText={{ fontWeight: 400, fontSize: "0.75rem" }}
    />
  </TransactionStyled>
);

export const renderTravelerCell = (
  val,
  { currentApprover, approvers, approvedBy, rejectedBy, ID, userID, user },
) => (
  <EmployeeColumn
    val={val}
    isMobile={false}
    userID={userID}
    avatarBackgroundColor={user?.avatarBackgroundColor}
    currentApprover={currentApprover?.user}
    approvers={approvers}
    renderView="hub"
    approvedBy={approvedBy}
    rejectedBy={rejectedBy}
    labelid={`employee-column-label-${ID}`}
  />
);

export const renderExpenseCell = (val, row) => (
  <FlexCellWrapper>
    <Ellipsis lines={1}>
      {`${val || "Unassigned"} • ${row.expenseTypeName || "Unassigned"}`}
    </Ellipsis>
    <Ellipsis lines={1}>
      <GrayCell>{row.purpose || "Add a purpose"}</GrayCell>
    </Ellipsis>
  </FlexCellWrapper>
);

export const renderFlagsCell = (val, { hasSplits, splits }) => {
  let bubbles = val || [];
  if (hasSplits) {
    bubbles = compact(uniqBy([...bubbles, ...flatMap(splits, "bubbles")], "groupType"));
  }
  return <FlagTags flags={bubbles} />;
};

export const renderAmountCell = (
  val,
  {
    currencyCode,
    status: expenseStatus,
    isTransactionSettled,
    approvedDateTime,
    rejectedDateTime,
    isOOP,
    isMileage,
  },
) => (
  <KPI>
    <KPI.Value
      value={val}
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
          viewName="fm-inreview"
          rejectedDateTime={rejectedDateTime}
          approvedDateTime={approvedDateTime}
          isCardExpense={!(isOOP || isMileage)}
        />
      }
    />
  </KPI>
);
