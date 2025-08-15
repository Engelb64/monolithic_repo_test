import type { IExpense, IExpenseSummary } from "@core/center-sdk";

export const mockLevel2ForexData: IExpenseSummary = {
  ID: "7b43d864-eff2-4faf-b0b1-827cbbf9bfcb",
  orgID: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
  cardToken: "336Y43D4E6",
  last4: "2790",
  controlNumber: 1234,
  idMatchNumber: "UTLSKRACPA",
  internalTransactionNumber: "T1234",
  approvalCode: 123456,
  transactionDateTime: "2021-12-20",
  postedDateTime: "2021-12-20 17:11:1",
  level2Data: {
    forex: [
      {
        foreignCurrencyCode: "EUR",
        billingCurrencyCode: "USD",
        crossBorderFee: 1500,
        exchangeRate: 1.4998,
        postedAmount: 15000,
        foreignAmount: 9000,
      },
    ],
  },
  type: "Debit",
  product: [],
};

export const mockLevel2Expense: IExpense = {
  ID: "7b43d864-eff2-4faf-b0b1-827cbbf9bfcb",
  receiptAffidavit: {
    receiptAffidavitAvailable: false,
  },
  dateTime: "2021-12-20T23:11:01.000Z",
  isApproved: false,
  customFields: {
    "country_630502c6-d08a-484e-a6ff-60c3602ff594": "Canada",
  },
  hasReceipts: false,
  status: "unsubmitted",
  requiresAttention: true,
  transactionID: "UTLSKRACPA",
  isPersonal: false,
  fields: {},
  policyID: "f698d55d-4d8f-4c70-a9e2-546815366b12",
  isOOP: false,
  isMileage: false,
  flags: [],
  isTransactionSettled: true,
  orgID: "1dde52a2-2c26-49a0-bf81-09d6aa541f12",
  expenseTypeID: "",
  splits: [],
  relatedTransactions: [
    {
      amount: 15000,
      id: "336Y43D4E6|UTLSKRACPA|123456|Posted|N|2021-12-20|17:11:1|15000",
      type: 3,
      responseCode: "00",
    },
  ],
  hasSplits: false,
  card: {
    type: "credit",
    last4: "2790",
    referenceID: "336Y43D4E6",
  },
  merchant: {
    name: "TRAV-548 SCENE4",
    categoryCode: "2344",
    ID: "e473ec6c-821f-4e2c-a38c-2948343c479f",
    rawName: "trav-548 scene4",
  },
  attendees: [],
  costCenterID: "8fe7e185-12bb-460e-87d4-9dd4ba586725",
  currentApprover: {},
  userID: "60ac04d62e7e8400681e7f04",
  userFullName: "Tetiana Test",
  postedDateTime: "2021-12-20T23:11:01.000Z",
  amount: 15000,
  isASplit: false,
  currencyCode: "USD",
  approvers: [
    {
      userFullName: "undefined undefined",
      dateTime: "2021-12-20T23:11:03.704Z",
      userID: "5f6e2da2263df60075d111cd",
      status: "conditional",
    },
  ],
  lastEventTimeStamp: "2021-12-20T23:11:03.708Z",
  approvals: [],
};
