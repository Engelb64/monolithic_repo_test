import _ from "lodash";
import { describe, expect, it } from "vitest";

import { getCtx, type IContext } from "@core/common";

import { extract, inject } from "..";
import type { IInjection } from "../types";
import lambdaServiceRequest from "./mocks/lambdaServiceRequest";
import allUsers from "./objects/all-users.json";
import baseExpense from "./objects/expense-no-default-approver.json";

const ctx: IContext = getCtx(undefined, undefined, undefined, {
  LambdaServiceRequest: lambdaServiceRequest,
});

const costCenterData = {
  items: [
    {
      ID: "company-cost-center-id",
      name: "Company",
      spenders: ["spender-id-one", "spender-id-two"],
      approvers: ["finance-manager-id"],
    },
    {
      ID: "engineering-cost-center-id",
      name: "Engineering",
      spenders: ["spender-id-two"],
      approvers: ["approver-id-one"],
    },
  ],
};

const expenseTypeData = [
  {
    ID: "sales-lunch-id",
    name: "Sales Lunch",
  },
  {
    ID: "subscriptions-id",
    name: "subscriptions",
  },
];

describe("Index", () => {
  it("should lookup and inject properties from multiple sources", async () => {
    const orgID = "multi-source-test";
    const multiSrcCtx = { ...ctx, orgID };
    const injectMultiple: IInjection[] = [
      {
        path: "currentApprover.user",
        IDName: "ID",
        service: "users",
        injectName: "fullName",
        injectValue: ({ firstName, lastName }: any) => `${firstName} ${lastName}`,
        reqProps: ["firstName", "lastName"],
      },
      {
        path: "",
        IDName: "expenseTypeID",
        service: "expenseTypes",
        injectName: "expenseTypeName",
        injectValue: "name",
      },
      {
        path: "",
        IDName: "costCenterID",
        service: "costCenters",
        injectName: "fellowSpenders",
        injectValue: "spenders",
      },
    ];

    const expense = _.cloneDeep(baseExpense);
    expense.expenseTypeID = "sales-lunch-id";
    expense.costCenterID = "company-cost-center-id";

    lambdaServiceRequest.mockedCostCentersResponse = costCenterData;
    lambdaServiceRequest.mockedExpenseTypesResponse = expenseTypeData;
    lambdaServiceRequest.mockedUsersResponse = allUsers;
    // @ts-expect-error this needs to be looked at
    expect(expense.currentApprover.user.fullName).to.not.exist;
    // @ts-expect-error this needs to be looked at
    expect(expense.fellowSpenders).to.not.exist;
    // @ts-expect-error this needs to be looked at
    expect(expense.costCenterName).to.not.exist;

    await inject([expense], injectMultiple, orgID, multiSrcCtx);

    const expectedCostCenter = costCenterData.items.find(
      ({ ID }) => ID === "company-cost-center-id",
    );
    // @ts-expect-error this needs to be looked at
    expect(expense.currentApprover.user.fullName).to.equal("Android Spender Six");
    // @ts-expect-error this needs to be looked at
    expect(expense.fellowSpenders).to.equal(expectedCostCenter?.spenders);
    expect(expense.expenseTypeName).to.equal("Sales Lunch");
  });

  it("should refetch and recache if an extract by ID is not found", async () => {
    const orgID = "refect-source-org";
    const refetchCtx = { ...ctx, orgID };
    const expenseTypes = _.cloneDeep(expenseTypeData);

    lambdaServiceRequest.mockedExpenseTypesResponse = expenseTypes;

    let extracted = await extract("expenseTypes", ["ID", "name"], orgID, null, refetchCtx);

    // order is not guaranteed
    expect(extracted.length).to.equal(expenseTypeData.length);
    for (const item of expenseTypeData) {
      expect(_.includes(extracted, item));
    }

    const newExpenseType = { ID: "new-expense-type-id", name: "New Type" };
    expenseTypes.push(newExpenseType);

    extracted = await extract("expenseTypes", ["ID", "name"], orgID, newExpenseType.ID, refetchCtx);

    expect(extracted).to.exist;
    expect(extracted).to.deep.equal(newExpenseType);
  });
});
