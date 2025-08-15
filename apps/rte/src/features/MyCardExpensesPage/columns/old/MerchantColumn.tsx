import { Actions, Ellipsis, OverlineLabel } from "@core/ui-legacy";

import { ExpenseStatuses } from "../../../../utils/expense";
import useMyExpenseFlags from "../../hooks/useMyExpenseFlags";
import { getMileage } from "../utils";
import { Flag, GrayCell } from "./styles";
import type { MerchantColumnProps, OverlineProps } from "./types";

const Overline = ({ expense, flags }: OverlineProps) => (
  <OverlineLabel
    {...{
      "data-testid": "merchant-testid",
      label: (
        <Ellipsis {...{ lines: 1, tooltip: expense.merchant?.rawName }}>
          {expense.isMileage
            ? getMileage(expense.customFields)
            : (expense.merchant?.name ?? "Add merchant")}
        </Ellipsis>
      ),
      text: (
        <Actions
          {...{
            items: flags.map((flag) => (
              <Flag
                {...{
                  key: flag.title,
                  color: flag.color,
                  background: flag.background,
                }}
              >
                {flag.title}
              </Flag>
            )),
            gutter: "0.25rem",
          }}
        />
      ),
      styleText: { fontSize: "0.75rem" },
    }}
  />
);

const MerchantColumn = ({ expense, orgDwollaCustomerData }: MerchantColumnProps) => {
  const flags = useMyExpenseFlags(expense, orgDwollaCustomerData);

  if (
    expense.status === ExpenseStatuses.PendingSettlement ||
    expense.isOOP ||
    !expense.isTransactionSettled
  ) {
    return (
      <GrayCell>
        <Overline {...{ expense, flags }} />
      </GrayCell>
    );
  }

  return <Overline {...{ expense, flags }} />;
};

export default MerchantColumn;
