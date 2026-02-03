import {
  memo,
  useCallback,
  useContext,
  useMemo,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { Checkbox } from "antd-virtualized-table";
import { useInView } from "react-intersection-observer";

import { Tooltip } from "@core/ui-legacy";

import AuthUserContext from "../../../common/contexts/AuthUserContext";
import { useIsExpenseLocked, type ExpenseRecord } from "../../../common/useIsExpenseLocked";
import { browserDetection } from "../../../utils";

const isSafari = browserDetection() === "Safari";

const ConditionalToolTip = ({ children, isLocked }: { children: ReactNode; isLocked?: boolean }) =>
  isLocked ? (
    <Tooltip placement="right" title="This expense is being updated">
      {children}
    </Tooltip>
  ) : (
    <>{children}</>
  );

const CheckboxInner = memo(
  ({
    checked,
    isLocked,
    handleCheck,
    shouldShowLoadingSpinner,
    date,
    merchantName,
  }: {
    checked: boolean;
    handleCheck: () => void;
    shouldShowLoadingSpinner: boolean;
    date?: string;
    isLocked?: boolean;
    merchantName?: string;
  }) => {
    const { ref, inView } = useInView();

    const ariaLabel = useMemo(() => {
      const parts = ["Select expense"];
      if (merchantName) parts.push(merchantName);
      if (date) parts.push(date);
      return parts.join(" ");
    }, [merchantName, date]);

    return (
      <div ref={ref}>
        {(!isSafari || inView) && (
          <ConditionalToolTip isLocked={isLocked}>
            <Checkbox
              disabled={isLocked}
              checked={checked}
              // eslint-disable-next-line tailwindcss/no-custom-classname
              className={shouldShowLoadingSpinner ? "checkbox-loading" : ""}
              onChange={handleCheck}
              onClick={(e) => e.stopPropagation()}
              aria-label={ariaLabel}
            />
          </ConditionalToolTip>
        )}
      </div>
    );
  },
);

type ExpenseCheckboxProps = {
  checked: boolean;
  record: ExpenseRecord & {
    dateTime?: string;
    merchant?: {
      name?: string;
    };
    postedDateTime?: string;
  };
  setSelectedRowKeys: Dispatch<SetStateAction<string[]>>;
  setSelectedRows: Dispatch<SetStateAction<ExpenseRecord[]>>;
};

export const ExpenseCheckbox = ({
  checked,
  record,
  setSelectedRows,
  setSelectedRowKeys,
}: ExpenseCheckboxProps) => {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
  const authUserContext = useContext(AuthUserContext);
  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access
  const userID = authUserContext?.ID;

  const handleCheck = useCallback(() => {
    setSelectedRows((prevRows) =>
      checked ? prevRows.filter((row) => row.ID !== record.ID) : [...prevRows, record],
    );
    setSelectedRowKeys((prevRowKeys) =>
      checked ? prevRowKeys.filter((key) => key !== record.ID) : [...prevRowKeys, record.ID],
    );
  }, [checked, record, setSelectedRowKeys, setSelectedRows]);

  const { isLocked, originatorId } = useIsExpenseLocked(record);

  const shouldShowLoadingSpinner = !!(isLocked && (!originatorId || originatorId === userID));

  const merchantName = record.merchant?.name;
  const date = record.postedDateTime || record.dateTime;

  return (
    <CheckboxInner
      checked={checked}
      isLocked={isLocked}
      handleCheck={handleCheck}
      shouldShowLoadingSpinner={shouldShowLoadingSpinner}
      date={date}
      merchantName={merchantName}
    />
  );
};
