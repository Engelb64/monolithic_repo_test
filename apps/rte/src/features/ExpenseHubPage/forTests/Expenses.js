import { baseExpense } from "../../MyApprovalsPage/__tests__/mocks";

const expenses = [];

(function addExpenses() {
  for (let i = 0; i < 51; i++) {
    expenses.push({ ...baseExpense, ID: i });
  }
})();

export default expenses;
