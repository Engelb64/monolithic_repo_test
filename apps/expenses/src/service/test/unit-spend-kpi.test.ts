import { describe, expect, it } from "vitest";

import { Utils } from "@core/common";
import { Expect } from "@core/test-utils";

import { RepositoryProvider } from "../repository/RepositoryProvider";
import { SpendKPIViewType } from "../Types";
import {
  callAPI,
  mockCtx as ctx,
  Expenses,
  setup,
  TEST_ORG_ID,
  testET,
  testUsers,
} from "./setup-unit-tests";
import { spendKPIExpenses } from "./spendKPI-expenses";

const filters = {
  unsubmitted: "status[eq]:unsubmitted,pendingSettlement,readyToSubmit",
  inReview: "status[eq]:submitted",
  auditCleared: "status[eq]:submitted;isPersonal[eq]:false;flags.group.type[neq]:policyViolation",
  auditClearedWithConflict1:
    "bubbles[contains]:personal;status[eq]:submitted;isPersonal[eq]:false;flags.group.type[neq]:policyViolation",
  auditClearedWithConflict2:
    "bubbles[contains]:policyViolation;status[eq]:submitted;isPersonal[eq]:false;flags.group.type[neq]:policyViolation",
  flaggedExpenses: "status[eq]:submitted;isPersonal[eq]:true;flags.group.type[eq]:policyViolation",
  delinquent:
    "flags.type[eq]:delinquentSubmission;status[eq]:unsubmitted,pendingSettlement,readyToSubmit",
  reviewed: "status[eq]:approved,rejected",
};

const scenarios = [
  {
    user: testUsers.financeManager,
    filter: filters.auditCleared,
    id: SpendKPIViewType.AuditCleared,
    prioritizeRole: null,
    approvalStatus: null,
    expectedAmount: 193429 + 7778899, // 1235 + 20+110 + 4 + 122100+23900 + 937 + 21937+23186 + 7778899
    expectedExpenseCount: 10,
    expenseIDs: [
      "169a3ffc-376b-489f-9fa6-14ffa49656cb",
      "d2890151-693b-248c-b1d2-61cd810dc607",
      "6da6491c-7579-4be7-9e02-4a5be0396595",
      "237b3462-f129-480d-98eb-fae8bf12c136",
    ],
  },
  {
    user: testUsers.financeManager,
    filter: filters.flaggedExpenses,
    id: SpendKPIViewType.Flagged,
    prioritizeRole: null,
    approvalStatus: null,
    expectedAmount: 99153, // 107+63 + 605 + 98 + 11780 + 86500
    expectedExpenseCount: 6,
    expenseIDs: [
      "6fe3c3ac-8f51-40f4-b24c-c5ff4f75123e",
      "5e790648-3f01-40db-88e5-f9acda324b2b",
      "12b59b18-9a30-49b1-b463-0680b17fe076",
      "69fc18ea-96dd-4284-b4ba-44ffb78671b5",
      "69fc18ea-96dd-4284-b4ba-44ffb78671a4",
    ],
  },
  {
    user: testUsers.approver1,
    filter: filters.auditCleared,
    id: SpendKPIViewType.AuditCleared,
    prioritizeRole: "EA",
    approvalStatus: "pending",
    expectedAmount: 2306 + 7778899,
    expectedExpenseCount: 6,
    expenseIDs: [
      "169a3ffc-376b-489f-9fa6-14ffa49656cb",
      "d2890151-693b-248c-b1d2-61cd810dc607",
      "237b3462-f129-480d-98eb-fae8bf12c136",
    ],
  },
  {
    user: testUsers.approver1,
    filter: filters.flaggedExpenses,
    id: SpendKPIViewType.Flagged,
    prioritizeRole: "EA",
    approvalStatus: "pending",
    expectedAmount: 12653,
    expectedExpenseCount: 5,
    expenseIDs: [
      "5e790648-3f01-40db-88e5-f9acda324b2b",
      "12b59b18-9a30-49b1-b463-0680b17fe076",
      "69fc18ea-96dd-4284-b4ba-44ffb78671b5",
      "69fc18ea-96dd-4284-b4ba-44ffb78671a4",
    ],
  },
  {
    user: testUsers.financeManager,
    filter: filters.inReview,
    id: SpendKPIViewType.InReview,
    prioritizeRole: null,
    approvalStatus: null,
    expectedAmount: 292582 + 7778899,
    expectedExpenseCount: 16,
    expenseIDs: [
      "6fe3c3ac-8f51-40f4-b24c-c5ff4f75123e",
      "169a3ffc-376b-489f-9fa6-14ffa49656cb",
      "5e790648-3f01-40db-88e5-f9acda324b2b",
      "12b59b18-9a30-49b1-b463-0680b17fe076",
      "69fc18ea-96dd-4284-b4ba-44ffb78671b5",
      "69fc18ea-96dd-4284-b4ba-44ffb78671a4",
      "d2890151-693b-248c-b1d2-61cd810dc607",
      "6da6491c-7579-4be7-9e02-4a5be0396595",
      "237b3462-f129-480d-98eb-fae8bf12c136",
    ],
  },
  {
    user: testUsers.financeManager,
    filter: filters.reviewed,
    id: SpendKPIViewType.Reviewed,
    prioritizeRole: null,
    approvalStatus: null,
    expectedAmount: 82971,
    expectedExpenseCount: 1,
    expenseIDs: ["aa26e349-475f-4a40-9af4-fdf501367501"],
  },
  {
    user: testUsers.financeManager,
    filter: filters.delinquent,
    id: SpendKPIViewType.Delinquent,
    prioritizeRole: null,
    approvalStatus: null,
    expectedAmount: 1354,
    expectedExpenseCount: 1,
    expenseIDs: ["3567e749-c5db-4221-bbf5-258b21c5a83d"],
  },
  {
    user: testUsers.financeManager,
    filter: filters.auditClearedWithConflict1,
    id: SpendKPIViewType.AuditCleared,
    prioritizeRole: null,
    approvalStatus: null,
    expectedAmount: 0,
    expectedExpenseCount: 0,
    expenseIDs: [],
  },
  {
    user: testUsers.financeManager,
    filter: filters.auditClearedWithConflict2,
    id: SpendKPIViewType.AuditCleared,
    prioritizeRole: null,
    approvalStatus: null,
    expectedAmount: 0,
    expectedExpenseCount: 0,
    expenseIDs: [],
  },
];

const initExpenses = async () => {
  ctx.user = testUsers.spender;
  for (const expense of spendKPIExpenses(testUsers, testET)) {
    expense.ID = expense.ID || Utils.newID();
    expense.orgID = TEST_ORG_ID;
    expense.userID = ctx.user.ID;
    let response = await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID: expense.orgID,
      eventType: "create",
      data: expense,
    });
    Expect.exists(response);
    expect(response.ID).to.equal(expense.ID);
    response = await RepositoryProvider.getInstance(ctx).writeEventAndSnapshot({
      orgID: expense.orgID,
      eventType: "update",
      data: expense,
      snapshot: response,
    });
    Expect.exists(response);
    expect(response.ID).to.equal(expense.ID);
  }
};

describe("Spend KPI validation of data", { sequential: true }, () => {
  setup(initExpenses);

  for (const {
    approvalStatus,
    expectedAmount,
    expectedExpenseCount,
    filter,
    id,
    prioritizeRole,
    user,
  } of scenarios) {
    it(`should get expenses and SpendKPI: ${id} prioritizeRole - ${prioritizeRole}, filter - ${filter}`, async function () {
      const oldUser = ctx.user;
      ctx.user = user;

      const ACSpendKPI = await Expenses.spendKPI({
        viewID: id,
        filter,
        prioritizeRole: prioritizeRole!,
        approvalStatus: approvalStatus!,
        expectedStatusCode: 200,
      });
      Expect.exists(ACSpendKPI.body);
      expect(ACSpendKPI.body.amount).to.equal(expectedAmount);
      expect(ACSpendKPI.body.expenseCount).to.equal(expectedExpenseCount);

      ctx.user = oldUser;
    });
  }
});

describe("Spend KPI Scenarios", function () {
  setup();

  it("CV3-3423 Spend KPI endpoint should be able to query by delinquent submission", async () => {
    const filter = "isPersonal[eq]:true;flags.group.type[eq]:policyViolation";
    const request: any = { httpMethod: "GET", url: "/v3.0" };
    request.queryParams = { filter };
    const response = await callAPI(request);
    Expect.exists(response);
  });

  it("CV3-3423 Spend KPI endpoint should be able to query by delinquent submission and use Elastic", async () => {
    const filter = "isPersonal[eq]:true;flags.group.type[eq]:policyViolation";
    const request: any = { httpMethod: "GET", url: "/v3.0" };
    request.queryParams = { filter, useelastic: "true" };
    const response = await callAPI(request);
    Expect.exists(response);
  });

  it("My Approvals - Audit Cleared Tile", async () => {
    const oldUser = ctx.user;
    ctx.user = testUsers.approver1;
    const filter =
      "status[eq]:approved,rejected,readyToPost;isPersonal[eq]:false;flags.group.type[neq]:policyViolation";
    const response = await Expenses.spendKPI({
      viewID: "audit-cleared",
      filter,
      expectedStatusCode: 200,
    });
    ctx.user = oldUser;
    Expect.exists(response);
  });

  it("My Approvals - Flagged Tile", async () => {
    const oldUser = ctx.user;
    ctx.user = testUsers.approver1;
    const filter =
      "status[eq]:approved,rejected,readyToPost;isPersonal[eq]:true;flags.group.type[eq]:policyViolation";
    const response = await Expenses.spendKPI({
      viewID: "flagged-expenses",
      filter,
      expectedStatusCode: 200,
    });
    ctx.user = oldUser;
    Expect.exists(response);
  });

  it("Correctly handle statusOop filter", async () => {
    const oldUser = ctx.user;
    ctx.user = testUsers.approver1;
    const filter =
      "status[eq]:approved,rejected,readyToPost;statusOop[eq]:unsubmitted;isPersonal[eq]:true;flags.group.type[eq]:policyViolation";
    const response = await Expenses.spendKPI({
      viewID: "flagged-expenses",
      filter,
      expectedStatusCode: 200,
    });
    ctx.user = oldUser;
    Expect.exists(response);
  });

  it("Correctly handle response with 404 status", async () => {
    const oldUser = ctx.user;
    ctx.user = testUsers.approver1;
    ctx.user.orgID = Utils.newID();
    const filter =
      "status[eq]:approved,rejected,readyToPost;isPersonal[eq]:false;flags.group.type[neq]:policyViolation";
    const response = await Expenses.spendKPI({
      viewID: "flagged-expenses",
      filter,
      expectedStatusCode: 200,
    });
    ctx.user = oldUser;
    Expect.exists(response);
  });
});
