import { beforeEach, describe, expect, it } from "vitest";

import { Time, type IUser } from "@core/common";

import {
  createMongoInstance,
  createReimbursableExpense,
  ctx,
  EventBus,
  Expenses,
  Receipts,
  setOrgDirectReimbursablePolicy,
  setup,
  testET,
  testUsers,
  Transfers,
} from "./setup-unit-tests";

enum TransferStatus {
  unpaid = "Unpaid",
  paidDirect = "Paid - Direct",
  paidIndirect = "Paid - Indirect",
  pending = "Pending Payment",
  cancelled = "Payment Cancelled",
  error = "Payment Error",
  requested = "Payment Requested",
}

/**
 * setupEachTransferStatus sets up one expense and one transaction for each transfer status
 * (except unpaid, which will have only an expense). It will return the id of the expense which
 * corresponds to the given status.
 * @param user the user to associate each expense with
 * @param status the status of the expense whose ID should be returned
 */
async function setupEachTransferByStatus(user: IUser, status: TransferStatus): Promise<string> {
  let finalId: string;
  await Transfers.createTransferCollection();

  // create a transfer for each possible transfer status
  for (const transferStatus of Object.values(TransferStatus)) {
    const expenseId = await createReimbursableExpense({
      user,
      expenseStatus: "approved",
      daysReimbursementScheduled: 0,
      amount: 100,
    });

    if (transferStatus === status) finalId = expenseId;

    if (transferStatus !== TransferStatus.unpaid) {
      await Transfers.addTransferWithExpense(user, expenseId, transferStatus);
    }
  }

  // @ts-expect-error TS2454
  return finalId;
}

const getAndVerifyBatchedUserExpensesIDs = async (expenseFinderResponse) => {
  const batchedUserExpenseIDs = {};
  for (const batchedUser of expenseFinderResponse) {
    batchedUserExpenseIDs[batchedUser.userID] = [];

    for (const item of batchedUser.expenses) {
      batchedUserExpenseIDs[batchedUser.userID].push(item.ID);
      const response = await Expenses.getByID(item.ID, 200);
      const expense = response.body;
      expect(expense.fields?.reimbursement?.status).to.equal("Unpaid");
      expect(expense.fields?.reimbursement?.scheduledPaymentDateTime).to.not.be.null; // TODO: Check if its a dateTime type?
    }
  }

  return batchedUserExpenseIDs;
};

describe("Reimbursement expenses", { sequential: true }, () => {
  setup();

  beforeEach(async () => {
    // Drop and re-create dynamo tables
    await createMongoInstance(ctx);
  });

  describe("expense finder", function () {
    it("should never have an expense that is not approved be sent as part of a batch", async () => {
      const spenderApprovedExpenses = [
        await createReimbursableExpense({
          user: testUsers.spender,
          expenseStatus: "approved",
        }),
      ];

      // spender's unapproved expenses
      await createReimbursableExpense({
        user: testUsers.spender,
        expenseStatus: "unsubmitted",
      });
      await createReimbursableExpense({
        user: testUsers.spender,
        expenseStatus: "readyToSubmit",
      });
      await createReimbursableExpense({
        user: testUsers.spender,
        expenseStatus: "submitted",
      });

      const approver1ApprovedExpenses = [
        await createReimbursableExpense({
          user: testUsers.approver1,
          expenseStatus: "approved",
        }),
        await createReimbursableExpense({
          user: testUsers.approver1,
          expenseStatus: "approved",
        }),
        await createReimbursableExpense({
          user: testUsers.approver1,
          expenseStatus: "readyToPost",
        }),
      ];

      // approver1's unapproved expenses
      await createReimbursableExpense({
        user: testUsers.approver1,
        expenseStatus: "readyToSubmit",
      });
      await createReimbursableExpense({
        user: testUsers.approver1,
        expenseStatus: "unsubmitted",
      });

      const approver2ApprovedExpenses = [
        await createReimbursableExpense({
          user: testUsers.approver2,
          expenseStatus: "approved",
        }),
        await createReimbursableExpense({
          user: testUsers.approver2,
          expenseStatus: "readyToPost",
        }),
      ];

      const { orgID } = (ctx.user = testUsers.financeManager);
      const expenseFinderResponse = await Expenses.getReimbursementExpensesByOrgID({
        orgID,
        expectedStatusCode: 200,
      }).then((res) => res.body?.data);

      expect(expenseFinderResponse).to.exist;
      expect(expenseFinderResponse.length).to.equal(3);

      const batchedUserExpenseIDs = await getAndVerifyBatchedUserExpensesIDs(expenseFinderResponse);

      expect(batchedUserExpenseIDs[testUsers.spender.ID]).to.have.members(spenderApprovedExpenses);
      expect(batchedUserExpenseIDs[testUsers.approver1.ID]).to.have.members(
        approver1ApprovedExpenses,
      );
      expect(batchedUserExpenseIDs[testUsers.approver2.ID]).to.have.members(
        approver2ApprovedExpenses,
      );
    });

    it("should get reimbursment expenses that have a scheduled date time in the past, and part of the given org", async function () {
      // spender's currenly unpayable expenses
      const spenderFutureExpenses = [
        await createReimbursableExpense({
          user: testUsers.spender,
          expenseStatus: "approved",
          daysReimbursementScheduled: 2, // Payable in 2 days
        }),
      ];
      const approver1PayableExpenses = [
        await createReimbursableExpense({
          user: testUsers.approver1,
          expenseStatus: "readyToPost",
          daysReimbursementScheduled: -1, // Approved and Archived
        }),
      ];

      // approver1's unscheduled expenses
      await createReimbursableExpense({
        user: testUsers.approver1,
        expenseStatus: "submitted",
      });

      const approver2PayableExpenses = [
        await createReimbursableExpense({
          user: testUsers.approver2,
          expenseStatus: "approved",
          daysReimbursementScheduled: -2, // Payable since 2 days ago
        }),
        await createReimbursableExpense({
          user: testUsers.approver2,
          expenseStatus: "approved",
          daysReimbursementScheduled: 0,
        }),
      ];

      // approver1's currently unpayable expenses
      const approver2FutureExpenses = [
        await createReimbursableExpense({
          user: testUsers.approver2,
          expenseStatus: "approved",
          daysReimbursementScheduled: 5,
        }),
      ];

      await createReimbursableExpense({
        user: testUsers.spenderInAnotherOrg,
        expenseStatus: "approved",
        daysReimbursementScheduled: 0,
      });

      const { orgID } = (ctx.user = testUsers.financeManager);
      let expenseFinderResponse = await Expenses.getReimbursementExpensesByOrgID({
        orgID,
        expectedStatusCode: 200,
      }).then((res) => res.body?.data);

      expect(expenseFinderResponse).to.exist;
      expect(expenseFinderResponse.length).to.equal(2);

      let batchedUserExpenseIDs = await getAndVerifyBatchedUserExpensesIDs(expenseFinderResponse);

      expect(Object.prototype.hasOwnProperty.call(batchedUserExpenseIDs, testUsers.spender.ID)).to
        .be.false;
      expect(
        Object.prototype.hasOwnProperty.call(
          batchedUserExpenseIDs,
          testUsers.spenderInAnotherOrg.ID,
        ),
      ).to.be.false;
      expect(batchedUserExpenseIDs[testUsers.approver1.ID]).to.have.members(
        approver1PayableExpenses,
      );
      expect(batchedUserExpenseIDs[testUsers.approver2.ID]).to.have.members(
        approver2PayableExpenses,
      );

      // Adjusting the target date time to a further future date should now include the other expenses that had future scheduledPaymentDateTimes.
      // Now including the spender's approved expense and the approver2's second expense.
      expenseFinderResponse = await Expenses.getReimbursementExpensesByOrgID({
        orgID,
        expectedStatusCode: 200,
        targetDateTime: Time.addMilliseconds(Time.now(), 1000 * 60 * 60 * 24 * 6),
      }).then((response) => response.body?.data);

      expect(expenseFinderResponse).to.exist;
      expect(expenseFinderResponse.length).to.equal(3);

      batchedUserExpenseIDs = await getAndVerifyBatchedUserExpensesIDs(expenseFinderResponse);

      expect(
        Object.prototype.hasOwnProperty.call(
          batchedUserExpenseIDs,
          testUsers.spenderInAnotherOrg.ID,
        ),
      ).to.be.false;
      expect(batchedUserExpenseIDs[testUsers.spender.ID]).to.have.members(spenderFutureExpenses);
      expect(batchedUserExpenseIDs[testUsers.approver1.ID]).to.have.members(
        approver1PayableExpenses,
      );
      expect(batchedUserExpenseIDs[testUsers.approver2.ID]).to.have.members([
        ...approver2PayableExpenses,
        ...approver2FutureExpenses,
      ]);
    });

    it("should ignore card expenses", async function () {
      const cardExpenseResponse = await Expenses.create(
        {
          amount: 64_00,
          dateTime: Time.now(),
          // @ts-expect-error TS18047
          expenseTypeID: testET.vehicleServicesExpenseType.ID,
          merchantName: "Sobchak Security",
          purpose: "Picking up the ringer",
          isTransactionSettled: true,
        },
        200,
      );

      const cardExpenseID = cardExpenseResponse.body.ID;

      await Receipts.simulateUpload(cardExpenseID, ctx.user.orgID, ctx);
      await Expenses.submit(cardExpenseID, 200);

      // As strange as this is, there is nothing stopping us from giving a reimbursement date to an expense.
      // All that logic is controlled by the policy. The query should still not return this expense, however,
      // since it is not reimbursable.
      await EventBus.receiveReimbursementScheduled(cardExpenseID, ctx.user.orgID, Time.now());
      await EventBus.receiveEvent(cardExpenseID);

      ctx.user = testUsers.financeManager;
      await Expenses.approve(cardExpenseID, 200);

      const expenseFinderResponse = await Expenses.getReimbursementExpensesByOrgID({
        orgID: ctx.user.orgID,
        expectedStatusCode: 200,
      });

      expect(expenseFinderResponse.body.data.length).to.equal(0);
    });

    it("should only include unpaid expenses (by default)", async function () {
      const { spender: user } = testUsers;
      const expenseId = await setupEachTransferByStatus(user, TransferStatus.unpaid);
      const expenseFinderResponse = await Expenses.getReimbursementExpensesByOrgID({
        orgID: ctx.user.orgID,
        expectedStatusCode: 200,
      });

      expect(expenseFinderResponse.body.data.length).to.equal(1);
      expect(expenseFinderResponse.body.data[0].expenses.length).to.equal(1);
      expect(expenseFinderResponse.body.data[0].expenses[0].ID).to.equal(expenseId);
    });

    it("should only include expenses by a provided status", async function () {
      const { spender: user } = testUsers;
      const expenseId = await setupEachTransferByStatus(user, TransferStatus.paidDirect);
      const expenseFinderResponse = await Expenses.getReimbursementExpensesByOrgID({
        orgID: ctx.user.orgID,
        expectedStatusCode: 200,
        status: TransferStatus.paidDirect,
      });

      expect(expenseFinderResponse.body.data.length).to.equal(1);
      expect(expenseFinderResponse.body.data[0].expenses.length).to.equal(1);
      expect(expenseFinderResponse.body.data[0].expenses[0].ID).to.equal(expenseId);
    });

    it('should check that "Sent back" expense is not part of batch', async () => {
      const createdExpenseID = await createReimbursableExpense({
        user: testUsers.spender,
        expenseStatus: "approved",
      });
      const { orgID } = (ctx.user = testUsers.financeManager);

      let expenseFinderResponse = await Expenses.getReimbursementExpensesByOrgID({
        orgID,
        expectedStatusCode: 200,
      }).then((res) => res.body?.data);
      expect(expenseFinderResponse.length).to.equal(1);

      let expense = await Expenses.getByID(createdExpenseID, 200).then((res) => res.body);
      expect(expense.fields?.reimbursement?.status).to.equal("Unpaid");
      expect(expense.fields?.reimbursement?.scheduledPaymentDateTime).to.exist;

      await Expenses.sendBackExpense(createdExpenseID, 204);

      expenseFinderResponse = await Expenses.getReimbursementExpensesByOrgID({
        orgID,
        expectedStatusCode: 200,
      }).then((res) => res.body?.data);
      expect(expenseFinderResponse.length).to.equal(0);

      expense = await Expenses.getByID(createdExpenseID, 200).then((res) => res.body);
      expect(expense.fields?.reimbursement?.status).to.equal("Unpaid");
      expect(expense.fields?.reimbursement?.scheduledPaymentDateTime).to.not.exist;
    });

    it('should check that "Denied" expense is not part of batch', async () => {
      const { orgID } = testUsers.financeManager;

      const expenseID = await createReimbursableExpense({
        user: testUsers.spender,
        expenseStatus: "submitted",
      });
      const response = await Expenses.getByID(expenseID, 200);
      let expense = response.body;

      ctx.user = testUsers.financeManager;
      await Expenses.reject(expense.ID, 200);

      const expenseFinderResponse = await Expenses.getReimbursementExpensesByOrgID({
        orgID,
        expectedStatusCode: 200,
      }).then((res) => res.body?.data);
      expect(expenseFinderResponse.length).to.equal(0);

      expense = await Expenses.getByID(expenseID, 200).then((res) => res.body);
      expect(expense.fields?.reimbursement?.status).to.equal(TransferStatus.unpaid);
      expect(expense.fields?.reimbursement?.scheduledPaymentDateTime).to.not.exist;
    });

    it("should return only a given user's reimbursible expenses", async function () {
      const { spender, approver1, approver2, financeManager } = testUsers;

      const spExpenseID = await createReimbursableExpense({
        user: spender,
        expenseStatus: "approved",
        daysReimbursementScheduled: 0,
      });
      const fmExpenseID = await createReimbursableExpense({
        user: financeManager,
        expenseStatus: "approved",
        daysReimbursementScheduled: 0,
      });

      await createReimbursableExpense({
        user: approver1,
        expenseStatus: "approved",
        daysReimbursementScheduled: 0,
      });
      await createReimbursableExpense({
        user: approver2,
        expenseStatus: "approved",
        daysReimbursementScheduled: 0,
      });

      let expenseFinderResponse = await Expenses.getReimbursementExpensesByOrgID({
        orgID: spender.orgID,
        expectedStatusCode: 200,
        userID: spender.ID,
      });

      expect(expenseFinderResponse.body.data.length).to.equal(1);
      expect(expenseFinderResponse.body.data[0].expenses.length).to.equal(1);
      expect(expenseFinderResponse.body.data[0].expenses[0].ID).to.equal(spExpenseID);

      expenseFinderResponse = await Expenses.getReimbursementExpensesByOrgID({
        orgID: spender.orgID,
        expectedStatusCode: 200,
        userID: financeManager.ID,
      });

      expect(expenseFinderResponse.body.data.length).to.equal(1);
      expect(expenseFinderResponse.body.data[0].expenses.length).to.equal(1);
      expect(expenseFinderResponse.body.data[0].expenses[0].ID).to.equal(fmExpenseID);
    });

    // This test is specific to a bug that was fixed in: CV3-22340
    it("should use the correct transfer status of a retried expense", async function () {
      const { spender } = testUsers;
      const expenseAmounts = 50_00;
      const expenses = [
        await createReimbursableExpense({
          user: spender,
          expenseStatus: "approved",
        }),
        await createReimbursableExpense({
          user: spender,
          expenseStatus: "approved",
        }),
        await createReimbursableExpense({
          user: spender,
          expenseStatus: "approved",
        }),
      ].map((ID) => ({ ID, amount: expenseAmounts }));

      // initially, all these expenses should be reimbursible
      let expenseFinderResponse = await Expenses.getReimbursementExpensesByOrgID({
        orgID: spender.orgID,
        expectedStatusCode: 200,
      });
      expect(expenseFinderResponse.body.data?.[0]?.expenses.length).to.equal(3);

      // @ts-expect-error TS2532
      const sentBackExpenseID = expenses[1].ID;

      await Transfers.addTransferWithExpenses(spender, expenses, TransferStatus.error);

      // Once they are part of a failed transfer, none should be returned anymore
      expenseFinderResponse = await Expenses.getReimbursementExpensesByOrgID({
        orgID: spender.orgID,
        expectedStatusCode: 200,
      });
      expect(expenseFinderResponse.body.data.length).to.equal(0);

      await Expenses.sendBackExpense(sentBackExpenseID, 204);
      await Expenses.submit(sentBackExpenseID, 200);

      // When one of the expenses has been sent back and resubmitted, it should still be in 'Payment Error'
      // and should not be included in the expense finder result.
      expenseFinderResponse = await Expenses.getReimbursementExpensesByOrgID({
        orgID: spender.orgID,
        expectedStatusCode: 200,
      });
      expect(expenseFinderResponse.body.data.length).to.equal(0);
    });
  });

  describe("/v3.0/{expenseID} (injectReimbursementStatus)", function () {
    beforeEach(async function () {
      await Transfers.createTransferCollection();
    });

    it("should include the specific transfer error when called by a finance manager", async function () {
      const { spender, financeManager } = testUsers;
      const expenseID = await createReimbursableExpense({
        user: spender,
        expenseStatus: "approved",
      });
      const transferError = {
        code: "TestFailure",
        description: "This failed for testing purposes",
        explanation: "",
      };

      await Transfers.addTransferWithExpense(
        spender,
        expenseID,
        TransferStatus.error,
        transferError,
      );

      ctx.user = financeManager;

      const { body: expense } = await Expenses.getByID(expenseID, 200);

      expect(expense.fields.reimbursement.errorMessage).to.equal(transferError.description);
    });

    it("should hide the specific error and return a general error message when called by a spender", async function () {
      const { spender } = testUsers;
      const expenseID = await createReimbursableExpense({
        user: spender,
        expenseStatus: "approved",
      });
      const transferError = {
        code: "TestFailure",
        description: "This failed for testing purposes",
        explanation: "",
      };

      await Transfers.addTransferWithExpense(
        spender,
        expenseID,
        TransferStatus.error,
        transferError,
      );

      ctx.user = spender;

      const { body: expense } = await Expenses.getByID(expenseID, 200);

      expect(expense.fields.reimbursement.errorMessage).to.equal(
        "An error occurred processing this payment.",
      );
    });

    ["Paid - Direct", "Paid - Indirect"].forEach((transferStatus) =>
      it(`Shouldn't change ${transferStatus} status after archiving and unarchiving expense`, async () => {
        const request: any = {
          dateTime: Time.now(),
          // @ts-expect-error TS18047
          expenseTypeID: testET.fuelExpenseType.ID,
          isOOP: true,
          merchantName: "Arco",
          purpose: "Gas",
          fields: {
            reimbursement: {
              isOrgDirectPolicy: true,
              isReimbursable: true,
            },
          },
        };

        setOrgDirectReimbursablePolicy(true);
        ctx.user = testUsers.spender;
        let response = await Expenses.create(request, 200);

        const expenseID = response.body.ID;

        await Expenses.submit(expenseID, 200);

        await EventBus.receiveReimbursementScheduled(expenseID, ctx.user.orgID);
        await EventBus.receiveEvent(expenseID);

        ctx.user = testUsers.financeManager;
        await Expenses.approveAsRole(expenseID, "FM", 200);

        let expenseFinderResponse = await Expenses.getReimbursementExpensesByOrgID({
          orgID: "00000000-0000-0000-0000-000000000000",
          expectedStatusCode: 200,
        });
        let spenderTransfers = expenseFinderResponse.body.data.filter(
          (item) => item.userID === testUsers.spender.ID,
        );
        expect(spenderTransfers).to.exist;
        expect(spenderTransfers.length).to.equal(1);
        const isExpenseInResponse = spenderTransfers[0].expenses.some(
          (expense) => expense.ID === expenseID,
        );
        expect(isExpenseInResponse).to.be.true;

        await Transfers.addTransferWithExpense(ctx.user, expenseID, transferStatus);
        await Expenses.archive(expenseID, 200);
        response = await Expenses.getByID(response.body.ID, 200, "readyToPost");

        expect(response.body.fields.reimbursement.scheduledPaymentDateTime).to.exist;
        const { status } = response.body.fields.reimbursement;
        expect(status).to.equal(transferStatus);

        await Expenses.unarchive(expenseID, 204);
        const { body } = await Expenses.getByID(response.body.ID, 200, "approved");

        const { scheduledPaymentDateTime } = body.fields.reimbursement;

        expect(scheduledPaymentDateTime).to.exist;
        expect(body.fields.reimbursement.status).to.equal(transferStatus);

        expenseFinderResponse = await Expenses.getReimbursementExpensesByOrgID({
          orgID: "00000000-0000-0000-0000-000000000000",
          expectedStatusCode: 200,
        });
        spenderTransfers = expenseFinderResponse.body.data.filter(
          (item) => item.userID === testUsers.spender.ID,
        );
        expect(spenderTransfers.length).to.equal(0);
      }),
    );
  });
});
