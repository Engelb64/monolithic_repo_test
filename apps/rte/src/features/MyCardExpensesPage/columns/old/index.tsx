import { useMemo } from "react";

import type { ColumnProps } from "../../../../components/Table";
import { AUTH_DATE_LABEL } from "../../../../utils/constants";
import type { Expense, OrgDwollaCustomerData } from "../../types";
import AmountColumn from "./AmountColumn";
import ExpenseTypeColumn from "./ExpenseTypeColumn";
import MerchantColumn from "./MerchantColumn";
import StatusColumn from "./StatusColumn";
import TransactionDateColumn from "./TransactionDateColumn";

const useMyExpenseColumns = (isMobile: boolean, orgDwollaCustomerData?: OrgDwollaCustomerData) =>
  useMemo(() => {
    const cols: (ColumnProps<Expense> & { hideOnSmall?: boolean })[] = [
      {
        title: "Merchant",
        dataIndex: "merchant.name",
        key: "merchant",
        className: "wrap-text",
        render: (_, expense) => <MerchantColumn {...{ expense, orgDwollaCustomerData }} />,
      },
      {
        title: AUTH_DATE_LABEL,
        dataIndex: "dateTime",
        key: "dateTime",
        width: "5%",
        className: isMobile ? "wrap-text" : "",
        hideOnSmall: true,
        render: (_, expense) => <TransactionDateColumn {...{ expense }} />,
        sortOrder: [
          {
            fieldId: "dateTime",
            direction: "desc",
            name: "Date newer to older",
          },
          {
            fieldId: "dateTime",
            direction: "asc",
            name: "Date older to newer",
          },
        ],
      },
      {
        title: "Expense Type",
        dataIndex: "expenseType.name",
        key: "expenseType",
        width: "20%",
        className: "wrap-text",
        hideOnSmall: true,
        render: (val) => <ExpenseTypeColumn {...{ expenseType: val }} />,
      },
      {
        title: "Amount",
        dataIndex: "amount",
        key: "amount",
        align: "right",
        render: (_, expense) => <AmountColumn {...{ expense }} />,
      },
      {
        title: "Status",
        dataIndex: "status",
        key: "status",
        align: "right",
        render: (_, expense) => <StatusColumn {...{ expense }} />,
      },
    ];

    return cols.filter(({ hideOnSmall = false }) => !(isMobile && hideOnSmall));
  }, [isMobile, orgDwollaCustomerData]);

export default useMyExpenseColumns;
