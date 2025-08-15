import _ from "lodash";
import { describe, expect, it } from "vitest";

import { callAPI, setup } from "./setup-unit-tests";

describe("GET Expense Types Scenarios", function () {
  setup();

  it("GET /expenses/v3.0/expensetypes should return the full list of expense types", async function () {
    const response = await callAPI({ httpMethod: "GET", url: "/v3.0/expensetypes" });
    expect(response.body).to.be.an("array");

    _.forEach(response.body, (expenseType) => {
      expect(expenseType.ID).to.exist;
      expect(expenseType.name).to.exist;
    });
  });

  it("GET /expenses/v3.0/expensetypes/{expenseTypeID} should return 404 when the expense type can't be found", async function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/expensetypes/{expenseTypeID}",
      pathParams: { expenseTypeID: "invalid expense type ID" },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(404);
  });

  it("GET /expenses/v3.0/expensetypes/{expenseTypeID} should return an expense type by its ID", async function () {
    //Get the full list of expense types, get the ID of the first, and call the API.
    let response = await callAPI({ httpMethod: "GET", url: "/v3.0/expensetypes" });
    expect(response.body).to.be.an("array");

    const expenseTypeID = response.body[0].ID;

    const request = {
      httpMethod: "GET",
      url: "/v3.0/expensetypes/{expenseTypeID}",
      pathParams: { expenseTypeID },
    };

    response = await callAPI(request);
    expect(response.statusCode).to.equal(200);
    expect(response.body.ID).to.equal(expenseTypeID);
  });
});
