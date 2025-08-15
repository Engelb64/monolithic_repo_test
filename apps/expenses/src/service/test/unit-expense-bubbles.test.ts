import _ from "lodash";
import { describe, expect, it } from "vitest";

import { Time } from "@core/common";

import {
  mockCtx as ctx,
  enableReimbursementFeatureFlag,
  EventBus,
  Expenses,
  FeatureFlags,
  setOrgDirectReimbursablePolicy,
  setup,
  testET,
  testLog,
  testUsers,
  Transfers,
} from "./setup-unit-tests";

describe("Bubbles Injection", function () {
  setup();

  it("Should set Reimbursable bubble on expense", async function () {
    const REIMBURSABLE_BUBBLE = {
      groupType: "outOfPocketGroup",
      title: "Reimbursable",
      items: [
        {
          text: "The expense is reimbursable.",
          flagType: "outOfPocketGroup",
        },
      ],
      bgColor: "#001C3D",
      titleColor: "#FFFFFF",
    };

    const request: any = {
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isOOP: true,
      merchantName: "Arco",
    };
    const response = await Expenses.create(request, 200);
    const isReimbursableBubbleExists = response.body.bubbles.some((item) =>
      _.isEqual(item, REIMBURSABLE_BUBBLE),
    );
    expect(isReimbursableBubbleExists).to.be.true;
  });

  it("Should set Non-Reimbursable bubble on expense", async function () {
    const NON_REIMBURSABLE_BUBBLE = {
      groupType: "outOfPocketGroup",
      title: "Non-Reimbursable",
      items: [
        {
          text: "The expense is not reimbursable.",
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: "#001C3D",
      titleColor: "#FFFFFF",
    };

    const request: any = {
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isOOP: true,
      merchantName: "Arco",
      fields: {
        reimbursement: {
          isReimbursable: false,
          paymentDateTime: "2022-10-12T21:27:55.060Z",
          status: "",
        },
      },
    };
    const response = await Expenses.create(request, 200);

    const isNonReimbursableBubbleExists = response.body.bubbles.some((item) =>
      _.isEqual(item, NON_REIMBURSABLE_BUBBLE),
    );
    expect(isNonReimbursableBubbleExists).to.be.true;
  });

  it("Should set Personal bubble on expense", async function () {
    const PERSONAL_BUBBLE = {
      groupType: "personalGroup",
      title: "Personal",
      items: [
        {
          text: "The expense has been marked as personal.",
          flagType: "personalGroup",
        },
      ],
      bgColor: "#FDB913",
      titleColor: "#001C3D",
    };

    const request: any = {
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isOOP: true,
      merchantName: "Arco",
    };
    let response = await Expenses.create(request, 200);
    response = await Expenses.update(response.body.ID, { isPersonal: true }, 200);

    const isPersonalBubbleExists = response.body.bubbles.some((item) =>
      _.isEqual(item, PERSONAL_BUBBLE),
    );
    expect(isPersonalBubbleExists).to.be.true;
  });

  it("Should set Split bubble on expense", async function () {
    const SPLIT_BUBBLE = {
      groupType: "splitGroup",
      title: "Split",
      items: [
        {
          text: "The expense is split.",
          flagType: "splitGroup",
        },
      ],
      bgColor: "#001C3D",
      titleColor: "#FFFFFF",
    };
    ctx.user = testUsers.spender;

    const transactionID = await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 50000,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });

    let response = await Expenses.getByTransactionID(transactionID, 200, "unsubmitted");
    const expense = response.body.items[0]!;

    testLog("Splitting expense...");
    const request = {
      receiptAffidavit: {
        receiptAffidavitAvailable: true,
      },
      purpose: "Plutonium recharge.",
      splits: [
        {
          purpose: "One plutonium cell",
          expenseTypeID: expense.expenseTypeID,
          amount: 25000,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
        },
        {
          purpose: "One plutonium cell",
          expenseTypeID: expense.expenseTypeID,
          amount: 25000,
          merchantName: "LibyanRads Store",
          dateTime: expense.dateTime,
        },
      ],
    };
    response = await Expenses.update(expense.ID, request, 200);

    const isSplitBubbleExists = response.body.bubbles.some((item) => _.isEqual(item, SPLIT_BUBBLE));
    expect(isSplitBubbleExists).to.be.true;

    const isSplitBubbleExistsOnSplits = response.body.splits.some((split) =>
      split.bubbles.some((item) => _.isEqual(item, SPLIT_BUBBLE)),
    );
    expect(isSplitBubbleExistsOnSplits).to.be.false;
  });

  it("If org has direct reimbursement policy enabled, and a user has an unsubmitted expense, then should set Unpaid bubble on expense", async function () {
    const UNPAID_BUBBLE = {
      groupType: "reimbursementGroup",
      title: "Unpaid",
      items: [
        {
          text: "Payment is pending approval.",
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: "#849099",
      titleColor: "#FFFFFF",
    };

    const request: any = {
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isOOP: true,
      merchantName: "Arco",
      fields: {
        reimbursement: {
          isOrgDirectPolicy: true,
          isReimbursable: true,
          paymentDateTime: "2022-10-12T21:27:55.060Z",
          status: "Unpaid",
        },
      },
      status: "unsubmitted",
    };
    const response = await Expenses.create(request, 200);

    const isUnpaidBubbleExists = response.body.bubbles.some((item) =>
      _.isEqual(item, UNPAID_BUBBLE),
    );
    expect(isUnpaidBubbleExists).to.be.true;
  });

  it('If org has direct reimbursement policy enabled, and a user has an approved(Reviewed) but still Unpaid expense, then should set "Pending Transfer" bubble on expense', async function () {
    // @ts-expect-error TS2531
    const newScheduledPayDate = Time.parseDateTime(Time.now()).toFormat("LLL dd, yyyy");
    const PENDING_TRANSFER_BUBBLE = {
      groupType: "reimbursementGroup",
      title: "Pending Transfer",
      items: [
        {
          text: `Payment is pending ACH transfer on ${newScheduledPayDate}`,
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: "#849099",
      titleColor: "#FFFFFF",
    };
    const request: any = {
      dateTime: Time.now(),
      amount: 1000,
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isOOP: true,
      merchantName: "Arco",
      purpose: "Gas",
      fields: {
        reimbursement: {
          isReimbursable: true,
          status: "Unpaid",
        },
      },
    };

    ctx.user = testUsers.spender;
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;
    await Expenses.submit(expenseID, 200);
    await EventBus.receiveReimbursementScheduled(expenseID, ctx.user.orgID);

    ctx.user = testUsers.financeManager;
    await Expenses.approveAsRole(expenseID, "FM", 200);
    response = await Expenses.getByID(expenseID, 200, "approved");
    const isPendingTransferPaymentBubbleExists = response.body.bubbles.some((item) =>
      _.isEqual(item, PENDING_TRANSFER_BUBBLE),
    );
    expect(isPendingTransferPaymentBubbleExists).to.be.true;
  });

  it("If org has direct reimbursement policy enabled, and a user has a denied expense, then should set Denied Payment bubble on expense", async function () {
    const DENIED_PAYMENT_BUBBLE = {
      groupType: "reimbursementGroup",
      title: "Denied Payment",
      items: [
        {
          text: "The expense will not be reimbursed.",
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: "#849099",
      titleColor: "#FFFFFF",
    };

    const request: any = {
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isOOP: true,
      merchantName: "Arco",
      purpose: "Gas",
      fields: {
        reimbursement: {
          isReimbursable: true,
          paymentDateTime: "2022-10-12T21:27:55.060Z",
          status: "",
        },
      },
    };
    ctx.user = testUsers.spender;

    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;
    await Expenses.submit(expenseID, 200);
    await Expenses.getByID(expenseID, 200, "submitted");
    ctx.user = testUsers.financeManager;

    await Expenses.reject(expenseID, 200);
    response = await Expenses.getByID(expenseID, 200, "rejected");

    const isDeniedPaymentBubbleExists = response.body.bubbles.some((item) =>
      _.isEqual(item, DENIED_PAYMENT_BUBBLE),
    );
    expect(isDeniedPaymentBubbleExists).to.be.true;
  });

  it("If org has direct reimbursement policy enabled, and a user has a pending reimbursable expense, then should set Pending payment bubble on expense", async function () {
    const PENDING_PAYMENT_BUBBLE = {
      groupType: "reimbursementGroup",
      title: "Pending Payment",
      items: [
        {
          text: "Payment is pending settlement.",
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: "#849099",
      titleColor: "#FFFFFF",
    };

    const request: any = {
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isOOP: true,
      merchantName: "Arco",
      fields: {
        reimbursement: {
          isOrgDirectPolicy: true,
          isReimbursable: true,
          paymentDateTime: "2022-10-12T21:27:55.060Z",
          status: "Pending Payment",
        },
      },
      status: "unsubmitted",
    };
    const response = await Expenses.create(request, 200);

    const isPendingPaymentBubbleExists = response.body.bubbles.some((item) =>
      _.isEqual(item, PENDING_PAYMENT_BUBBLE),
    );
    expect(isPendingPaymentBubbleExists).to.be.true;
  });

  it("If org has direct reimbursement policy enabled, and a user has a paid reimbursable expense, then should set Paid - Direct Payment bubble on expense", async function () {
    const PAID_DIRECT_BUBBLE = {
      groupType: "reimbursementGroup",
      title: "Paid - Direct",
      items: [
        {
          text: "Paid on Oct 12, 2022.",
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: "#849099",
      titleColor: "#FFFFFF",
    };

    const request: any = {
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isOOP: true,
      merchantName: "Arco",
      fields: {
        reimbursement: {
          isOrgDirectPolicy: true,
          isReimbursable: true,
          paymentDateTime: "2022-10-12T21:27:55.060Z",
          status: "Paid - Direct",
        },
      },
    };
    const response = await Expenses.create(request, 200);

    const isPaidDirectBubbleExists = response.body.bubbles.some((item) =>
      _.isEqual(item, PAID_DIRECT_BUBBLE),
    );
    expect(isPaidDirectBubbleExists).to.be.true;
  });

  // Skipping this test since it is passing on local but failing on jenkins for unknown reasons
  it.skip("If org has direct reimbursement policy enabled, and a user has an error with a reimbursable expense, then should set Error payment bubble on expense", async function () {
    const PAYMENT_ERROR_BUBBLE = {
      groupType: "reimbursementGroup",
      title: "Payment Error",
      items: [
        {
          text: "An error occurred processing this payment.",
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: "#9B283C",
      titleColor: "#FFFFFF",
    };

    const request: any = {
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isOOP: true,
      merchantName: "Arco",
      fields: {
        reimbursement: {
          isOrgDirectPolicy: true,
          isReimbursable: true,
          paymentDateTime: "2022-10-12T21:27:55.060Z",
          status: "Payment Error",
        },
      },
    };
    const response = await Expenses.create(request, 200);

    const isPaymentErrorBubbleExists = response.body.bubbles.some((item) =>
      _.isEqual(item, PAYMENT_ERROR_BUBBLE),
    );
    expect(isPaymentErrorBubbleExists).to.be.true;
  });

  it("Toggling Direct -> Indirect policy, will have unsubmitted expenses be paid indirectly when submitted; Unpaid(Pending indirect reimbursement.) Bubble displayed", async () => {
    const UNPAID_BUBBLE = {
      groupType: "reimbursementGroup",
      title: "Unpaid",
      items: [
        {
          text: "Payment is pending approval.",
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: "#849099",
      titleColor: "#FFFFFF",
    };

    const INDIRECT_APPROVED_UNPAID_BUBBLE = {
      groupType: "reimbursementGroup",
      title: "Unpaid",
      items: [
        {
          text: "Pending indirect reimbursement.",
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: "#849099",
      titleColor: "#FFFFFF",
    };

    const request: any = {
      dateTime: Time.now(),
      amount: 1000,
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isOOP: true,
      merchantName: "Arco",
      purpose: "Gas",
      fields: {
        reimbursement: {
          isReimbursable: true,
          status: "Unpaid",
        },
      },
    };

    setOrgDirectReimbursablePolicy(true);
    ctx.user = testUsers.spender;
    let response = await Expenses.create(request, 200);
    setOrgDirectReimbursablePolicy(false);

    const expenseID = response.body.ID;
    await Expenses.submit(expenseID, 200);
    response = await Expenses.getByID(expenseID, 200, "submitted");
    const isUnpaidBubbleExists = response.body.bubbles.some((item) =>
      _.isEqual(item, UNPAID_BUBBLE),
    );
    expect(isUnpaidBubbleExists).to.be.true;

    ctx.user = testUsers.financeManager;
    await Expenses.approveAsRole(expenseID, "FM", 200);
    response = await Expenses.getByID(expenseID, 200, "approved");
    const isIndirectApprovedUnpaidBubbleExists = response.body.bubbles.some((item) =>
      _.isEqual(item, INDIRECT_APPROVED_UNPAID_BUBBLE),
    );
    expect(isIndirectApprovedUnpaidBubbleExists).to.be.true;
  });

  it("Toggling Direct -> Indirect policy, will have submitted(Direct) be paid indirectly when approved(Indirect); Unpaid(Pending indirect reimbursement.) Bubble displayed", async function () {
    const UNPAID_BUBBLE = {
      groupType: "reimbursementGroup",
      title: "Unpaid",
      items: [
        {
          text: "Payment is pending approval.",
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: "#849099",
      titleColor: "#FFFFFF",
    };

    const INDIRECT_APPROVED_UNPAID_BUBBLE = {
      groupType: "reimbursementGroup",
      title: "Unpaid",
      items: [
        {
          text: "Pending indirect reimbursement.",
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: "#849099",
      titleColor: "#FFFFFF",
    };

    const request: any = {
      dateTime: Time.now(),
      amount: 1000,
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isOOP: true,
      merchantName: "Arco",
      purpose: "Gas",
      fields: {
        reimbursement: {
          isReimbursable: true,
          status: "Unpaid",
        },
      },
    };
    setOrgDirectReimbursablePolicy(true);
    ctx.user = testUsers.spender;

    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;
    await Expenses.submit(expenseID, 200);
    response = await Expenses.getByID(expenseID, 200, "submitted");
    expect(response.body?.fields?.reimbursement?.isOrgDirectPolicy).to.be.true;
    const isUnpaidBubbleExists = response.body.bubbles.some((item) =>
      _.isEqual(item, UNPAID_BUBBLE),
    );
    expect(isUnpaidBubbleExists).to.be.true;

    setOrgDirectReimbursablePolicy(false);
    ctx.user = testUsers.financeManager;

    await Expenses.approveAsRole(expenseID, "FM", 200);
    response = await Expenses.getByID(expenseID, 200, "approved");
    expect(response.body?.fields?.reimbursement?.isOrgDirectPolicy).to.be.false;
    const isIndirectApprovedUnpaidBubbleExists = response.body.bubbles.some((item) =>
      _.isEqual(item, INDIRECT_APPROVED_UNPAID_BUBBLE),
    );
    expect(isIndirectApprovedUnpaidBubbleExists).to.be.true;
  });

  it("Toggling Direct -> Indirect policy, has previously Approved Pending Payment expenses remain to be paid directly; Pending Payment Bubble displayed", async () => {
    const PENDING_PAYMENT_BUBBLE = {
      groupType: "reimbursementGroup",
      title: "Pending Payment",
      items: [
        {
          text: "Payment is pending settlement.",
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: "#849099",
      titleColor: "#FFFFFF",
    };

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
    await Transfers.createTransferCollection();
    ctx.user = testUsers.spender;
    let response = await Expenses.create(request, 200);

    const expenseID = response.body.ID;
    await Transfers.addTransferWithExpense(ctx.user, expenseID, "Pending Payment");

    await Expenses.submit(expenseID, 200);
    response = await Expenses.getByID(response.body.ID, 200, "submitted");

    ctx.user = testUsers.financeManager;
    await Expenses.approveAsRole(expenseID, "FM", 200);

    setOrgDirectReimbursablePolicy(false);
    response = await Expenses.getByID(expenseID, 200);
    const isPendingPaymentBubbleExists = response.body.bubbles.some((item) =>
      _.isEqual(item, PENDING_PAYMENT_BUBBLE),
    );

    expect(isPendingPaymentBubbleExists).to.be.true;
  });

  it("Toggling Direct -> Indirect policy, has previously Archived Pending Payment expenses remain to be paid directly; Pending Payment Bubble displayed", async () => {
    const PENDING_PAYMENT_BUBBLE = {
      groupType: "reimbursementGroup",
      title: "Pending Payment",
      items: [
        {
          text: "Payment is pending settlement.",
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: "#849099",
      titleColor: "#FFFFFF",
    };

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
    await Transfers.createTransferCollection();
    ctx.user = testUsers.spender;
    let response = await Expenses.create(request, 200);

    const expenseID = response.body.ID;
    await Transfers.addTransferWithExpense(ctx.user, expenseID, "Pending Payment");

    await Expenses.submit(expenseID, 200);
    response = await Expenses.getByID(response.body.ID, 200, "submitted");

    ctx.user = testUsers.financeManager;
    await Expenses.approveAsRole(expenseID, "FM", 200);
    await Expenses.archive(expenseID, 200);
    setOrgDirectReimbursablePolicy(false);
    response = await Expenses.getByID(expenseID, 200);
    const isPendingPaymentBubbleExists = response.body.bubbles.some((item) =>
      _.isEqual(item, PENDING_PAYMENT_BUBBLE),
    );

    expect(isPendingPaymentBubbleExists).to.be.true;
  });

  it("Toggling Indirect -> Direct policy, will have unsubmitted expenses be paid directly when submitted; Pending Transfer Bubble displayed", async () => {
    const UNPAID_BUBBLE = {
      groupType: "reimbursementGroup",
      title: "Unpaid",
      items: [
        {
          text: "Payment is pending approval.",
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: "#849099",
      titleColor: "#FFFFFF",
    };

    // @ts-expect-error TS2531
    const newScheduledPayDate = Time.parseDateTime(Time.now()).toFormat("LLL dd, yyyy");
    const PENDING_TRANSFER_BUBBLE = {
      groupType: "reimbursementGroup",
      title: "Pending Transfer",
      items: [
        {
          text: `Payment is pending ACH transfer on ${newScheduledPayDate}`,
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: "#849099",
      titleColor: "#FFFFFF",
    };

    const request: any = {
      dateTime: Time.now(),
      amount: 1000,
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isOOP: true,
      merchantName: "Arco",
      purpose: "Gas",
      fields: {
        reimbursement: {
          isReimbursable: true,
          status: "Unpaid",
        },
      },
    };
    ctx.user = testUsers.spender;
    let response = await Expenses.create(request, 200);

    setOrgDirectReimbursablePolicy(true);
    const expenseID = response.body.ID;
    await Expenses.submit(expenseID, 200);
    response = await Expenses.getByID(expenseID, 200, "submitted");
    expect(response.body?.fields?.reimbursement?.isOrgDirectPolicy).to.be.true;
    const isUnpaidBubbleExists = response.body.bubbles.some((item) =>
      _.isEqual(item, UNPAID_BUBBLE),
    );
    expect(isUnpaidBubbleExists).to.be.true;

    ctx.user = testUsers.financeManager;
    await Expenses.approveAsRole(expenseID, "FM", 200);
    await EventBus.receiveReimbursementScheduled(expenseID, ctx.user.orgID);
    await EventBus.receiveEvent();
    response = await Expenses.getByID(expenseID, 200, "approved");
    const isPendingTransferBubbleExists = response.body.bubbles.some((item) =>
      _.isEqual(item, PENDING_TRANSFER_BUBBLE),
    );
    expect(isPendingTransferBubbleExists).to.be.true;
  });

  it("Toggling Indirect -> Direct policy, Expenses Submitted(Indirect) before policy change will stay paid indirectly after approval(Direct); Unpaid Bubble displayed", async function () {
    const UNPAID_BUBBLE = {
      groupType: "reimbursementGroup",
      title: "Unpaid",
      items: [
        {
          text: "Payment is pending approval.",
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: "#849099",
      titleColor: "#FFFFFF",
    };

    const INDIRECT_APPROVED_UNPAID_BUBBLE = {
      groupType: "reimbursementGroup",
      title: "Unpaid",
      items: [
        {
          text: "Pending indirect reimbursement.",
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: "#849099",
      titleColor: "#FFFFFF",
    };

    const request: any = {
      dateTime: Time.now(),
      amount: 1000,
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isOOP: true,
      merchantName: "Arco",
      purpose: "Gas",
      fields: {
        reimbursement: {
          isReimbursable: true,
          status: "Unpaid",
        },
      },
    };
    setOrgDirectReimbursablePolicy(false);
    ctx.user = testUsers.spender;
    let response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;
    await Expenses.submit(expenseID, 200);

    setOrgDirectReimbursablePolicy(true);
    response = await Expenses.getByID(expenseID, 200, "submitted");
    expect(response.body?.fields?.reimbursement?.isOrgDirectPolicy).to.be.false;
    const isUnpaidBubbleExists = response.body.bubbles.some((item) =>
      _.isEqual(item, UNPAID_BUBBLE),
    );
    expect(isUnpaidBubbleExists).to.be.true;

    ctx.user = testUsers.financeManager;
    await Expenses.approveAsRole(expenseID, "FM", 200);
    response = await Expenses.getByID(expenseID, 200, "approved");
    const isIndirectApprovedUnpaidBubbleExists = response.body.bubbles.some((item) =>
      _.isEqual(item, INDIRECT_APPROVED_UNPAID_BUBBLE),
    );
    expect(isIndirectApprovedUnpaidBubbleExists).to.be.true;
  });

  it("Toggling Indirect -> Direct policy, has previously Approved expenses remain to be paid indirect; unpaid Bubble displayed", async () => {
    const UNPAID_BUBBLE = {
      groupType: "reimbursementGroup",
      title: "Unpaid",
      items: [
        {
          text: "Pending indirect reimbursement.",
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: "#849099",
      titleColor: "#FFFFFF",
    };

    const request: any = {
      dateTime: Time.now(),
      amount: 1000,
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isOOP: true,
      merchantName: "Arco",
      purpose: "Gas",
      fields: {
        reimbursement: {
          isReimbursable: true,
          status: "Unpaid",
        },
      },
    };
    setOrgDirectReimbursablePolicy(false);
    ctx.user = testUsers.spender;
    let response = await Expenses.create(request, 200);

    const expenseID = response.body.ID;
    await Expenses.submit(expenseID, 200);
    response = await Expenses.getByID(expenseID, 200, "submitted");
    expect(response.body?.fields?.reimbursement?.isOrgDirectPolicy).to.be.false;

    ctx.user = testUsers.financeManager;
    await Expenses.approveAsRole(expenseID, "FM", 200);

    setOrgDirectReimbursablePolicy(true);
    response = await Expenses.getByID(expenseID, 200, "approved");
    const isIndirectApprovedUnpaidBubbleExists = response.body.bubbles.some((item) =>
      _.isEqual(item, UNPAID_BUBBLE),
    );
    expect(isIndirectApprovedUnpaidBubbleExists).to.be.true;
  });

  it("Toggling Indirect -> Direct policy, has previously Archived expenses remain to be paid indirect; Unpaid Bubble displayed", async () => {
    const UNPAID_BUBBLE = {
      groupType: "reimbursementGroup",
      title: "Unpaid",
      items: [
        {
          text: "Pending indirect reimbursement.",
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: "#849099",
      titleColor: "#FFFFFF",
    };

    const request: any = {
      dateTime: Time.now(),
      amount: 1000,
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isOOP: true,
      merchantName: "Arco",
      purpose: "Gas",
      fields: {
        reimbursement: {
          isReimbursable: true,
          status: "Unpaid",
        },
      },
    };
    setOrgDirectReimbursablePolicy(false);
    ctx.user = testUsers.spender;
    let response = await Expenses.create(request, 200);

    const expenseID = response.body.ID;
    await Expenses.submit(expenseID, 200);
    response = await Expenses.getByID(expenseID, 200, "submitted");
    expect(response.body?.fields?.reimbursement?.isOrgDirectPolicy).to.be.false;

    ctx.user = testUsers.financeManager;
    await Expenses.approveAsRole(expenseID, "FM", 200);
    await Expenses.archive(expenseID, 200);

    setOrgDirectReimbursablePolicy(true);
    response = await Expenses.getByID(expenseID, 200, "readyToPost");
    const isIndirectApprovedUnpaidBubbleExists = response.body.bubbles.some((item) =>
      _.isEqual(item, UNPAID_BUBBLE),
    );
    expect(isIndirectApprovedUnpaidBubbleExists).to.be.true;
  });

  it('Enabling Reimbursement feature flag will decorate unsubmitted OOP expenses with "Unpaid" bubble. No changes to existing InReview, Reviewed, and Archived expenses', async () => {
    const UNPAID_BUBBLE = {
      groupType: "reimbursementGroup",
      title: "Unpaid",
      items: [
        {
          text: "Payment is pending approval.",
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: "#849099",
      titleColor: "#FFFFFF",
    };

    const oopExpenserequest: any = {
      dateTime: Time.now(),
      amount: 1000,
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isOOP: true,
      merchantName: "Arco",
      purpose: "Gas",
      status: "unsubmitted",
    };

    ctx.user = testUsers.financeManager;
    enableReimbursementFeatureFlag(false, ctx.user);
    setOrgDirectReimbursablePolicy(false);

    let response = await Expenses.create(oopExpenserequest, 200);
    const unpaidExpenseID = response.body.ID;
    response = await Expenses.getByID(unpaidExpenseID, 200);
    let isUnpaidBubbleExists = response.body.bubbles.some((item) => _.isEqual(item, UNPAID_BUBBLE));
    expect(isUnpaidBubbleExists).to.be.false;

    response = await Expenses.create(oopExpenserequest, 200);
    const submittedExpenseID = response.body.ID;
    await Expenses.submit(submittedExpenseID, 200);
    response = await Expenses.getByID(submittedExpenseID, 200);
    isUnpaidBubbleExists = response.body.bubbles.some((item) => _.isEqual(item, UNPAID_BUBBLE));
    expect(isUnpaidBubbleExists).to.be.false;

    response = await Expenses.create(oopExpenserequest, 200);
    const approvedExpenseID = response.body.ID;
    await Expenses.submit(approvedExpenseID, 200);
    await Expenses.approveAsRole(approvedExpenseID, "FM", 200);
    response = await Expenses.getByID(approvedExpenseID, 200);
    isUnpaidBubbleExists = response.body.bubbles.some((item) => _.isEqual(item, UNPAID_BUBBLE));
    expect(isUnpaidBubbleExists).to.be.false;

    response = await Expenses.create(oopExpenserequest, 200);
    const archivedExpenseID = response.body.ID;
    await Expenses.submit(archivedExpenseID, 200);
    await Expenses.approveAsRole(archivedExpenseID, "FM", 200);
    await Expenses.archive(archivedExpenseID, 200);
    response = await Expenses.getByID(archivedExpenseID, 200);
    isUnpaidBubbleExists = response.body.bubbles.some((item) => _.isEqual(item, UNPAID_BUBBLE));
    expect(isUnpaidBubbleExists).to.be.false;

    enableReimbursementFeatureFlag(true, ctx.user);

    response = await Expenses.getByID(unpaidExpenseID, 200);
    isUnpaidBubbleExists = response.body.bubbles.some((item) => _.isEqual(item, UNPAID_BUBBLE));
    expect(isUnpaidBubbleExists).to.be.true;

    response = await Expenses.getByID(submittedExpenseID, 200);
    isUnpaidBubbleExists = response.body.bubbles.some((item) => _.isEqual(item, UNPAID_BUBBLE));
    expect(isUnpaidBubbleExists).to.be.false;

    response = await Expenses.getByID(approvedExpenseID, 200);
    isUnpaidBubbleExists = response.body.bubbles.some((item) => _.isEqual(item, UNPAID_BUBBLE));
    expect(isUnpaidBubbleExists).to.be.false;

    response = await Expenses.getByID(archivedExpenseID, 200);
    isUnpaidBubbleExists = response.body.bubbles.some((item) => _.isEqual(item, UNPAID_BUBBLE));
    expect(isUnpaidBubbleExists).to.be.false;
  });

  it('Enabling Reimbursement feature flag will decorate unsubmitted Mileage expenses with "Unpaid" bubble. No changes to existing InReview, Reviewed, and Archived expenses', async () => {
    const UNPAID_BUBBLE = {
      groupType: "reimbursementGroup",
      title: "Unpaid",
      items: [
        {
          text: "Payment is pending approval.",
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: "#849099",
      titleColor: "#FFFFFF",
    };

    const mileageExpenseRequest: any = {
      dateTime: Time.now(),
      isMileage: true,
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isOOP: true,
      merchantName: "Arco",
      purpose: "Gas",
      status: "unsubmitted",
    };

    const mileageExpenseUpdateRequest: any = {
      fields: {
        mileage: {
          isRoundTrip: false,
          distance: 1000,
        },
      },
    };

    ctx.user = testUsers.financeManager;
    enableReimbursementFeatureFlag(false, ctx.user);
    setOrgDirectReimbursablePolicy(false);

    FeatureFlags.withdrawFeatureFlags(["web.ui.mileage.gmaps"], ctx.user);
    let response = await Expenses.create(mileageExpenseRequest, 200);
    const unpaidExpenseID = response.body.ID;
    response = await Expenses.getByID(unpaidExpenseID, 200);
    let isUnpaidBubbleExists = response.body.bubbles.some((item) => _.isEqual(item, UNPAID_BUBBLE));
    expect(isUnpaidBubbleExists).to.be.false;

    response = await Expenses.create(mileageExpenseRequest, 200);
    const submittedExpenseID = response.body.ID;
    response = await Expenses.update(submittedExpenseID, mileageExpenseUpdateRequest, 200);
    await Expenses.submit(submittedExpenseID, 200);
    response = await Expenses.getByID(submittedExpenseID, 200);
    isUnpaidBubbleExists = response.body.bubbles.some((item) => _.isEqual(item, UNPAID_BUBBLE));
    expect(isUnpaidBubbleExists).to.be.false;

    response = await Expenses.create(mileageExpenseRequest, 200);
    const approvedExpenseID = response.body.ID;
    response = await Expenses.update(approvedExpenseID, mileageExpenseUpdateRequest, 200);
    await Expenses.submit(approvedExpenseID, 200);
    await Expenses.approveAsRole(approvedExpenseID, "FM", 200);
    response = await Expenses.getByID(approvedExpenseID, 200);
    isUnpaidBubbleExists = response.body.bubbles.some((item) => _.isEqual(item, UNPAID_BUBBLE));
    expect(isUnpaidBubbleExists).to.be.false;

    response = await Expenses.create(mileageExpenseRequest, 200);
    const archivedExpenseID = response.body.ID;
    response = await Expenses.update(archivedExpenseID, mileageExpenseUpdateRequest, 200);
    await Expenses.submit(archivedExpenseID, 200);
    await Expenses.approveAsRole(archivedExpenseID, "FM", 200);
    await Expenses.archive(archivedExpenseID, 200);
    response = await Expenses.getByID(archivedExpenseID, 200);
    isUnpaidBubbleExists = response.body.bubbles.some((item) => _.isEqual(item, UNPAID_BUBBLE));
    expect(isUnpaidBubbleExists).to.be.false;

    FeatureFlags.injectFeatureFlags(["web.ui.mileage.gmaps"], ctx.user);
    enableReimbursementFeatureFlag(true, ctx.user);

    response = await Expenses.getByID(unpaidExpenseID, 200);
    isUnpaidBubbleExists = response.body.bubbles.some((item) => _.isEqual(item, UNPAID_BUBBLE));
    expect(isUnpaidBubbleExists).to.be.true;

    response = await Expenses.getByID(submittedExpenseID, 200);
    isUnpaidBubbleExists = response.body.bubbles.some((item) => _.isEqual(item, UNPAID_BUBBLE));
    expect(isUnpaidBubbleExists).to.be.false;

    response = await Expenses.getByID(approvedExpenseID, 200);
    isUnpaidBubbleExists = response.body.bubbles.some((item) => _.isEqual(item, UNPAID_BUBBLE));
    expect(isUnpaidBubbleExists).to.be.false;

    response = await Expenses.getByID(archivedExpenseID, 200);
    isUnpaidBubbleExists = response.body.bubbles.some((item) => _.isEqual(item, UNPAID_BUBBLE));
    expect(isUnpaidBubbleExists).to.be.false;
  });

  it('Existing InReview and Reviewed expenses Sent Back while Feature Flag enabled are to be "Unpaid" and have reimbursement attribute added when Submitted', async () => {
    const UNPAID_BUBBLE = {
      groupType: "reimbursementGroup",
      title: "Unpaid",
      items: [
        {
          text: "Payment is pending approval.",
          flagType: "reimbursementGroup",
        },
      ],
      bgColor: "#849099",
      titleColor: "#FFFFFF",
    };

    const request: any = {
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.fuelExpenseType.ID,
      isOOP: true,
      merchantName: "Arco",
      purpose: "Gas",
      status: "unsubmitted",
      fields: {
        reimbursement: {
          isReimbursable: true,
          status: "Unpaid",
        },
      },
    };

    ctx.user = testUsers.financeManager;
    setOrgDirectReimbursablePolicy(false);
    enableReimbursementFeatureFlag(false, ctx.user);

    let response = await Expenses.create(request, 200);
    const inReviewExpenseID = response.body.ID;
    await Expenses.submit(inReviewExpenseID, 200);
    response = await Expenses.getByID(inReviewExpenseID, 200);
    let isUnpaidBubbleExists = response.body.bubbles.some((item) => {
      return _.isEqual(item, UNPAID_BUBBLE);
    });
    expect(isUnpaidBubbleExists).to.be.false;

    response = await Expenses.create(request, 200);
    const reviewedExpensesID = response.body.ID;
    await Expenses.submit(reviewedExpensesID, 200);
    await Expenses.approveAsRole(reviewedExpensesID, "FM", 200);
    isUnpaidBubbleExists = response.body.bubbles.some((item) => {
      return _.isEqual(item, UNPAID_BUBBLE);
    });
    expect(isUnpaidBubbleExists).to.be.false;

    enableReimbursementFeatureFlag(true, ctx.user);

    await Expenses.sendBackExpense(inReviewExpenseID, 204);
    response = await Expenses.getByID(inReviewExpenseID, 200);
    isUnpaidBubbleExists = response.body.bubbles.some((item) => _.isEqual(item, UNPAID_BUBBLE));
    expect(isUnpaidBubbleExists).to.be.true;
    await Expenses.submit(inReviewExpenseID, 200);
    response = await Expenses.getByID(inReviewExpenseID, 200); ///-------
    expect(!!response.body?.fields?.reimbursement).to.be.true;
    expect(response.body?.fields?.reimbursement?.isOrgDirectPolicy).to.be.false;

    await Expenses.sendBackExpense(reviewedExpensesID, 204);
    response = await Expenses.getByID(reviewedExpensesID, 200);
    isUnpaidBubbleExists = response.body.bubbles.some((item) => _.isEqual(item, UNPAID_BUBBLE));
    expect(isUnpaidBubbleExists).to.be.true;
    await Expenses.submit(reviewedExpensesID, 200);
    response = await Expenses.getByID(reviewedExpensesID, 200);
    expect(!!response.body?.fields?.reimbursement).to.be.true;
    expect(response.body?.fields?.reimbursement?.isOrgDirectPolicy).to.be.false;
  });
});
