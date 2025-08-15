import _ from "lodash";
import { describe, expect, it } from "vitest";

import { DistanceModeType } from "@core/center-sdk";
import { Time } from "@core/common";

import {
  mockCtx as ctx,
  ExpenseForms,
  ExpensePolicies,
  Expenses,
  ExpenseTypes,
  FeatureFlags,
  setup,
  setupLegacyPolicies,
  testPolicies,
} from "./setup-unit-tests";

describe("Mileage Expense Creation Scenarios", function () {
  setup(setupLegacyPolicies);

  it("should create an isMileage expense", async function () {
    const expenseType = ExpenseTypes.find("Insurance");
    const defaultPolicyWithMileage = await ExpensePolicies.create(testPolicies.defaultPolicy, 200);
    await ExpensePolicies.createMapping({
      policyID: defaultPolicyWithMileage.body.ID,
      expenseTypeID: expenseType.ID,
      isPersonal: false,
      expectedStatusCode: 200,
    });
    const request: any = {
      amount: 0,
      isOOP: true,
      dateTime: Time.now(),
      expenseTypeID: expenseType.ID,
      purpose: "Test",
      merchantName: "RandomMerchant",
    };

    const { body } = await Expenses.create(request, 200);
    const noMileageID = body.ID;
    const noMileageExpense = await Expenses.getByID(noMileageID, 200);
    // Should be able to submit non-mileage expense with this policy
    await Expenses.submit(noMileageExpense.body.ID, 200);

    const expense1 = await Expenses.create(request, 200);
    const regularExpense = await Expenses.getByID(expense1.body.ID, 200);
    expect(regularExpense.body.isMileage).to.be.false;
    expect(regularExpense.body.merchant.name).to.equal(request.merchantName);

    request.isMileage = true;
    request.amount = 10000;
    delete request.merchantName;

    const expense2 = await Expenses.create(request, 200);
    const mileageID = expense2.body.ID;
    const mileageExpense = await Expenses.getByID(mileageID, 200);
    expect(mileageExpense.body.isMileage).to.be.true;
    expect(mileageExpense.body.amount).to.equal(0); // Should not be able to set amount
    expect(mileageExpense.body.merchant.name).to.equal("Mileage");
    expect(mileageExpense.body.merchant.ID).to.equal("26bbeeb5-db47-4b91-888d-e93523fa3307");

    const distanceUpdate = { fields: { mileage: { distance: 1400 } } };
    await Expenses.update(mileageID, distanceUpdate, 200);

    const mileageUpdate = { isMileage: false, merchantName: "OtherMerchant" };
    await Expenses.update(mileageID, mileageUpdate, 200);

    const updatedMileageExpense = await Expenses.getByID(mileageID, 200);
    expect(updatedMileageExpense.body.isMileage).to.be.true; // Should not actually be able to set isMileage
    expect(updatedMileageExpense.body.merchant.name).to.equal("Mileage");

    await Expenses.submit(updatedMileageExpense.body.ID, 200);
  });

  // Deprecated functionality. This logic was moved into forms service
  it.skip("should be able get calculated amount on an isMileage expense", async function () {
    const expenseType = ExpenseTypes.find("Insurance");

    // Check for default value when distance is not provided
    let formResponse = await ExpenseForms.get({
      expenseTypeID: expenseType.ID,
      amount: 100,
      isPersonal: false,
      expectedStatusCode: 200,
      ismileage: "true",
    });
    const amountZero = formResponse.body.items[0].fields
      .find((field) => field.property === "fields.mileage.distance")
      .calculatedProperties.find((item) => item.property === "amount");

    expect(amountZero.value).to.equal(0);

    formResponse = await ExpenseForms.get({
      expenseTypeID: expenseType.ID,
      amount: 100,
      isPersonal: false,
      expectedStatusCode: 200,
      ismileage: "true",
      customfieldsdistance: 2.5 * 100,
    });
    const amountCalculatedProperty = formResponse.body.items[0].fields
      .find((field) => field.property === "fields.mileage.distance")
      .calculatedProperties.find((item) => item.property === "amount");

    // The policy has rate of 57.7, so 57.7*2.5=144.25, but we are expecting 144 because of the rounding down
    expect(amountCalculatedProperty.value).to.equal(144);
    formResponse = await ExpenseForms.get({
      expenseTypeID: expenseType.ID,
      amount: 100,
      isPersonal: false,
      expectedStatusCode: 200,
      ismileage: "true",
      customfieldsdistance: 324 * 10000000000,
    });
    const [err] = formResponse.body.items[0].fields.find(
      (field) => field.property === "fields.mileage.distance",
    ).errors;
    expect(err.message).to.equal(
      'Property fields.mileage.distance has value above the set limit of "10000000".',
    );

    const defaultPolicyWithMileage = await ExpensePolicies.create(testPolicies.defaultPolicy, 200);
    const defaultPolicyMappingWithMileage = await ExpensePolicies.createMapping({
      policyID: defaultPolicyWithMileage.body.ID,
      expenseTypeID: expenseType.ID,
      isPersonal: false,
      expectedStatusCode: 200,
    });

    const request: any = {
      amount: 0,
      isOOP: true,
      dateTime: Time.now(),
      expenseTypeID: expenseType.ID,
      isMileage: true,
    };

    const response = await Expenses.create(request, 200);
    let mileageExpense = await Expenses.getByID(response.body.ID, 200);
    expect(mileageExpense.body.isMileage).to.be.true;
    expect(mileageExpense.body.amount).to.equal(0); // Should not be able to set amount
    mileageExpense = await Expenses.update(
      response.body.ID,
      { fields: { mileage: { distance: 2.5 * 100 } } },
      200,
    );

    expect(mileageExpense.body.amount).to.equal(144);
    await ExpensePolicies.deleteMapping(defaultPolicyMappingWithMileage.body.ID, 204);
    await ExpensePolicies.delete(defaultPolicyWithMileage.body.ID, 204);
  });

  // Deprecated functionality. This logic was moved into forms service
  it.skip("should update amount on isMileage expense when policy for expense changes", async function () {
    const expenseType1 = ExpenseTypes.find("Insurance");
    const expenseType2 = ExpenseTypes.find("Fuel");

    const defaultPolicyWithMileage = await ExpensePolicies.create(testPolicies.defaultPolicy, 200);
    const defaultPolicyMappingWithMileage = await ExpensePolicies.createMapping({
      policyID: defaultPolicyWithMileage.body.ID,
      expenseTypeID: expenseType1.ID,
      isPersonal: false,
      expectedStatusCode: 200,
    });

    const otherPolicy = _.cloneDeep(testPolicies.defaultPolicy);
    otherPolicy.name = "Other Expense Policy";
    // @ts-expect-error TS2532
    otherPolicy.form.fields[4].calculatedProperties[0].rate = 36.6;
    const otherPolicyWithMileage = await ExpensePolicies.create(otherPolicy, 200);
    const otherPolicyMappingWithMileage = await ExpensePolicies.createMapping({
      policyID: otherPolicyWithMileage.body.ID,
      expenseTypeID: expenseType2.ID,
      isPersonal: false,
      expectedStatusCode: 200,
    });

    const request: any = {
      amount: 0,
      isOOP: true,
      dateTime: Time.now(),
      expenseTypeID: expenseType1.ID,
      isMileage: true,
    };

    const response = await Expenses.create(request, 200);
    let mileageExpense = await Expenses.getByID(response.body.ID, 200);
    expect(mileageExpense.body.isMileage).to.be.true;
    expect(mileageExpense.body.amount).to.equal(0); // Should not be able to set amount
    mileageExpense = await Expenses.update(
      response.body.ID,
      { fields: { mileage: { distance: 2.5 * 100 } } },
      200,
    );

    expect(mileageExpense.body.amount).to.equal(144);
    mileageExpense = await Expenses.update(
      response.body.ID,
      { expenseTypeID: expenseType2.ID },
      200,
    );

    expect(mileageExpense.body.amount).to.equal(92);
    await ExpensePolicies.deleteMapping(defaultPolicyMappingWithMileage.body.ID, 204);
    await ExpensePolicies.delete(defaultPolicyWithMileage.body.ID, 204);
    await ExpensePolicies.deleteMapping(otherPolicyMappingWithMileage.body.ID, 204);
    await ExpensePolicies.delete(otherPolicyWithMileage.body.ID, 204);
  });

  it("should not create expense with a negative distance value", async function () {
    const expenseType = ExpenseTypes.find("Insurance");
    const defaultPolicyWithMileage = await ExpensePolicies.create(testPolicies.defaultPolicy, 200);
    await ExpensePolicies.createMapping({
      policyID: defaultPolicyWithMileage.body.ID,
      expenseTypeID: expenseType.ID,
      isPersonal: false,
      expectedStatusCode: 200,
    });

    const request: any = {
      amount: 0,
      isOOP: true,
      dateTime: Time.now(),
      expenseTypeID: expenseType.ID,
      isMileage: true,
    };

    const { body } = await Expenses.create(request, 200);
    const expenseID = body.ID;
    await Expenses.create(request, 200);

    const distanceUpdate = { fields: { mileage: { distance: -1400 } } };
    await Expenses.updateV2({
      expenseID,
      splitID: expenseID,
      requestBody: distanceUpdate,
      expectedStatusCode: 400,
    });
  });

  it("Should not clear distance mode when distance mode field is hidden", async () => {
    FeatureFlags.withdrawFeatureFlags(
      ["web.ui.mileage.gmaps", "ios.mileage.gmaps", "android.mileage.gmaps"],
      ctx.user,
    );
    // @ts-expect-error TS18048
    ctx.params.shouldHideDistanceMode = true;

    const {
      body: { ID },
    } = await Expenses.create({ isMileage: true, isOOP: true, dateTime: Time.now() }, 200);
    await Expenses.update(ID, { "customFields.distance": 400 }, 200);

    let response = await Expenses.getByID(ID, 200);
    expect(response.body.fields?.mileage?.distanceMode).to.equal(DistanceModeType.Manually);
    expect(response.body.customFields.distanceMode).to.equal(DistanceModeType.Manually);

    FeatureFlags.injectFeatureFlags(["web.ui.mileage.gmaps"], ctx.user);

    await Expenses.update(ID, { "fields.mileage.distance": 500 }, 200);

    response = await Expenses.getByID(ID, 200);
    expect(response.body.fields?.mileage?.distanceMode).to.equal(DistanceModeType.Manually);
    expect(response.body.customFields.distanceMode).to.equal(DistanceModeType.Manually);
    FeatureFlags.withdrawFeatureFlags(["web.ui.mileage.gmaps"], ctx.user);
  });
});
