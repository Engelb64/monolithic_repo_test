import { autoSendBackCheck, ExpenseStatuses } from "../../../../utils/expense";
import { MyExpenseStatusStyled, SentBackTag } from "./styles";
import type { ColumnProps } from "./types";

const StatusColumn = ({ expense }: ColumnProps) => {
  const status = expense.isTransactionSettled ? expense.status : ExpenseStatuses.PendingSettlement;

  const { type } = expense.sentBack || {};
  const isAutoSentBack = autoSendBackCheck(type, status);

  return isAutoSentBack ? (
    <SentBackTag>Sent Back</SentBackTag>
  ) : (
    <MyExpenseStatusStyled
      {...{
        status,
        requiresAttention: expense.requiresAttention,
      }}
    />
  );
};

export default StatusColumn;
