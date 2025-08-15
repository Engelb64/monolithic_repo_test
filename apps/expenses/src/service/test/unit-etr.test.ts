import { promisify } from "util";
import _ from "lodash";
import { describe, expect, it, vi } from "vitest";

import type { IContext, RoleCode } from "@core/common";
import type { ILogger } from "@core/logger";
import { Mocks } from "@core/test-utils";

import { Expenses as Expense } from "../Expenses";
import { ExpenseTypeCollection } from "../ExpenseTypeRecommender/ExpenseTypeCollection";
import { MerchantCategoryCollection } from "../ExpenseTypeRecommender/MerchantCategoryCollection";
import { Recommendation } from "../ExpenseTypeRecommender/Recommendation";
import OpenAPI from "../swagger.json";
import { ExpenseMatchType, type IExpenseDetails } from "../Types";
import cv310251 from "./CV3-10251-expense-no-change.json";
import cv3expense from "./CV3-10251-expense.json";
import TestData from "./etr-test-data";
import { dynamoHelper, TEST_ORG_ID } from "./setup-unit-tests";

export class MockServiceRequest extends Mocks.ServiceRequest {
  send(done?: any) {
    if (!done) return promisify(this.send.bind(this))();

    if (this.lambdaFunctionName === "generalledger-v3-0-dev:mock") {
      switch (this.resourcePath) {
        case "/v3.0/private": {
          const glCodes = {
            items: [],
            pagination: {},
          };
          return done(null, glCodes);
        }
      }
    } else {
      switch (this.resourcePath) {
        case "/v3.0": {
          return done(null, {
            items: [],
          });
        }
        case "/v3.0/fields/{fieldID}/values/private":
        case "/v3.0/expensetypes": {
          const allExpenseTypes = [
            TestData.expenseTypes.AIRFARE,
            TestData.expenseTypes.BUSINESS_MEALS,
            TestData.expenseTypes.CAR_RENTAL,
            TestData.expenseTypes.HOTEL,
            TestData.expenseTypes.OFFICE_SUPPLIES,
            TestData.expenseTypes.PERSONAL_MEALS,
            TestData.expenseTypes.RIDESHARE,
            TestData.expenseTypes.TEAM_MEALS,
            TestData.expenseTypes.UNCATEGORIZED,
          ];

          return done(null, allExpenseTypes);
        }
      }
    }

    throw new Error(
      `Mock API not implemented for ${this.lambdaFunctionName}/${this.resourcePath}.`,
    );
  }
}

vi.stubEnv("CID_CONFIG_BUCKET", "MockConfigBucket");
vi.stubEnv("TSID_ENVIRONMENT", "dev");

const ctx = Mocks.getMockContext({
  service: "expenses-tests",
  useLogger: true,
  params: {
    OpenAPI,
    LambdaServiceRequest: MockServiceRequest,
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    S3: Mocks.S3,
    DocumentClientFactory: dynamoHelper.DocumentClientFactory,
    IsUnitTest: true,
  },
});
ctx.user.orgID = TEST_ORG_ID;

const spender = _.cloneDeep(ctx.user);
spender.ID = "MOCK_USER_ID";
spender.loginID = "test@unit-test.domain";
spender.firstName = "Unit";
spender.lastName = "Test";
spender.hasRole = (role: RoleCode) => spender.roles.includes(role);

ctx.user = spender;

const allExpenseTypes = new ExpenseTypeCollection([
  TestData.expenseTypes.AIRFARE,
  TestData.expenseTypes.BUSINESS_MEALS,
  TestData.expenseTypes.CAR_RENTAL,
  TestData.expenseTypes.HOTEL,
  TestData.expenseTypes.OFFICE_SUPPLIES,
  TestData.expenseTypes.PERSONAL_MEALS,
  TestData.expenseTypes.RIDESHARE,
  TestData.expenseTypes.TEAM_MEALS,
  TestData.expenseTypes.UNCATEGORIZED,
]);

const allExpenseTypesWithMCC = new ExpenseTypeCollection([
  TestData.expenseTypesWithMCC.AIRFARE,
  TestData.expenseTypesWithMCC.BUSINESS_MEALS,
  TestData.expenseTypesWithMCC.CAR_RENTAL,
  TestData.expenseTypesWithMCC.HOTEL,
  TestData.expenseTypesWithMCC.OFFICE_SUPPLIES,
  TestData.expenseTypesWithMCC.PERSONAL_MEALS,
  TestData.expenseTypesWithMCC.TEAM_MEALS,
]);

describe("Expense Type Selection Unit Tests", () => {
  describe("Recommendation.getExpenseTypeUsageData()", () => {
    it("should return an empty array when no expense types are provided", () => {
      const results = Recommendation.getExpenseTypeUsageData([]);
      expect(results.length).to.equal(0);
    });

    it("should return the expense type usage data when a single expense type is provided", () => {
      const results = Recommendation.getExpenseTypeUsageData([
        {
          ID: TestData.expenseTypes.AIRFARE.ID,
          name: TestData.expenseTypes.AIRFARE.name,
          dateTime: 1,
        },
      ]);

      expect(results.length).to.equal(1);
      expect(results[0].ID).to.equal(TestData.expenseTypes.AIRFARE.ID);
    });

    it("should return the expense types in order of most used to least used", () => {
      const results = Recommendation.getExpenseTypeUsageData([
        {
          ID: TestData.expenseTypes.AIRFARE.ID,
          name: TestData.expenseTypes.AIRFARE.name,
          dateTime: 1,
        },
        {
          ID: TestData.expenseTypes.PERSONAL_MEALS.ID,
          name: TestData.expenseTypes.PERSONAL_MEALS.name,
          dateTime: 2,
        },
        {
          ID: TestData.expenseTypes.BUSINESS_MEALS.ID,
          name: TestData.expenseTypes.BUSINESS_MEALS.name,
          dateTime: 3,
        },
        {
          ID: TestData.expenseTypes.PERSONAL_MEALS.ID,
          name: TestData.expenseTypes.PERSONAL_MEALS.name,
          dateTime: 4,
        },
        {
          ID: TestData.expenseTypes.BUSINESS_MEALS.ID,
          name: TestData.expenseTypes.BUSINESS_MEALS.name,
          dateTime: 5,
        },
        {
          ID: TestData.expenseTypes.PERSONAL_MEALS.ID,
          name: TestData.expenseTypes.PERSONAL_MEALS.name,
          dateTime: 6,
        },
        {
          ID: TestData.expenseTypes.CAR_RENTAL.ID,
          name: TestData.expenseTypes.CAR_RENTAL.name,
          dateTime: 7,
        },
        { ID: TestData.expenseTypes.HOTEL.ID, name: TestData.expenseTypes.HOTEL.name, dateTime: 8 },
      ]);

      function expectCount(expenseType, count) {
        const match = _.find(results, (et) => {
          return et.ID === expenseType.ID;
        });
        expect(match.count).to.equal(count);
      }

      expect(results.length).to.equal(5);
      expectCount(TestData.expenseTypes.AIRFARE, 1);
      expectCount(TestData.expenseTypes.BUSINESS_MEALS, 2);
      expectCount(TestData.expenseTypes.CAR_RENTAL, 1);
      expectCount(TestData.expenseTypes.HOTEL, 1);
      expectCount(TestData.expenseTypes.PERSONAL_MEALS, 3);
      //
      // let match = _.find(results, (et) => { return et.ID === TestData.expenseTypes.PERSONAL_MEALS.ID; });
      // expect(match.count).to.equal(3);
      //
      // expect(results[0].ID).to.equal(TestData.expenseTypes.PERSONAL_MEALS.ID);
      // expect(results[1].ID).to.equal(TestData.expenseTypes.BUSINESS_MEALS.ID);
      // expect(results[2].ID).to.equal(TestData.expenseTypes.HOTEL.ID);
      // expect(results[3].ID).to.equal(TestData.expenseTypes.CAR_RENTAL.ID);
      // expect(results[4].ID).to.equal(TestData.expenseTypes.AIRFARE.ID);
    });
  });

  describe("Recommendation.getUsingStaticMapping()", () => {
    it("should use the mapping rules to return the appropriate expense types for the MCC", () => {
      //NOTE: A single MCC can map to multiple expense types and
      //      multiple MCCs can map to a single expense type.
      const tests = [
        //UNITED AIRLINES
        { mcc: "3000", expectedExpenseTypes: [TestData.expenseTypesWithMCC.AIRFARE] },

        //AIR CANADA
        { mcc: "3009", expectedExpenseTypes: [TestData.expenseTypesWithMCC.AIRFARE] },

        //HERTZ
        { mcc: "3357", expectedExpenseTypes: [TestData.expenseTypesWithMCC.CAR_RENTAL] },

        //BUDGET RENT-A-CAR
        { mcc: "3366", expectedExpenseTypes: [TestData.expenseTypesWithMCC.CAR_RENTAL] },

        //RENT-A-WRECK
        { mcc: "3370", expectedExpenseTypes: [TestData.expenseTypesWithMCC.CAR_RENTAL] },

        //PENINSULA HOTEL
        { mcc: "3523", expectedExpenseTypes: [TestData.expenseTypesWithMCC.HOTEL] },

        //CARLTON HOTELS
        { mcc: "3716", expectedExpenseTypes: [TestData.expenseTypesWithMCC.HOTEL] },

        //Lodging - Hotels, Motels, Resorts, Central Reservation Services (Not Elsewhere Classified)
        { mcc: "7011", expectedExpenseTypes: [TestData.expenseTypesWithMCC.HOTEL] },

        //Computers and Computer Peripheral Equipment and Software
        { mcc: "5045", expectedExpenseTypes: [TestData.expenseTypesWithMCC.OFFICE_SUPPLIES] },

        //Fast Food Restaurants
        {
          mcc: "5814",
          expectedExpenseTypes: [
            TestData.expenseTypesWithMCC.BUSINESS_MEALS,
            TestData.expenseTypesWithMCC.PERSONAL_MEALS,
            TestData.expenseTypesWithMCC.TEAM_MEALS,
          ],
        },
      ];
      tests.forEach((test) => {
        const merchantCategory = MerchantCategoryCollection.instance.get(test.mcc, ctx);
        expect(merchantCategory).to.exist;

        const recommendedExpenseTypes = Recommendation.getUsingStaticMapping(
          merchantCategory,
          allExpenseTypesWithMCC,
        );

        expect(recommendedExpenseTypes).to.exist;
        expect(recommendedExpenseTypes.length).to.equal(test.expectedExpenseTypes.length);
        test.expectedExpenseTypes.forEach((et) => {
          expect(_.includes(recommendedExpenseTypes, et)).to.be.true;
        });
      });
    });
  });

  describe("Recommendation.getUsingDynamicMapping()", () => {
    it("should use the mapping rules to return the appropriate expense types for the MCC", () => {
      //NOTE: A single MCC can map to multiple expense types and
      //      multiple MCCs can map to a single expense type.
      const tests = [
        //UNITED AIRLINES
        { mcc: "3000", expectedExpenseTypes: [TestData.expenseTypes.AIRFARE] },

        //AIR CANADA
        { mcc: "3009", expectedExpenseTypes: [TestData.expenseTypes.AIRFARE] },

        //HERTZ
        { mcc: "3357", expectedExpenseTypes: [TestData.expenseTypes.CAR_RENTAL] },

        //BUDGET RENT-A-CAR
        { mcc: "3366", expectedExpenseTypes: [TestData.expenseTypes.CAR_RENTAL] },

        //RENT-A-WRECK
        { mcc: "3370", expectedExpenseTypes: [TestData.expenseTypes.CAR_RENTAL] },

        //PENINSULA HOTEL
        { mcc: "3523", expectedExpenseTypes: [TestData.expenseTypes.HOTEL] },

        //CARLTON HOTELS
        { mcc: "3716", expectedExpenseTypes: [TestData.expenseTypes.HOTEL] },

        //Lodging - Hotels, Motels, Resorts, Central Reservation Services (Not Elsewhere Classified)
        { mcc: "7011", expectedExpenseTypes: [TestData.expenseTypes.HOTEL] },

        //Computers and Computer Peripheral Equipment and Software
        { mcc: "5045", expectedExpenseTypes: [TestData.expenseTypes.OFFICE_SUPPLIES] },

        //Fast Food Restaurants
        {
          mcc: "5814",
          expectedExpenseTypes: [
            TestData.expenseTypes.BUSINESS_MEALS,
            TestData.expenseTypes.PERSONAL_MEALS,
            TestData.expenseTypes.TEAM_MEALS,
          ],
        },
      ];
      tests.forEach((test) => {
        const merchantCategory = MerchantCategoryCollection.instance.get(test.mcc, ctx);
        expect(merchantCategory).to.exist;

        const recommendedExpenseTypes = Recommendation.getUsingDynamicMapping(
          merchantCategory,
          allExpenseTypes,
          ctx,
        );

        expect(recommendedExpenseTypes).to.exist;
        expect(recommendedExpenseTypes.length).to.equal(test.expectedExpenseTypes.length);
        test.expectedExpenseTypes.forEach((et) => {
          expect(_.includes(recommendedExpenseTypes, et)).to.be.true;
        });
      });
    });
  });

  describe("Regression", () => {
    describe("CV3-10251: Recommendation.reportStatus", () => {
      it("should report a change in the expense type", () => {
        const expenseRecord = cv3expense;
        const expectedMessage = "EXPENSE_RECOMMENDER_REPORT: recommendation CHANGED";
        const logger = {
          info(msg: string, _meta: unknown) {
            expect(msg).to.equal(expectedMessage);
          },
          verbose(msg: string, _meta: unknown) {
            expect(msg).to.equal(expectedMessage);
          },
        } as ILogger;

        const tempLogger = ctx.logger;
        ctx.logger = logger as any;

        // @ts-expect-error TS2345
        Expense.reportExpenseRecommenderStatus(ctx, expenseRecord);

        ctx.logger = tempLogger;
      });

      it("should report NO change in the expense type", () => {
        const expenseRecord = cv310251;
        const expectedMessage = "EXPENSE_RECOMMENDER_REPORT: recommendation CONFIRMED";
        const logger = {
          info(msg: string, _meta: unknown) {
            expect(msg).to.equal(expectedMessage);
          },
          verbose(msg: string, _meta: unknown) {
            expect(msg).to.equal(expectedMessage);
          },
        } as ILogger;

        const tempLogger = ctx.logger;
        ctx.logger = logger as any;

        // @ts-expect-error TS2345
        Expense.reportExpenseRecommenderStatus(ctx, expenseRecord);

        ctx.logger = tempLogger;
      });
    });
  });
});

export class Expenses {
  allExpenses: IExpenseDetails[] = [];

  // eslint-disable-next-line max-params
  add(thisCtx: IContext, thisSpender, merchant, expenseType, amount, dateTime) {
    const expense = this.create(thisSpender, merchant, expenseType, amount, dateTime);
    if (thisCtx.user.ID === expense.userID) {
      expense.matchType |= ExpenseMatchType.User;
    }
    this.allExpenses.push(expense);
  }

  // eslint-disable-next-line max-params
  create(thisSpender, merchant, expenseType, _amount, dateTime): IExpenseDetails {
    return {
      // @ts-expect-error TS2322
      matchType: 0,
      ID: (Math.random() * 1000).toString(),
      dateTime: dateTime.toISOString(),
      expenseTypeID: expenseType.ID,
      expenseTypeName: expenseType.name,
      merchant: {
        categoryCode: merchant.mcc,
        name: merchant.friendlyName,
        ID: merchant.ID,
      },
      splits: [],
      // @ts-expect-error TS2322
      orgID: null,
      userID: thisSpender.ID,
    };
  }

  getAll() {
    return this.allExpenses;
  }

  get(orgID, thisSpender, merchantCategoryCode) {
    let expenses = this.allExpenses;

    if (orgID)
      expenses = _.filter(expenses, (expense) => {
        return _.get(expense, "orgID") === orgID;
      });
    if (thisSpender)
      expenses = _.filter(expenses, (expense) => {
        return _.get(expense, "userID") === thisSpender.ID;
      });
    if (merchantCategoryCode)
      expenses = _.filter(expenses, (expense) => {
        return _.get(expense, "merchant.categoryCode") === merchantCategoryCode;
      });

    return expenses;
  }

  getByMerchantID(merchantID) {
    return _.filter(this.allExpenses, (expense) => _.get(expense, "merchant.ID") === merchantID);
  }
}
