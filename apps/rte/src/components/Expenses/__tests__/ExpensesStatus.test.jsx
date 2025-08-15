import { render, wait } from "@testing-library/react";

import { ExpenseStatuses, ExpensesViewNames } from "../../../utils/expense";
import ExpenseStatus from "../ExpenseStatus";

const testCases = [
  {
    props: {
      status: ExpenseStatuses.ReadyToPost,
      viewName: ExpensesViewNames.FMAll,
      rejectedDateTime: null,
      approvedDateTime: new Date().toISOString(),
      isCardExpense: true,
    },
    expectedStatusText: "Approved",
  },
  {
    props: {
      status: ExpenseStatuses.ReadyToPost,
      viewName: ExpensesViewNames.FMAll,
      rejectedDateTime: null,
      approvedDateTime: new Date().toISOString(),
      isCardExpense: false,
    },
    expectedStatusText: "Approved",
  },
  {
    props: {
      status: ExpenseStatuses.ReadyToPost,
      viewName: ExpensesViewNames.FMAll,
      rejectedDateTime: new Date().toISOString(),
      approvedDateTime: null,
      isCardExpense: false,
    },
    expectedStatusText: "Denied",
  },
];

const TestComponent = (props) => <ExpenseStatus {...props} />;

describe("ExpenseStatus component", () => {
  testCases.forEach((testCase) => {
    it("should display correct status text in All tab", async () => {
      const { getByText } = render(<TestComponent {...testCase.props} />);

      await wait();

      expect(getByText(testCase.expectedStatusText)).toBeInTheDocument();
    });
  });
});
