import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryHistory } from "history";

import { RoleCode } from "@core/access-checker";

import FeatureFlags from "../../../utils/featureFlags";
import { EXPENSEHUB_EXPENSE_DETAILS } from "../../../utils/routes";
import {
  afterEach,
  beforeEach,
  delegateOfMock,
  getApprovedErrorReimbursableExpenseAsAdminMock,
  getApprovedPaidIndirectReimbursableExpenseAsAdminMock,
  getApprovedPendingReimbursableExpenseAsAdminMock,
  getApprovedPendingTransferReimburseableExpenseAsAdminMock,
  getApprovedUnpaidReimbursableExpenseAsAdminMock,
  getArchivedDeniedReimbursableExpenseAdminMock,
  getArchivedErrorReimbursableExpenseAsAdminMock,
  getArchivedPaidDirectReimbursableExpenseAsAdminMock,
  getArchivedPaidIndirectReimbursableExpenseAsAdminMock,
  getArchivedPendingPaymentReimbursableExpenseAsAdminMock,
  getArchivedUnpaidReimbursableExpenseAdminMock,
  getDeniedReimbursableExpenseAdminMock,
  getSubmittedUnpaidReimburseableExpenseAdminMock,
  getTransferByExpenseExpiredRetriesMock,
  getTransferByExpenseMock,
  getTransferForPaymentMock,
  initialRoute,
  initiateRetryTransferMock,
  orgDirectReimbursmentDwollaCustomerMock,
  orgDirectReimbursmentNoFundingSourceDwollaCustomerMock,
  orgIndirectReimbursmentDwollaCustomerMock,
  reimbursableExpenseSuccessAndGetNextExpenseIDsQueryMocks,
  TestComponent,
  updateDwollaTransferMock,
  userDwollaCustomerMock,
  userNoFundingSourceDwollaCustomerMock,
} from "./mocks";

const authUserWithReimbursementsMock = {
  fullName: "Israel Kaʻanoʻi Kamakwiwoʻole",
  delegateOf: [],
  roles: [RoleCode.FM],
  toggles: [FeatureFlags.REIMBURSEMENTS, FeatureFlags.UNARCHIVE_EXPENSE],
  ID: "5e1faf99ffa32f0ea474ed89",
  organization: {
    ID: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
  },
  __typename: "User",
};
const expenseHubExpenseDetailsHistory = createMemoryHistory({
  initialEntries: [EXPENSEHUB_EXPENSE_DETAILS],
  initialIndex: 0,
});

jest.setTimeout(10000);

// Note: To avoid test console warnings,
// please make sure to add userDwollaCustomerMock to every test
// since the Expense details page calls that on the top level
describe("Reimbursement on ExpenseDetailsPage component", () => {
  describe("when Direct reimbursements policy is selected, specific actions are available depending on expense & reimbursement status", () => {
    beforeEach(beforeEach);
    afterEach(afterEach);

    it(`direct - Unsubmitted expense with status 'Unpaid' should have a 'Submit' action`, async () => {
      const history = createMemoryHistory({
        initialEntries: [initialRoute],
        initialIndex: 0,
      });
      jest.spyOn(history, "push");

      render(
        <TestComponent
          history={history}
          mocks={[
            ...reimbursableExpenseSuccessAndGetNextExpenseIDsQueryMocks,
            ...orgDirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{
            ...authUserWithReimbursementsMock,
            delageOf: delegateOfMock,
          }}
        />,
      );

      expect(await screen.findByText(/unsubmitted/i)).toBeInTheDocument();
      const submitButton = await screen.findByRole("button", {
        name: /Submit expense/i,
      });
      expect(submitButton).toBeInTheDocument();
    });

    it(`direct - In Review expense with status 'Unpaid', should have 'Send back', 'Deny' and 'Approve' actions`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getSubmittedUnpaidReimburseableExpenseAdminMock,
            ...orgDirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{
            ...authUserWithReimbursementsMock,
            ...delegateOfMock,
          }}
        />,
      );

      // expect(await findByText(/Unpaid/i)).toBeInTheDocument();
      const sendBackButton = await screen.findByRole("button", { name: /Send back/i });
      expect(sendBackButton).toBeInTheDocument();

      const denyButton = await screen.findByText(/Deny expense/i);
      expect(denyButton).toBeInTheDocument();

      const ApproveExpenseButton = await screen.findByRole("button", {
        name: /Approve expense/i,
      });
      expect(ApproveExpenseButton).toBeInTheDocument();
    });

    it(`direct - Reviewed expense with status 'Pending Transfer', should have 'Send back' and 'Archive' actions`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getApprovedPendingTransferReimburseableExpenseAsAdminMock,
            ...orgDirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{
            ...authUserWithReimbursementsMock,
            ...delegateOfMock,
          }}
        />,
      );

      const sendBackButton = await screen.findByRole("button", { name: /Send back/i });
      expect(sendBackButton).toBeInTheDocument();
      const archiveButton = await screen.findByRole("button", {
        name: /Archive expense/i,
      });
      expect(archiveButton).toBeInTheDocument();
    });

    it(`direct - Reviewed expense with status 'Pending Payment', should have the 'Archive' action`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getApprovedPendingReimbursableExpenseAsAdminMock,
            ...orgDirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{
            ...authUserWithReimbursementsMock,
            ...delegateOfMock,
          }}
        />,
      );

      const archiveButton = await screen.findByRole("button", {
        name: /Archive expense/i,
      });
      expect(archiveButton).toBeInTheDocument();

      expect(screen.queryByRole("button", { name: /Send back/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Retry payment/i })).not.toBeInTheDocument();
    });

    it(`direct - Reviewed expense with status 'Paid - Direct', should have the 'Archive' action`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getApprovedPendingReimbursableExpenseAsAdminMock,
            ...orgDirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{
            ...authUserWithReimbursementsMock,
            ...delegateOfMock,
          }}
        />,
      );
      const archiveButton = await screen.findByRole("button", {
        name: /Archive expense/i,
      });
      expect(archiveButton).toBeInTheDocument();

      expect(screen.queryByRole("button", { name: /Send back/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Retry payment/i })).not.toBeInTheDocument();
    });

    it(`direct - Reviewed expense with status 'Denied', should have the 'Archive' action`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getDeniedReimbursableExpenseAdminMock,
            ...orgDirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{
            ...authUserWithReimbursementsMock,
          }}
        />,
      );

      const sendBackButton = await screen.findByRole("button", { name: /Send back/i });
      expect(sendBackButton).toBeInTheDocument();

      const approveButton = await screen.findByRole("button", {
        name: /Approve expense/i,
      });
      expect(approveButton).toBeInTheDocument();

      const archiveButton = await screen.findByRole("button", {
        name: /Archive expense/i,
      });
      expect(archiveButton).toBeInTheDocument();
    });

    it(`direct - Reviewed expense with status 'Paid - Indirect', should have the 'Archive' action`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getApprovedPaidIndirectReimbursableExpenseAsAdminMock,
            ...orgDirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{
            ...authUserWithReimbursementsMock,
          }}
        />,
      );
      expect(await screen.findByText("Paid - Indirect")).toBeInTheDocument();
      const archiveButton = await screen.findByRole("button", {
        name: /Archive expense/i,
      });
      expect(archiveButton).toBeInTheDocument();
    });

    it(`direct - Reviewed expense with status 'Payment Error', should have 'Send back', Retry Payment', 'Mark Paid - Indirect', and 'Archive' actions`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getApprovedErrorReimbursableExpenseAsAdminMock,
            ...orgDirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{
            ...authUserWithReimbursementsMock,
          }}
        />,
      );

      const sendBackButton = await screen.findByRole("button", { name: /Send back/i });
      expect(sendBackButton).toBeInTheDocument();

      const retryButton = await screen.findByRole("button", {
        name: /Retry payment/i,
      });
      expect(retryButton).toBeInTheDocument();

      const markPaidIndirectButton = await screen.findByRole("button", {
        name: /Mark Paid - Indirect/i,
      });
      expect(markPaidIndirectButton).toBeInTheDocument();

      const archiveButton = await screen.findByRole("button", {
        name: /Archive expense/i,
      });
      expect(archiveButton).toBeInTheDocument();
    });

    it(`direct - Reviewed expense with status 'Payment Error' (with ORG Bank account REMOVED), should have 'Send back', 'Mark Paid - Indirect', and 'Archive' actions`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getApprovedErrorReimbursableExpenseAsAdminMock,
            ...getTransferByExpenseMock,
            ...orgDirectReimbursmentNoFundingSourceDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{
            ...authUserWithReimbursementsMock,
          }}
        />,
      );

      const RetryPaymentButton = await screen.findByRole("button", {
        name: /Retry payment/i,
      });
      expect(RetryPaymentButton).toBeInTheDocument();
      expect(RetryPaymentButton).toBeDisabled();

      fireEvent.mouseEnter(RetryPaymentButton);

      const retryPaymentTooltip = await screen.findByRole("tooltip");
      expect(retryPaymentTooltip).toBeInTheDocument();
      const tooltipText = await within(retryPaymentTooltip).findByText(
        "No verified bank account. Please connect a new bank account to Center.",
      );
      expect(tooltipText).toBeInTheDocument();
      expect(retryPaymentTooltip).toBeVisible();

      const sendBackButton = await screen.findByRole("button", { name: /Send back/i });
      expect(sendBackButton).toBeInTheDocument();

      const markPaidIndirectButton = await screen.findByRole("button", {
        name: /Mark Paid - Indirect/i,
      });
      expect(markPaidIndirectButton).toBeInTheDocument();

      const archiveButton = await screen.findByRole("button", {
        name: /Archive expense/i,
      });
      expect(archiveButton).toBeInTheDocument();
    });

    it(`direct - Reviewed expense with status 'Payment Error' (with SPENDER Bank account REMOVED), should have 'Send back', 'Mark Paid - Indirect', and 'Archive' actions`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getApprovedErrorReimbursableExpenseAsAdminMock,
            ...getTransferByExpenseMock,
            ...orgDirectReimbursmentDwollaCustomerMock,
            ...userNoFundingSourceDwollaCustomerMock,
          ]}
          authUser={{ ...authUserWithReimbursementsMock }}
        />,
      );

      const RetryPaymentButton = await screen.findByRole("button", {
        name: /Retry payment/i,
      });
      expect(RetryPaymentButton).toBeInTheDocument();
      expect(RetryPaymentButton).toBeDisabled();

      fireEvent.mouseEnter(RetryPaymentButton);

      const retryPaymentTooltip = await screen.findByRole("tooltip");
      expect(retryPaymentTooltip).toBeInTheDocument();
      const tooltipText = await within(retryPaymentTooltip).findByText(
        "This user does not have a verified bank account connected to Center.",
      );
      expect(tooltipText).toBeInTheDocument();
      expect(retryPaymentTooltip).toBeVisible();

      const sendBackButton = await screen.findByRole("button", { name: /Send back/i });
      expect(sendBackButton).toBeInTheDocument();

      const markPaidIndirectButton = await screen.findByRole("button", {
        name: /Mark Paid - Indirect/i,
      });
      expect(markPaidIndirectButton).toBeInTheDocument();

      const archiveButton = await screen.findByRole("button", {
        name: /Archive expense/i,
      });
      expect(archiveButton).toBeInTheDocument();
    });

    it(`direct - Reviewed expense with status 'Payment Error' (with 2 retries), should have 'Send back', 'Mark Paid - Indirect', and 'Archive' actions`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getApprovedErrorReimbursableExpenseAsAdminMock,
            ...getTransferByExpenseExpiredRetriesMock,
            ...orgDirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{ ...authUserWithReimbursementsMock }}
        />,
      );

      const RetryPaymentButton = await screen.findByRole("button", {
        name: /Retry payment/i,
      });
      expect(RetryPaymentButton).toBeInTheDocument();
      expect(RetryPaymentButton).toBeDisabled();

      fireEvent.mouseEnter(RetryPaymentButton);

      const retryPaymentTooltip = await screen.findByRole("tooltip");
      expect(retryPaymentTooltip).toBeInTheDocument();
      expect(retryPaymentTooltip).toBeVisible();

      const tooltipText = await within(retryPaymentTooltip).findByText(
        "You can only retry payment twice within a 30 day period.",
      );
      expect(tooltipText).toBeInTheDocument();

      const sendBackButton = await screen.findByRole("button", { name: /Send back/i });
      expect(sendBackButton).toBeInTheDocument();

      const markPaidIndirectButton = await screen.findByRole("button", {
        name: /Mark Paid - Indirect/i,
      });
      expect(markPaidIndirectButton).toBeInTheDocument();

      const archiveButton = await screen.findByRole("button", {
        name: /Archive expense/i,
      });
      expect(archiveButton).toBeInTheDocument();
    });

    it(`direct - Archived expense with status 'Pending Payment' should have no actions`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getArchivedPendingPaymentReimbursableExpenseAsAdminMock,
            ...orgDirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{
            ...authUserWithReimbursementsMock,
            ...delegateOfMock,
          }}
        />,
      );

      expect(screen.queryByRole("button", { name: /Send back/i })).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /Mark Paid - Indirect/i }),
      ).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Retry payment/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Archive/ })).not.toBeInTheDocument();
    });

    it(`direct - Archived expense with status 'Paid - Direct' should have no actions`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getArchivedPaidDirectReimbursableExpenseAsAdminMock,
            ...orgDirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{
            ...authUserWithReimbursementsMock,
            ...delegateOfMock,
          }}
        />,
      );

      expect(screen.queryByRole("button", { name: /Send back/i })).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /Mark Paid - Indirect/i }),
      ).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Retry payment/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Archive expense/ })).not.toBeInTheDocument();
    });

    it(`direct - Archived expense with status 'Paid - Indirect' should have no actions`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getArchivedPaidIndirectReimbursableExpenseAsAdminMock,
            ...orgDirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{
            ...authUserWithReimbursementsMock,
            ...delegateOfMock,
          }}
        />,
      );

      expect(screen.queryByRole("button", { name: /Send back/i })).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: /Mark Paid - Indirect/i }),
      ).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Retry payment/i })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: /Archive expense/ })).not.toBeInTheDocument();
    });

    it(`direct - Archived expense with status 'Payment Error', should have 'Retry Payment' and 'Mark Paid - Indirect' actions`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getArchivedErrorReimbursableExpenseAsAdminMock,
            ...getTransferByExpenseMock,
            ...orgDirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{ ...authUserWithReimbursementsMock }}
        />,
      );

      const MarkPaidIndirectButton = await screen.findByRole("button", {
        name: /Mark Paid - Indirect/i,
      });
      expect(MarkPaidIndirectButton).toBeInTheDocument();

      const RetryPaymentButton = await screen.findByRole("button", {
        name: /Retry payment/i,
      });
      expect(RetryPaymentButton).toBeInTheDocument();

      expect(screen.queryByRole("button", { name: /Send back/i })).not.toBeInTheDocument();

      expect(screen.queryByRole("button", { name: /Archive expense/ })).not.toBeInTheDocument();
    });

    it(`archived expense with status 'Payment Error' (with 2 retries), should have 'Mark Paid - Indirect' action`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getArchivedErrorReimbursableExpenseAsAdminMock,
            ...getTransferByExpenseExpiredRetriesMock,
            ...orgDirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{ ...authUserWithReimbursementsMock }}
        />,
      );

      const RetryPaymentButton = await screen.findByRole("button", {
        name: /Retry payment/i,
      });
      expect(RetryPaymentButton).toBeInTheDocument();
      expect(RetryPaymentButton).toBeDisabled();

      fireEvent.mouseEnter(RetryPaymentButton);

      const retryPaymentTooltip = await screen.findByRole("tooltip");
      expect(retryPaymentTooltip).toBeInTheDocument();
      expect(retryPaymentTooltip).toBeVisible();

      const tooltipText = await within(retryPaymentTooltip).findByText(
        "You can only retry payment twice within a 30 day period.",
      );
      expect(tooltipText).toBeInTheDocument();

      const MarkPaidIndirectButton = await screen.findByRole("button", {
        name: /Mark Paid - Indirect/i,
      });
      expect(MarkPaidIndirectButton).toBeInTheDocument();

      const retryButton = await screen.findByRole("button", {
        name: /Retry payment/i,
      });
      fireEvent.click(retryButton); // need to get check modal

      expect(screen.queryByRole("button", { name: /Send back/i })).not.toBeInTheDocument();

      expect(screen.queryByRole("button", { name: /Archive expense/ })).not.toBeInTheDocument();
    });

    it(`direct - Archived expense with status 'Denied' should have the NO actions`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getArchivedDeniedReimbursableExpenseAdminMock,
            ...orgDirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{
            ...authUserWithReimbursementsMock,
          }}
        />,
      );

      await waitFor(async () => {
        expect(screen.queryByRole("button", { name: /Send back/i })).not.toBeInTheDocument();

        expect(screen.queryByRole("button", { name: /Retry payment/i })).not.toBeInTheDocument();

        expect(
          screen.queryByRole("button", { name: /Mark Paid - Indirect/i }),
        ).not.toBeInTheDocument();

        expect(screen.queryByRole("button", { name: /Archive expense/ })).not.toBeInTheDocument();
      });
    });
  });

  describe("when Indirect reimbursements policy is selected, specific actions are available depending on expense & reimbursement status", () => {
    beforeEach(beforeEach);

    afterEach(afterEach);

    it(`indirect - Unsubmitted expense with status 'Unpaid' should have a 'Submit' action`, async () => {
      const history = createMemoryHistory({
        initialEntries: [initialRoute],
        initialIndex: 0,
      });
      jest.spyOn(history, "push");

      render(
        <TestComponent
          history={history}
          mocks={[
            ...reimbursableExpenseSuccessAndGetNextExpenseIDsQueryMocks,
            ...orgIndirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{
            ...authUserWithReimbursementsMock,
            delegateOf: delegateOfMock,
          }}
        />,
      );

      expect(await screen.findByText(/unsubmitted/i)).toBeInTheDocument();

      const submitButton = await screen.findByRole("button", {
        name: /Submit expense/i,
      });
      expect(submitButton).toBeInTheDocument();
    });

    it(`indirect - In Review expense with status 'Unpaid', should have 'Send back', 'Deny' and 'Approve' actions`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getSubmittedUnpaidReimburseableExpenseAdminMock,
            ...orgIndirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{
            ...authUserWithReimbursementsMock,
            ...delegateOfMock,
          }}
        />,
      );

      expect(await screen.findByText(/Unpaid/i)).toBeInTheDocument();

      const sendBackButton = await screen.findByRole("button", { name: /Send back/i });
      expect(sendBackButton).toBeInTheDocument();

      const denyButton = await screen.findByText(/Deny expense/i);
      expect(denyButton).toBeInTheDocument();

      const ApproveExpenseButton = await screen.findByRole("button", {
        name: /Approve expense/i,
      });
      expect(ApproveExpenseButton).toBeInTheDocument();
    });

    it(`indirect - Reviewed expense with status 'Unpaid', should have the 'Send back', 'Mark Paid - Indirect', and 'Archive' actions`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getApprovedUnpaidReimbursableExpenseAsAdminMock,
            ...orgIndirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{
            ...authUserWithReimbursementsMock,
            ...delegateOfMock,
          }}
        />,
      );

      const sendBackButton = await screen.findByRole("button", { name: /Send back/i });
      expect(sendBackButton).toBeInTheDocument();

      const markPaidIndirectButton = await screen.findByRole("button", {
        name: /Mark Paid - Indirect/i,
      });
      expect(markPaidIndirectButton).toBeInTheDocument();

      const archiveButton = await screen.findByRole("button", {
        name: /Archive expense/i,
      });
      expect(archiveButton).toBeInTheDocument();

      expect(screen.queryByRole("button", { name: /Retry payment/i })).not.toBeInTheDocument();
    });

    it(`indirect - Reviewed expense with status 'Denied', should have 'Send back', 'Approve', and 'Archive' action`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getDeniedReimbursableExpenseAdminMock,
            ...orgIndirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{
            ...authUserWithReimbursementsMock,
          }}
        />,
      );

      const sendBackButton = await screen.findByRole("button", { name: /Send back/i });
      expect(sendBackButton).toBeInTheDocument();

      const approveButton = await screen.findByRole("button", {
        name: /Approve expense/i,
      });
      expect(approveButton).toBeInTheDocument();

      const archiveButton = await screen.findByRole("button", {
        name: /Archive expense/i,
      });
      expect(archiveButton).toBeInTheDocument();
    });

    it(`indirect - Reviewed expense with status 'Payment Error', should have 'Send back', 'Mark Paid - Indirect', and 'Archive' actions`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getApprovedErrorReimbursableExpenseAsAdminMock,
            ...orgIndirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{
            ...authUserWithReimbursementsMock,
          }}
        />,
      );

      const sendBackButton = await screen.findByRole("button", { name: /Send back/i });
      expect(sendBackButton).toBeInTheDocument();

      const markPaidIndirectButton = await screen.findByRole("button", {
        name: /Mark Paid - Indirect/i,
      });
      expect(markPaidIndirectButton).toBeInTheDocument();

      const archiveButton = await screen.findByRole("button", {
        name: /Archive expense/i,
      });
      expect(archiveButton).toBeInTheDocument();

      expect(screen.queryByRole("button", { name: /Retry payment/i })).not.toBeInTheDocument();
    });

    it(`indirect - Reviewed expense with status 'Payment Error' (with 2 retries), should have 'Send back', 'Mark Paid - Indirect', and 'Archive' actions`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getApprovedErrorReimbursableExpenseAsAdminMock,
            ...getTransferByExpenseExpiredRetriesMock,
            ...orgIndirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{ ...authUserWithReimbursementsMock }}
        />,
      );

      const sendBackButton = await screen.findByRole("button", { name: /Send back/i });
      expect(sendBackButton).toBeInTheDocument();

      const markPaidIndirectButton = await screen.findByRole("button", {
        name: /Mark Paid - Indirect/i,
      });
      expect(markPaidIndirectButton).toBeInTheDocument();

      const archiveButton = await screen.findByRole("button", {
        name: /Archive expense/i,
      });
      expect(archiveButton).toBeInTheDocument();

      expect(screen.queryByRole("button", { name: /Retry payment/i })).not.toBeInTheDocument();
    });

    it(`indirect - Archived expense with status 'Unpaid' should have 'Mark Paid - Indirect' action`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getArchivedUnpaidReimbursableExpenseAdminMock,
            ...orgIndirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{ ...authUserWithReimbursementsMock }}
        />,
      );

      const MarkPaidIndirectButton = await screen.findByRole("button", {
        name: /Mark Paid - Indirect/i,
      });
      expect(MarkPaidIndirectButton).toBeInTheDocument();

      expect(screen.queryByRole("button", { name: /Send basdfsadck/i })).not.toBeInTheDocument();

      expect(screen.queryByRole("button", { name: /Retry payment/i })).not.toBeInTheDocument();

      expect(screen.queryByRole("button", { name: /Archive expense/ })).not.toBeInTheDocument();
    });

    it(`indirect - Archived expense with status 'Payment Error', should have 'Mark Paid - Indirect' action`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getArchivedErrorReimbursableExpenseAsAdminMock,
            ...getTransferByExpenseMock,
            ...orgIndirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{ ...authUserWithReimbursementsMock }}
        />,
      );

      const MarkPaidIndirectButton = await screen.findByRole("button", {
        name: /Mark Paid - Indirect/i,
      });
      expect(MarkPaidIndirectButton).toBeInTheDocument();

      expect(screen.queryByRole("button", { name: /Send back/i })).not.toBeInTheDocument();

      expect(screen.queryByRole("button", { name: /Retry payment/i })).not.toBeInTheDocument();

      expect(screen.queryByRole("button", { name: /Archive expense/ })).not.toBeInTheDocument();
    });

    it(`indirect - Archived expense with status 'Payment Error' (with 2 retries), should have 'Mark Paid - Indirect' action`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getArchivedErrorReimbursableExpenseAsAdminMock,
            ...getTransferByExpenseExpiredRetriesMock,
            ...orgIndirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{ ...authUserWithReimbursementsMock }}
        />,
      );

      const MarkPaidIndirectButton = await screen.findByRole("button", {
        name: /Mark Paid - Indirect/i,
      });
      expect(MarkPaidIndirectButton).toBeInTheDocument();

      expect(screen.queryByRole("button", { name: /Send back/i })).not.toBeInTheDocument();

      expect(screen.queryByRole("button", { name: /Retry payment/i })).not.toBeInTheDocument();

      expect(screen.queryByRole("button", { name: /Archive expense/ })).not.toBeInTheDocument();
    });

    it(`indirect - Archived expense with status 'Denied' should have the NO actions`, async () => {
      jest.spyOn(expenseHubExpenseDetailsHistory, "push");
      render(
        <TestComponent
          history={expenseHubExpenseDetailsHistory}
          path={EXPENSEHUB_EXPENSE_DETAILS}
          mocks={[
            ...getArchivedDeniedReimbursableExpenseAdminMock,
            ...orgIndirectReimbursmentDwollaCustomerMock,
            ...userDwollaCustomerMock,
          ]}
          authUser={{
            ...authUserWithReimbursementsMock,
          }}
        />,
      );

      await waitFor(async () => {
        expect(screen.queryByRole("button", { name: /Send back/i })).not.toBeInTheDocument();

        expect(screen.queryByRole("button", { name: /Retry payment/i })).not.toBeInTheDocument();

        expect(
          screen.queryByRole("button", { name: /Mark Paid - Indirect/i }),
        ).not.toBeInTheDocument();

        expect(screen.queryByRole("button", { name: /Archive expense/ })).not.toBeInTheDocument();
      });
    });
  });

  it("as Admin, clicking on the Mark Paid - Indirect button should open up modal with correct amount and expense count", async () => {
    jest.spyOn(expenseHubExpenseDetailsHistory, "push");
    render(
      <TestComponent
        history={expenseHubExpenseDetailsHistory}
        path={EXPENSEHUB_EXPENSE_DETAILS}
        mocks={[
          ...getApprovedErrorReimbursableExpenseAsAdminMock,
          ...getTransferForPaymentMock,
          ...updateDwollaTransferMock,
          ...orgDirectReimbursmentDwollaCustomerMock,
          ...userDwollaCustomerMock,
        ]}
        authUser={{ ...authUserWithReimbursementsMock }}
      />,
    );

    const MarkPaidIndirectButton = await screen.findByRole("button", {
      name: /Mark Paid - Indirect/i,
    });
    expect(MarkPaidIndirectButton).toBeInTheDocument();
    fireEvent.click(MarkPaidIndirectButton);
    const modal = await screen.findByText("Are you sure you want to mark as ‘paid-indirect’?");
    expect(modal).toBeInTheDocument();
    expect(
      await screen.findByText("4 expenses with payment error statuses totaling $50.85", {
        exact: false,
      }),
    ).toBeInTheDocument();
  });

  it("as Admin, clicking on the Mark Paid - Indirect button on the Mark as indirect modal should update the transfer", async () => {
    jest.spyOn(expenseHubExpenseDetailsHistory, "push");
    render(
      <TestComponent
        history={expenseHubExpenseDetailsHistory}
        path={EXPENSEHUB_EXPENSE_DETAILS}
        mocks={[
          ...getApprovedErrorReimbursableExpenseAsAdminMock,
          ...getTransferForPaymentMock,
          ...updateDwollaTransferMock,
          ...orgDirectReimbursmentDwollaCustomerMock,
          ...userDwollaCustomerMock,
          ...getApprovedPaidIndirectReimbursableExpenseAsAdminMock,
        ]}
        authUser={{ ...authUserWithReimbursementsMock }}
      />,
    );

    const MarkPaidIndirectButton = await screen.findByRole("button", {
      name: /Mark Paid - Indirect/i,
    });
    fireEvent.click(MarkPaidIndirectButton);

    const modal = await screen.findByText("Are you sure you want to mark as ‘paid-indirect’?");
    expect(modal).toBeInTheDocument();

    const MarkPaidIndirectConfirmButton = await screen.findByRole("button", {
      name: /Mark ‘Paid - Indirect’/i,
    });
    fireEvent.click(MarkPaidIndirectConfirmButton); // click the mark paid indirect button on modal

    await waitFor(() => {
      const updateDwollaTransferMockMutation = updateDwollaTransferMock[0].result;
      expect(updateDwollaTransferMockMutation).toHaveBeenCalled();
    });
  });

  it("as Admin, clicking on the Retry payment button should open up modal with correct amount and expense count", async () => {
    jest.spyOn(expenseHubExpenseDetailsHistory, "push");
    const { getAllByRole } = render(
      <TestComponent
        history={expenseHubExpenseDetailsHistory}
        path={EXPENSEHUB_EXPENSE_DETAILS}
        mocks={[
          ...getApprovedErrorReimbursableExpenseAsAdminMock,
          ...getTransferByExpenseMock,
          ...initiateRetryTransferMock,
          ...orgDirectReimbursmentDwollaCustomerMock,
          ...userDwollaCustomerMock,
        ]}
        authUser={{ ...authUserWithReimbursementsMock }}
      />,
    );

    await waitFor(async () => {
      const [RetryPaymentButton] = getAllByRole("button", {
        name: /Retry payment/i,
      });
      expect(RetryPaymentButton).toBeInTheDocument();
      expect(RetryPaymentButton).toBeEnabled();
      fireEvent.click(RetryPaymentButton);
    });

    const modal = await screen.findByText("Are you sure you want to retry payment?");
    expect(modal).toBeInTheDocument();
    expect(
      await screen.findByText("4 expenses with payment error statuses totaling $50.85", {
        exact: false,
      }),
    ).toBeInTheDocument();
  });

  it("retry button should not be visible if failure occurs for a spender which is archived. Mark Indirect, Send Back, and Archive buttons should be visible.", async () => {
    jest.spyOn(expenseHubExpenseDetailsHistory, "push");

    render(
      <TestComponent
        history={expenseHubExpenseDetailsHistory}
        path={EXPENSEHUB_EXPENSE_DETAILS}
        mocks={[
          ...getApprovedErrorReimbursableExpenseAsAdminMock,
          ...orgDirectReimbursmentDwollaCustomerMock,
          ...userDwollaCustomerMock,
        ]}
        authUser={{
          ...authUserWithReimbursementsMock,
          toggles: [
            FeatureFlags.REIMBURSEMENTS,
            FeatureFlags.UNARCHIVE_EXPENSE,
            FeatureFlags.REIMBURSEMENTS_USER_POLICY,
          ],
        }}
      />,
    );

    const MarkPaidIndirectButton = await screen.findByRole("button", {
      name: /Mark Paid - Indirect/i,
    });
    expect(MarkPaidIndirectButton).toBeInTheDocument();
    const archiveButton = await screen.findByRole("button", {
      name: /Archive expense/i,
    });
    expect(archiveButton).toBeInTheDocument();
    const sendBackButton = await screen.findByRole("button", {
      name: /Send back/i,
    });
    expect(sendBackButton).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Retry payment/i })).not.toBeInTheDocument();
  });

  it("retry button should not be visible if failure occurs for a spender which has user reimbursement policy of indirect. Mark Indirect, Send Back, and Archive buttons should be visible.", async () => {
    jest.spyOn(expenseHubExpenseDetailsHistory, "push");

    render(
      <TestComponent
        history={expenseHubExpenseDetailsHistory}
        path={EXPENSEHUB_EXPENSE_DETAILS}
        mocks={[
          ...getApprovedErrorReimbursableExpenseAsAdminMock,
          ...orgDirectReimbursmentDwollaCustomerMock,
          ...userDwollaCustomerMock,
        ]}
        authUser={{
          ...authUserWithReimbursementsMock,
          toggles: [
            FeatureFlags.REIMBURSEMENTS,
            FeatureFlags.UNARCHIVE_EXPENSE,
            FeatureFlags.REIMBURSEMENTS_USER_POLICY,
          ],
        }}
      />,
    );

    const MarkPaidIndirectButton = await screen.findByRole("button", {
      name: /Mark Paid - Indirect/i,
    });
    expect(MarkPaidIndirectButton).toBeInTheDocument();
    const archiveButton = await screen.findByRole("button", {
      name: /Archive expense/i,
    });
    expect(archiveButton).toBeInTheDocument();
    const sendBackButton = await screen.findByRole("button", {
      name: /Send back/i,
    });
    expect(sendBackButton).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Retry payment/i })).not.toBeInTheDocument();
  });
});
