import { describe, expect, it } from "vitest";

import { callAPI, ExpenseForms, setup, setupLegacyPolicies } from "./setup-unit-tests";

describe("Policy Lookup Scenarios", function () {
  setup(setupLegacyPolicies);

  it("should return the personal policy when the expense is marked as personal", async function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/policies",
      queryParams: { personal: true, amount: 2500 },
    };
    const response = await callAPI(request);
    expect(response.statusCode).to.equal(200);
    expect(response.body.length).to.equal(1);

    const [policy] = response.body;
    expect(policy.name).to.equal("Default Personal Expense Policy");
    expect(policy.form.fields.length).to.be.above(2);
    const notesField = ExpenseForms.findField(policy.form, "notes");
    expect(notesField.required).to.be.false;
  });

  it("Policy engine should return the default policy when no other policy matches", async function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/policies",
      queryParams: { amount: 2500 },
    };
    const response = await callAPI(request);
    expect(response.statusCode).to.equal(200);
    expect(response.body.length).to.equal(1);
    expect(response.body[0].name).to.equal("Default Expense Policy");
  });
});
