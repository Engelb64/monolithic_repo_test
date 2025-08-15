import {
  memo,
  useCallback,
  useContext,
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
  }: {
    checked: boolean;
    handleCheck: () => void;
    shouldShowLoadingSpinner: boolean;
    isLocked?: boolean;
  }) => {
    const { ref, inView } = useInView();

    return (
      <div ref={ref}>
        {(!isSafari || inView) && (
          <ConditionalToolTip isLocked={isLocked}>
            <Checkbox
              disabled={isLocked}
              checked={checked}
              className={shouldShowLoadingSpinner ? "checkbox-loading" : ""}
              onChange={handleCheck}
              onClick={(e) => e.stopPropagation()}
            />
          </ConditionalToolTip>
        )}
      </div>
    );
  },
);

type ExpenseCheckboxProps = {
  checked: boolean;
  record: ExpenseRecord;
  setSelectedRowKeys: Dispatch<SetStateAction<string[]>>;
  setSelectedRows: Dispatch<SetStateAction<ExpenseRecord[]>>;
};

export const ExpenseCheckbox = ({
  checked,
  record,
  setSelectedRows,
  setSelectedRowKeys,
}: ExpenseCheckboxProps) => {
  const { ID: userID } = useContext(AuthUserContext);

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

  return (
    <CheckboxInner
      checked={checked}
      isLocked={isLocked}
      handleCheck={handleCheck}
      shouldShowLoadingSpinner={shouldShowLoadingSpinner}
    />
  );
};
