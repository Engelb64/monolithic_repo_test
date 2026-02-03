import _ from "lodash";
import moment from "moment";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { IExpense } from "@core/center-sdk";
import { RoleCode, Utils } from "@core/common";
import { Expect } from "@core/test-utils";

import { NextExpensesRequestPage, ViewName, type NextExpenseIDsRequestParams } from "../Types";
import {
  callAPI,
  CostCenters,
  mockCtx as ctx,
  expectItemsSortedByPostedDateTime,
  Expenses,
  setup,
  testET,
  testUsers,
} from "./setup-unit-tests";

/** List of sort filters for test cases */
const SORT_FILTERS = [
  { sort: "merchantName|asc" },
  { sort: "merchantName|desc" },
  { sort: "businessPurpose|asc" },
  { sort: "businessPurpose|desc" },
  { sort: "costCenter|asc" },
  { sort: "costCenter|desc" },
  { sort: "expenseType|asc" },
  { sort: "expenseType|desc" },
  { sort: "amount|asc" },
  { sort: "amount|desc" },
  { sort: "postedDateTime|asc" },
  { sort: "postedDateTime|desc" },
];

describe(
  "nextExpenseIds scenarios",
  { timeout: 60000, sequential: true, concurrent: false },
  () => {
    setup(async () => {
      ctx.user = testUsers.spender;
      let expenses: any[] = [
        {
          merchantName: "First",
          amount: 110,
          dateTime: moment("2023-01-01T00:00Z").add(-7, "days").toISOString(),
          postedDateTime: moment("2023-01-01T00:00Z").add(-7, "days").toISOString(),
          // @ts-expect-error TS18047
          expenseTypeID: testET.fuelExpenseType.ID,
          purpose: "Six",
          isTransactionSettled: true,
        },
        {
          merchantName: "Second",
          amount: 120,
          dateTime: moment("2023-01-01T00:00Z").add(-1, "days").toISOString(),
          postedDateTime: moment("2023-01-01T00:00Z").add(-1, "days").toISOString(),
          // @ts-expect-error TS18047
          expenseTypeID: testET.fuelExpenseType.ID,
          purpose: "Five",
          isTransactionSettled: true,
        },
        {
          merchantName: "Third",
          amount: 130,
          dateTime: "2023-01-01T00:00:00.000Z",
          postedDateTime: "2023-01-01T00:00:00.000Z",
          // @ts-expect-error TS18047
          expenseTypeID: testET.fuelExpenseType.ID,
          purpose: "Four",
          isTransactionSettled: true,
        },
        {
          merchantName: "Fourth",
          amount: 140,
          dateTime: moment("2023-01-01T00:00Z").add(1, "days").toISOString(),
          postedDateTime: moment("2023-01-01T00:00Z").add(1, "days").toISOString(),
          // @ts-expect-error TS18047
          expenseTypeID: testET.fuelExpenseType.ID,
          purpose: "Three",
          isTransactionSettled: true,
        },
        {
          merchantName: "Fith",
          amount: 150,
          dateTime: moment("2023-01-01T00:00Z").add(3, "days").toISOString(),
          postedDateTime: moment("2023-01-01T00:00Z").add(3, "days").toISOString(),
          // @ts-expect-error TS18047
          expenseTypeID: testET.fuelExpenseType.ID,
          purpose: "Two",
          isTransactionSettled: true,
        },
        {
          merchantName: "Sixth",
          amount: 160,
          dateTime: moment("2023-01-01T00:00Z").add(7, "days").toISOString(),
          postedDateTime: moment("2023-01-01T00:00Z").add(7, "days").toISOString(),
          // @ts-expect-error TS18047
          expenseTypeID: testET.fuelExpenseType.ID,
          purpose: "One",
          isTransactionSettled: true,
        },
      ];
      for (const expense of expenses) {
        const response = await Expenses.create(expense, 200);
        await Expenses.submit(response.body.ID, 200);
        await Expenses.setApprovers(response.body.ID, ctx);
      }

      // Add splits
      const companyCCID = CostCenters.create("Company");
      CostCenters.create("Engineering", companyCCID);
      const engineeringCC = CostCenters.find("Engineering");
      expect(engineeringCC).to.exist;
      Expect.exists(engineeringCC);
      expect(engineeringCC.ID).to.exist;

      const costType1 = {
        costCenterID: engineeringCC.ID,
      };
      const costType2 = {
        costCenterID: companyCCID,
      };
      const expenseType1 = {
        // @ts-expect-error TS18047
        expenseTypeID: testET.fuelExpenseType.ID,
      };
      const expenseType2 = {
        // @ts-expect-error TS18047
        expenseTypeID: testET.diningExpenseType.ID,
      };
      const expenseType3 = {
        // @ts-expect-error TS18047
        expenseTypeID: testET.airfareExpenseType.ID,
      };

      ctx.user = testUsers.financeManager;
      const request = {
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { status: "readyToSubmit,unsubmitted,submitted" },
      };
      const response = await callAPI(request);
      expenses = response.body.items;

      let updateRequest: any = {
        splits: [
          {
            merchantName: "First",
            dateTime: moment("2023-01-01T00:00Z").add(-7, "days").toISOString(),
            amount: 67,
            ID: Utils.newID(),
            ...costType2,
            ...expenseType1,
            purpose: "Five",
          },
          {
            merchantName: "First",
            ID: Utils.newID(),
            dateTime: moment("2023-01-01T00:00Z").add(-7, "days").toISOString(),
            amount: 43,
            ...costType2,
            ...expenseType1,
            purpose: "Five",
          },
        ],
      };
      let expenseForUpdate = _.find(expenses, (exp) => {
        return exp.merchant.name === "First";
      });
      await Expenses.update(expenseForUpdate.ID, updateRequest, 200);

      updateRequest = {
        splits: [
          {
            merchantName: "Second",
            ID: Utils.newID(),
            dateTime: moment("2023-01-01T00:00Z").add(-1, "days").toISOString(),
            amount: 75,
            ...costType1,
            ...expenseType2,
            purpose: "New",
          },
          {
            merchantName: "Second",
            ID: Utils.newID(),
            dateTime: moment("2023-01-01T00:00Z").add(-1, "days").toISOString(),
            amount: 35,
            ...costType1,
            ...expenseType3,
            purpose: "New2",
          },
        ],
      };
      expenseForUpdate = _.find(expenses, (exp) => {
        return exp.merchant.name === "Second";
      });
      await Expenses.update(expenseForUpdate.ID, updateRequest, 200);

      updateRequest = {
        splits: [
          {
            merchantName: "Fourth",
            ID: Utils.newID(),
            dateTime: moment("2023-01-01T00:00Z").add(1, "days").toISOString(),
            amount: 90,
            ...costType2,
            ...expenseType1,
            purpose: "Five",
          },
          {
            merchantName: "Fourth",
            ID: Utils.newID(),
            dateTime: moment("2023-01-01T00:00Z").add(1, "days").toISOString(),
            amount: 50,
            ...costType2,
            ...expenseType1,
            purpose: "Five",
          },
        ],
      };
      expenseForUpdate = _.find(expenses, (exp) => {
        return exp.merchant.name === "Fourth";
      });
      await Expenses.update(expenseForUpdate.ID, updateRequest, 200);

      updateRequest = {
        splits: [
          {
            merchantName: "Sixth",
            ID: Utils.newID(),
            dateTime: moment("2023-01-01T00:00Z").add(7, "days").toISOString(),
            amount: 65,
            ...costType1,
            ...expenseType2,
            purpose: "New",
          },
          {
            merchantName: "Sixth",
            ID: Utils.newID(),
            dateTime: moment("2023-01-01T00:00Z").add(7, "days").toISOString(),
            amount: 85,
            ...costType1,
            ...expenseType3,
            purpose: "New2",
          },
        ],
      };

      expenseForUpdate = _.find(expenses, (exp) => {
        return exp.merchant.name === "Sixth";
      });
      await Expenses.update(expenseForUpdate.ID, updateRequest, 200);
    });

    describe("Expense Hub Page", () => {
      let expenses: IExpense[] = [];
      describe.each(SORT_FILTERS)("Sort filter: $sort", ({ sort }) => {
        it(`before for ${sort}`, async () => {
          ctx.user = testUsers.financeManager;
          const response = await Expenses.getExpensesByViewAndQuery(ViewName.FMInReview, { sort });
          expenses = response.body.items;
          expect(expenses).to.have.lengthOf(6);
          Expect.paginatedResponse(response);
          expenses.forEach((expense) => {
            expect(expense.userID).to.equal(testUsers.spender.ID);
          });
        });
        it(`nextExpenseIds for ${sort}`, async () => {
          ctx.user = testUsers.financeManager;
          for (const expense of expenses) {
            const expenseID = expense.ID;
            const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
              expenseID,
              pageName: NextExpensesRequestPage.ExpenseHub,
              limit: 1,
              searchParams: {
                prioritizeRole: RoleCode.FM,
                viewName: ViewName.FMInReview,
                sort,
              },
            };
            const response = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
            const index = expenses.findIndex(({ ID }) => ID === expenseID);

            if (index === expenses.length - 1) {
              expect(response.body).to.have.lengthOf(0);
            } else {
              expect(response.body[0]?.ID).to.equal(expenses[index + 1]?.ID);
            }
          }
        });
        it("Should return empty response for non-existing response", async () => {
          const wrongExpenseID = Utils.newID();

          const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
            expenseID: wrongExpenseID,
            pageName: NextExpensesRequestPage.ExpenseHub,
            limit: 1,
            searchParams: {
              prioritizeRole: RoleCode.FM,
              viewName: ViewName.FMInReview,
              sort,
            },
          };
          const response = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
          expect(response.body).to.have.lengthOf(0);
        });
      });
      it("Should return correct nextExpenseId with default sort", async () => {
        ctx.user = testUsers.financeManager;
        const response = await Expenses.getExpensesByView(ViewName.FMInReview);
        expectItemsSortedByPostedDateTime(response.body.items, true);
        const testExpenses = response.body.items;
        expect(testExpenses).to.have.lengthOf(6);
        Expect.paginatedResponse(response);
        testExpenses.forEach((expense) => {
          expect(expense.userID).to.equal(testUsers.spender.ID);
        });

        for (const expense of testExpenses) {
          const expenseID = expense.ID;
          const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
            expenseID,
            pageName: NextExpensesRequestPage.ExpenseHub,
            limit: 1,
            searchParams: {
              prioritizeRole: RoleCode.FM,
              viewName: ViewName.FMInReview,
            },
          };
          const response2 = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
          const index = testExpenses.findIndex(({ ID }) => ID === expenseID);

          if (index === testExpenses.length - 1) {
            expect(response2.body).to.have.lengthOf(0);
          } else {
            expect(response2.body[0]?.ID).to.equal(testExpenses[index + 1]?.ID);
          }
        }
      });
    });
    describe("My Card Page", () => {
      let expenses: IExpense[] = [];

      beforeAll(async () => {
        ctx.user = testUsers.spender;

        const request = {
          httpMethod: "GET",
          url: "/v3.0/me",
          queryParams: { status: "submitted,readyToPost,approved,rejected" },
        };
        const response = await callAPI(request);
        Expect.paginatedResponse<IExpense>(response);
        expenses = response.body.items;
        expect(expenses).to.have.lengthOf(6);
        expenses.forEach((expense) => {
          expect(expense.userID).to.equal(testUsers.spender.ID);
        });
      });

      it("nextExpenseIds for My Card Page", async () => {
        for (const expense of expenses) {
          const expenseID = expense.ID;
          const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
            expenseID,
            pageName: NextExpensesRequestPage.MyExpenses,
            limit: 1,
            searchParams: {
              status: "submitted,readyToPost,approved,rejected",
            },
          };
          const response = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
          const index = expenses.findIndex(({ ID }) => ID === expenseID);

          if (index === expenses.length - 1) {
            expect(response.body).to.have.lengthOf(0);
          } else {
            expect(response.body[0]?.ID).to.equal(expenses[index + 1]?.ID);
          }
        }
      });
      it("Should return empty response for non-existing response", async () => {
        const wrongExpenseID = Utils.newID();

        const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
          expenseID: wrongExpenseID,
          pageName: NextExpensesRequestPage.MyExpenses,
          limit: 1,
          searchParams: {
            status: "unsubmitted,readyToSubmit,pendingSettlement",
          },
        };
        const response = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
        expect(response.body).to.have.lengthOf(0);
      });
    });
    describe("My Approvals Page", () => {
      describe.each(SORT_FILTERS)("Sort filter: $sort", ({ sort }) => {
        let expenses: IExpense[] = [];
        const searchParams = {
          filter: "status[eq]:submitted;isTransactionSettled[eq]:true",
          prioritizerole: RoleCode.EA,
          approvalStatus: "pending",
          sort,
        };

        beforeAll(async () => {
          ctx.user = testUsers.approver1;
          const response = await Expenses.getExpenses(searchParams);
          expenses = response.body.items;
          expect(expenses).to.have.lengthOf(6);
          expenses.forEach((expense) => {
            expect(expense.userID).to.equal(testUsers.spender.ID);
          });
        });

        afterEach(() => {
          ctx.user = testUsers.spender;
        });

        it(`My Approvals with sort = ${sort}`, async () => {
          for (const expense of expenses) {
            const expenseID = expense.ID;

            const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
              expenseID,
              pageName: NextExpensesRequestPage.MyApprovals,
              limit: 1,
              searchParams,
            };

            const response = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
            const index = expenses.findIndex(({ ID }) => ID === expenseID);

            if (index === expenses.length - 1) {
              expect(response.body).to.have.lengthOf(0);
            } else {
              expect(response.body[0]?.ID).to.equal(expenses[index + 1]?.ID);
            }
          }
        });
        it("Should return empty response for non-existing response", async () => {
          const wrongExpenseID = Utils.newID();

          const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
            expenseID: wrongExpenseID,
            pageName: NextExpensesRequestPage.MyApprovals,
            limit: 1,
            searchParams: {
              prioritizeRole: RoleCode.FM,
              // searchParams,
            },
          };
          const response = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
          expect(response.body).to.have.lengthOf(0);
        });
      });
      it("Should return correct nextExpenseId with default sort", async () => {
        ctx.user = testUsers.financeManager;
        const response = await Expenses.getExpensesByView(ViewName.FMInReview);
        expectItemsSortedByPostedDateTime(response.body.items, true);

        let expenses: IExpense[] = [];
        ctx.user = testUsers.approver1;
        const searchParams = {
          filter: "status[eq]:submitted;isTransactionSettled[eq]:true",
          prioritizerole: RoleCode.EA,
          approvalStatus: "pending",
        };
        expenses = response.body.items;
        expect(expenses).to.have.lengthOf(6);
        expenses.forEach((expense) => {
          expect(expense.userID).to.equal(testUsers.spender.ID);
        });

        for (const expense of expenses) {
          const expenseID = expense.ID;
          const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
            expenseID,
            pageName: NextExpensesRequestPage.MyApprovals,
            limit: 1,
            searchParams,
          };
          const response2 = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
          const index = expenses.findIndex(({ ID }) => ID === expenseID);

          if (index === expenses.length - 1) {
            expect(response2.body).to.have.lengthOf(0);
          } else {
            expect(response2.body[0]?.ID).to.equal(expenses[index + 1]?.ID);
          }
        }
      });
    });
    describe("Cases with filters", () => {
      describe("Filters and nextExpenseIds for Expense Hub Page", () => {
        let expenses: IExpense[] = [];
        const splitsInDraft: string[] = [];
        const splitsNotInDraft: string[] = [];

        describe.each(SORT_FILTERS)("Sort filter: $sort", ({ sort }) => {
          beforeAll(async () => {
            ctx.user = testUsers.financeManager;

            const response = await Expenses.getExpensesByViewAndQuery(ViewName.FMInReview, {
              sort,
            });
            expenses = response.body.items;
            expect(expenses).to.have.lengthOf(6);

            expenses.forEach((expense) => {
              if (["First", "Fourth"].includes(expense.merchant.name)) {
                splitsNotInDraft.push(expense.ID);
              }
              if (["Second", "Sixth"].includes(expense.merchant.name)) {
                splitsInDraft.push(expense.ID);
              }
            });
          });
          beforeEach(() => {
            ctx.user = testUsers.financeManager;
          });
          it(`Should return all expenses with sort = ${sort}`, async () => {
            ctx.user = testUsers.financeManager;
            const response = await Expenses.getExpensesByViewAndQuery(ViewName.FMInReview, {
              sort,
              filter: "amount[range]:10,200",
            });
            expenses = response.body.items;
            expect(expenses).to.have.lengthOf(6);
          });
          it(`nextExpenseIds with amount filter and sort = ${sort}`, async () => {
            const response = await Expenses.getExpensesByViewAndQuery(ViewName.FMInReview, {
              sort,
              filter: "amount[range]:125,200",
            });
            expenses = response.body.items;
            expect(expenses).to.have.lengthOf(4);

            for (const expense of expenses) {
              const expenseID = expense.ID;
              const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
                expenseID,
                pageName: NextExpensesRequestPage.ExpenseHub,
                limit: 1,
                searchParams: {
                  prioritizeRole: RoleCode.FM,
                  viewName: ViewName.FMInReview,
                  sort,
                  filter: "amount[range]:125,200",
                },
              };
              const response2 = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
              const index = expenses.findIndex(({ ID }) => ID === expenseID);
              if (index === expenses.length - 1) {
                expect(response2.body).to.have.lengthOf(0);
              } else {
                expect(response2.body[0]?.ID).to.equal(expenses[index + 1]?.ID);
              }
            }
          });
          it(`DateTime filter for My Page with sort = ${sort}`, async () => {
            const filter =
              "postedDateTime[range]:2022-12-30T00:00:00.000Z,2023-01-03T23:59:59.999Z";

            const response = await Expenses.getExpensesByViewAndQuery(ViewName.FMInReview, {
              sort,
              filter,
            });
            expenses = response.body.items;
            expect(expenses).to.have.lengthOf(3);

            for (const expense of expenses) {
              const expenseID = expense.ID;
              const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
                expenseID,
                pageName: NextExpensesRequestPage.ExpenseHub,
                limit: 1,
                searchParams: {
                  prioritizeRole: RoleCode.FM,
                  viewName: ViewName.FMInReview,
                  sort,
                  filter,
                },
              };
              const response2 = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
              const index = expenses.findIndex(({ ID }) => ID === expenseID);
              if (index === expenses.length - 1) {
                expect(response2.body).to.have.lengthOf(0);
              } else {
                expect(response2.body[0]?.ID).to.equal(expenses[index + 1]?.ID);
              }
            }
          });
          it(`Flags filter for Expense Hub Page with sort = ${sort}`, async () => {
            const filter = "bubbles[contains]:split";

            const response = await Expenses.getExpensesByViewAndQuery(ViewName.FMInReview, {
              sort,
              filter,
            });
            expenses = response.body.items;
            expect(expenses).to.have.lengthOf(4);

            for (const expense of expenses) {
              const expenseID = expense.ID;
              const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
                expenseID,
                pageName: NextExpensesRequestPage.ExpenseHub,
                limit: 1,
                searchParams: {
                  prioritizeRole: RoleCode.FM,
                  viewName: ViewName.FMInReview,
                  sort,
                  filter,
                },
              };
              const response2 = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
              const index = expenses.findIndex(({ ID }) => ID === expenseID);
              if (index === expenses.length - 1) {
                expect(response2.body).to.have.lengthOf(0);
              } else {
                expect(response2.body[0]?.ID).to.equal(expenses[index + 1]?.ID);
              }
            }
          });
        });
      });
      describe("Filters and nextExpenseIds for My Approvals Page", () => {
        let expenses: IExpense[] = [];
        const splitsInDraft: string[] = [];
        const splitsNotInDraft: string[] = [];

        describe.each(SORT_FILTERS)("Sort filter: $sort", ({ sort }) => {
          const searchParams = {
            filter: "status[eq]:submitted;isTransactionSettled[eq]:true",
            prioritizeRole: RoleCode.EA,
            approvalStatus: "pending",
            sort,
          };
          beforeAll(async () => {
            ctx.user = testUsers.approver1;
            const response = await Expenses.getExpenses(searchParams);
            expenses = response.body.items;
            expect(expenses).to.have.lengthOf(6);
            expenses.forEach((expense) => {
              expect(expense.userID).to.equal(testUsers.spender.ID);
            });

            expenses.forEach((expense) => {
              if (["First", "Fourth"].includes(expense.merchant.name)) {
                splitsNotInDraft.push(expense.ID);
              }
              if (["Second", "Sixth"].includes(expense.merchant.name)) {
                splitsInDraft.push(expense.ID);
              }
            });
          });
          it(`Should return all expenses with sort = ${sort}`, async () => {
            searchParams.filter =
              "amount[range]:10,200;status[eq]:submitted;isTransactionSettled[eq]:true";
            const response = await Expenses.getExpenses(searchParams);
            expenses = response.body.items;
            expect(expenses).to.have.lengthOf(6);
          });
          it(`nextExpenseIds with amount filter and sort = ${sort}`, async () => {
            searchParams.filter =
              "amount[range]:125,200;status[eq]:submitted;isTransactionSettled[eq]:true";
            const response = await Expenses.getExpenses(searchParams);
            expenses = response.body.items;
            expect(expenses).to.have.lengthOf(4);

            for (const expense of expenses) {
              const expenseID = expense.ID;
              const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
                expenseID,
                pageName: NextExpensesRequestPage.MyApprovals,
                limit: 1,
                searchParams,
              };
              const response2 = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
              const index = expenses.findIndex(({ ID }) => ID === expenseID);
              if (index === expenses.length - 1) {
                expect(response2.body).to.have.lengthOf(0);
              } else {
                // @ts-expect-error TS2532
                expect(response2.body[0].ID).to.equal(expenses[index + 1].ID);
              }
            }
          });
          it(`DateTime filter for My Approvals Page with sort = ${sort}`, async () => {
            searchParams.filter =
              "postedDateTime[range]:2022-12-30T00:00:00.000Z,2023-01-03T23:59:59.999Z;status[eq]:submitted;isTransactionSettled[eq]:true";
            const response = await Expenses.getExpenses(searchParams);
            expenses = response.body.items;
            expect(expenses).to.have.lengthOf(3);

            for (const expense of expenses) {
              const expenseID = expense.ID;
              const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
                expenseID,
                pageName: NextExpensesRequestPage.MyApprovals,
                limit: 1,
                searchParams,
              };
              const response2 = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
              const index = expenses.findIndex(({ ID }) => ID === expenseID);
              if (index === expenses.length - 1) {
                expect(response2.body).to.have.lengthOf(0);
              } else {
                expect(response2.body[0]?.ID).to.equal(expenses[index + 1]?.ID);
              }
            }
          });

          it(`Flags filter for My Approvals Page with sort = ${sort}`, async () => {
            searchParams.filter =
              "bubbles[contains]:split;status[eq]:submitted;isTransactionSettled[eq]:true";
            const response = await Expenses.getExpenses(searchParams);
            expenses = response.body.items;
            expect(expenses).to.have.lengthOf(4);

            for (const expense of expenses) {
              const expenseID = expense.ID;
              const nextExpensesRequestBody: NextExpenseIDsRequestParams = {
                expenseID,
                pageName: NextExpensesRequestPage.MyApprovals,
                limit: 1,
                searchParams,
              };
              const response2 = await Expenses.getNextExpenseIDs(nextExpensesRequestBody);
              const index = expenses.findIndex(({ ID }) => ID === expenseID);
              if (index === expenses.length - 1) {
                expect(response2.body).to.have.lengthOf(0);
              } else {
                expect(response2.body[0]?.ID).to.equal(expenses[index + 1]?.ID);
              }
            }
          });
        });
      });
    });
  },
);
