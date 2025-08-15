import { describe, expect, it } from "vitest";

import { APPROVED_STATUSES, UNSUBMITTED_STATUSES } from "@core/center-sdk";
import { Expect } from "@core/test-utils";

import { callAPI, mockCtx as ctx, setup, setupExpenses, testUsers } from "./setup-unit-tests";

describe("Insights related endpoints", function () {
  setup(setupExpenses);

  it("Insights Summary should generate a query", async function () {
    ctx.user = testUsers.financeManager;

    const request = {
      httpMethod: "GET",
      url: "/v3.0/summaryby/{pivotType}/{itemID}",
      pathParams: { itemID: "290jf029j-dsfsdf2-3", pivotType: "employee" },
      queryParams: {
        filter:
          "postedDateTime[range]:2019-07-01T00:00:00-07:00,2019-07-15T23:59:59-07:00;userID[eq]:5c2f9efce8d4b10e77e2f5b1;expenseTypeID[eq]:cde39947-ec80-4c8b-96b7-b5ae589a1517",
      },
    };

    const response = await callAPI(request);

    expect(response.statusCode).to.equal(200);
  });

  it("Insights Spendby should generate a query", async function () {
    ctx.user = testUsers.financeManager;

    const request = {
      httpMethod: "GET",
      url: "/v3.0/spendby/{pivotType}",
      pathParams: { pivotType: "merchant" },
      queryParams: {
        filter:
          "postedDateTime[range]:2019-07-01T00:00:00-07:00,2019-07-15T23:59:59-07:00;expenseTypeID[eq]:cde39947-ec80-4c8b-96b7-b5ae589a1517",
      },
    };

    const response = await callAPI(request);

    expect(response.statusCode).to.equal(200);
  });

  it("Insights Spendby custom field should generate a query", async function () {
    ctx.user = testUsers.financeManager;

    const request = {
      httpMethod: "GET",
      url: "/v3.0/spendby/{pivotType}",
      pathParams: { pivotType: "customFields.projectCode" },
    };

    const response = await callAPI(request);

    expect(response.statusCode).to.equal(200);
  });

  it("Insights Spendby custom field should return correct value", async function () {
    ctx.user = testUsers.financeManager;

    const request = {
      httpMethod: "GET",
      url: "/v3.0/spendby/{pivotType}",
      pathParams: { pivotType: "customFields.seller" },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(200);
    expect(response.body[0].expenseCount).to.exist;
    expect(response.body[0].amount).to.exist;
  });

  it("should return expenses by org ID", async function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/search/{orgID}/private",
      pathParams: { orgID: ctx.user.orgID },
      queryParams: { limit: 1 },
    };
    const response = await callAPI(request);
    expect(response.statusCode).to.equal(200);
  });

  it("should return expenses by org ID and filter with isOOP", async function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/search/{orgID}/private",
      pathParams: { orgID: ctx.user.orgID },
      queryParams: { limit: 1, filter: "isOOP[eq]:true" },
    };
    const response = await callAPI(request);
    expect(response.statusCode).to.equal(200);
    expect(response.body[0].isOOP).to.be.true;
  });
  it("should return insights-all expenses", async function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/view/{viewName}",
      pathParams: { viewName: "insights-all" },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(200);
    expect(response.body).to.exist;
    Expect.exists(response.body.items);
    expect(response.body.items).not.toHaveLength(0);
    expect(
      response.body.items.every(
        (item) =>
          (!item.isOOP && item.isTransactionSettled) ||
          (item.isOOP && APPROVED_STATUSES.includes(item.status)),
      ),
    ).to.equal(true);
  });
  it("should return insights-unsubmitted expenses", async function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/view/{viewName}",
      pathParams: { viewName: "insights-unsubmitted" },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(200);
    expect(response.body).to.exist;
    Expect.exists(response.body.items);
    expect(response.body.items).not.toHaveLength(0);
    expect(
      response.body.items.every(
        (item) =>
          !item.isOOP && item.isTransactionSettled && UNSUBMITTED_STATUSES.includes(item.status),
      ),
    ).to.equal(true);
  });
  it("should return insights-inreview expenses", async function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/view/{viewName}",
      pathParams: { viewName: "insights-inreview" },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(200);
    expect(response.body).to.exist;
    Expect.exists(response.body.items);
    expect(response.body.items).not.toHaveLength(0);
    expect(
      response.body.items.every(
        (item) => !item.isOOP && item.isTransactionSettled && item.status === "submitted",
      ),
    ).to.equal(true);
  });
});
