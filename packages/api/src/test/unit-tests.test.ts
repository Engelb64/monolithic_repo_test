import { describe, expect, it } from "vitest";

import { performFilterAndSort } from "../cid-api-sort-filter";
import expenses from "./expenses.json";

describe("Sort Filter unit tests", function () {
  // Invalid inputs
  it("Should return 0 expenses if given property does not exist", function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/expenses",
      queryParams: { filter: "invalid[eq]:blah" },
    };

    const items = performFilterAndSort({
      filterValue: request.queryParams.filter,
      sortValue: null,
      items: expenses,
      ctx: null,
    });
    expect(items.length).to.equal(0);
  });

  // Valid inputs
  it("Should return filtered expenses with amount less than a given value", function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/expenses",
      queryParams: { filter: "amount[lt]:350" },
    };

    const items = performFilterAndSort({
      filterValue: request.queryParams.filter,
      sortValue: null,
      items: expenses,
      ctx: null,
    });
    expect(items.length).to.equal(5);
  });

  it("Should return filtered expenses with amount greater than a given value", function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/expenses",
      queryParams: { filter: "amount[gt]:300" },
    };

    const items = performFilterAndSort({
      filterValue: request.queryParams.filter,
      sortValue: null,
      items: expenses,
      ctx: null,
    });
    expect(items.length).to.equal(3);
  });

  it("Should return filtered expenses with amount less than equal to a given value", function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/expenses",
      queryParams: { filter: "amount[lte]:268" },
    };

    const items = performFilterAndSort({
      filterValue: request.queryParams.filter,
      sortValue: null,
      items: expenses,
      ctx: null,
    });
    expect(items.length).to.equal(4);
  });

  it("Should return filtered expenses with dateTime same as given value", function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/expenses",
      queryParams: { filter: "dateTime[eq]:2019-01-29T00:06:29.000Z" },
    };

    const items = performFilterAndSort({
      filterValue: request.queryParams.filter,
      sortValue: null,
      items: expenses,
      ctx: null,
    });
    expect(items.length).to.equal(2);
  });

  it("Should return filtered expenses for multiple filters", function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/expenses",
      queryParams: {
        filter:
          "amount[range]:200,500;costCenterID[eq]:Sales,Engineering;hasReceipts[eq]:true;merchant.categoryCode[eq]:7523;userFullName[contains]:BRUCE",
      },
    };

    const items = performFilterAndSort({
      filterValue: request.queryParams.filter,
      sortValue: null,
      items: expenses,
      ctx: null,
    });
    expect(items.length).to.equal(1);
  });

  it("Should return filtered expenses for amount range including 0", function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/expenses",
      queryParams: { filter: "amount[range]:0,0" },
    };

    const items = performFilterAndSort({
      filterValue: request.queryParams.filter,
      sortValue: null,
      items: expenses,
      ctx: null,
    });
    expect(items.length).to.equal(1);
  });

  it("Should return filtered expenses for amount equal to 0", function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/expenses",
      queryParams: { filter: "amount[eq]:0" },
    };

    const items = performFilterAndSort({
      filterValue: request.queryParams.filter,
      sortValue: null,
      items: expenses,
      ctx: null,
    });
    expect(items.length).to.equal(1);
  });

  // TODO: Finish the unit tests for sorting
  it.skip("Should sort expenses based on sort value", function () {
    // const request = {
    // 	httpMethod: "GET", url: "/v3.0/expenses",
    // 	queryParams: { sort: "dateTime[desc];userFullName[asc];amount;costCenterID[blah]" }
    // };

    const request = {
      httpMethod: "GET",
      url: "/v3.0/expenses",
      queryParams: { sort: "amount" },
    };

    const items = performFilterAndSort({
      filterValue: null,
      sortValue: request.queryParams.sort,
      items: expenses,
      ctx: null,
    });
    expect(items.length).to.equal(8);
  });
});
