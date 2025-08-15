import _ from "lodash";
import moment from "moment";
import { describe, expect, it } from "vitest";

import { Time, Utils } from "@core/common";
import { Expect } from "@core/test-utils";

import type { IExpenseForm } from "../ExpenseForm";
import invalidPolicy from "./invalid-policy.json";
import {
  callAPI,
  CostCenters,
  mockCtx as ctx,
  EventBus,
  ExpenseForms,
  ExpensePolicies,
  Expenses,
  ExpenseTypes,
  setup,
  testET,
  testPolicies,
  testUsers,
} from "./setup-unit-tests";
import validPolicy from "./valid-policy.json";

describe("Expense Policies", function () {
  setup();

  const errorOnInvalidOperator =
    "Invalid request. instance.rules[0].conditions[0].operator is not one of enum values: eq,le,neq,ge,gt,gte,lt,lte,of,nof,length,daysAfter,daysWithin,exists,notexists,startsWith,regex";

  it("FM should not be able to create an invalid expense policy", async function () {
    const request = { httpMethod: "POST", url: "/v3.0/policies" };
    const response = await callAPI(request);
    expect(response.statusCode).to.equal(400);
  });

  it("FM should be able to create a valid expense policy", async function () {
    let response = await ExpensePolicies.create(testPolicies.defaultPolicy, 200);
    testPolicies.defaultPolicy.ID = response.body.ID;

    response = await ExpensePolicies.create(testPolicies.hotelPolicy, 200);
    testPolicies.hotelPolicy.ID = response.body.ID;

    response = await ExpensePolicies.create(testPolicies.mealsPolicy, 200);
    testPolicies.mealsPolicy.ID = response.body.ID;

    response = await ExpensePolicies.create(testPolicies.personalPolicy, 200);
    testPolicies.personalPolicy.ID = response.body.ID;
  });

  it("FM should not be able to create expense policy with invalid rule", async function () {
    const policy = _.cloneDeep(testPolicies.defaultPolicy);
    const rule = policy.rules[0]!;
    const condition = rule.conditions[0]!;
    condition.operator = "invalidData";

    //Should return errorMessage
    const response = await ExpensePolicies.create(policy, 400);
    expect(response.body.errorMessage).to.equal(errorOnInvalidOperator);
  });

  it("FM should not be able to update policy with invalid rule", async function () {
    let response = await ExpensePolicies.getAll(200);
    expect(response.body.length).to.be.greaterThan(0);

    const originalPolicy = _.find(response.body, (policy: any) => {
      return policy.name === "Default Expense Policy";
    });
    expect(originalPolicy).to.exist;

    const updatedPolicy = _.cloneDeep(originalPolicy);
    updatedPolicy.name = "Updated Policy";
    updatedPolicy.rules = [
      {
        if: "all",
        description: "Auto Approve",
        conditions: [{ operator: "invalidData", property: "status", value: "submitted" }],
        actions: [{ operator: "autoApprove" }],
      },
    ];
    updatedPolicy.status = "draft";
    delete updatedPolicy.ID;
    delete updatedPolicy.orgID;

    //Update the policy.
    // @ts-expect-error TS2322
    response = await ExpensePolicies.update(originalPolicy.ID, updatedPolicy, 400);
    //Should return errorMessage
    expect(response.body.errorMessage).to.equal(errorOnInvalidOperator);
  });

  it("FM should not be able to update policy with valid rule", async function () {
    const response = await ExpensePolicies.getAll(200);
    expect(response.body.length).to.be.greaterThan(0);

    const originalPolicy = _.find(response.body, (policy: any) => {
      return policy.name === "Default Expense Policy";
    });
    expect(originalPolicy).to.exist;

    const updatedPolicy = _.cloneDeep(originalPolicy);
    updatedPolicy.name = "Updated Policy";
    updatedPolicy.rules = [
      {
        if: "all",
        description: "Auto Approve",
        conditions: [{ operator: "daysWithin", property: "status", value: "submitted" }],
        actions: [{ operator: "autoApprove" }],
      },
    ];
    updatedPolicy.status = "draft";
    delete updatedPolicy.ID;
    delete updatedPolicy.orgID;

    //Update the policy.
    await ExpensePolicies.update(originalPolicy.ID, updatedPolicy, 204);
    // Put the original policy back
    await ExpensePolicies.update(originalPolicy.ID, originalPolicy, 204);
  });

  it("FM should be able to update an existing policy without rules", async function () {
    const response = await ExpensePolicies.getAll(200);
    expect(response.body.length).to.be.greaterThan(0);

    const originalPolicy = _.find(response.body, (policy: any) => {
      return policy.name === "Default Expense Policy";
    });
    expect(originalPolicy).to.exist;

    const updatedPolicy = _.cloneDeep(originalPolicy);
    updatedPolicy.name = "Updated Policy";
    updatedPolicy.rules = [];
    updatedPolicy.form = {
      fields: [],
    };
    updatedPolicy.status = "draft";
    delete updatedPolicy.ID;
    delete updatedPolicy.orgID;

    //Update the policy.
    await ExpensePolicies.update(originalPolicy.ID, updatedPolicy, 204);
    // Put the original policy back
    await ExpensePolicies.update(originalPolicy.ID, originalPolicy, 204);
  });

  it("FM should not be able to update a non-existent policy", async function () {
    const policy = {
      name: "Some policy",
      effectiveDateTime: "2019-01-01T00:00:00",
      form: {},
      rules: [],
    };

    await ExpensePolicies.update(Utils.newID(), policy, 404);
  });

  it("FM should not be able to create a policy with invalid data(IDs)", async function () {
    const policy = invalidPolicy;
    // @ts-expect-error TS2790
    delete policy.ID;

    await ExpensePolicies.create(policy, 400);
  });

  it("FM should be able to create a policy with valid data(IDs)", async function () {
    const policy = validPolicy;
    // @ts-expect-error TS2790
    delete policy.ID;

    const response: any = await ExpensePolicies.create(policy, 200);
    expect(response.body.ID).to.exist;

    // Clean up
    await ExpensePolicies.delete(response.body.ID, 204);
  });

  // Right now we get forms from forms service (deprecated functionality)
  it.skip("FM should be able to add a custom field using policy and type/value validation should work", async function () {
    let response = await ExpensePolicies.getAll(200);
    expect(response.body.length).to.be.greaterThan(0);

    const originalPolicy = _.find(response.body, (policy: any) => {
      return policy.name === "Default Expense Policy";
    });
    expect(originalPolicy).to.exist;

    const fields: any = [
      {
        custom: true,
        property: "customFields.project",
        type: "string",
        hidden: true,
      },
      {
        custom: true,
        property: "customFields.customDropdownField",
        description: "Some Custom Dropdown Field",
        type: "dropdown-list",
        defaultValue: "none",
        values: [
          {
            name: "Value 1",
            type: "string",
          },
          {
            name: "Value 2",
            type: "dropdown",
          },
          {
            name: "none",
            type: "boolean",
          },
        ],
      },
      {
        custom: true,
        property: "customFields.customSearchableDropdownField",
        description: "Some Custom Searchable Dropdown Field",
        type: "dropdown-list-search",
        defaultValue: "none",
        values: [
          {
            name: "Value 1",
            type: "string",
          },
          {
            name: "Value 2",
            type: "dropdown",
          },
          {
            name: "none",
            type: "boolean",
          },
        ],
      },
      {
        property: "customFields.customSwitchField",
        description: "Some Custom Switch Field",
        type: "toggle",
      },
    ];
    const updatedPolicy = _.cloneDeep(originalPolicy);
    updatedPolicy.name = "Updated Policy";
    updatedPolicy.rules = [];

    updatedPolicy.form.fields = fields;
    updatedPolicy.status = "draft";
    delete updatedPolicy.ID;
    delete updatedPolicy.orgID;

    //Update the policy.
    await ExpensePolicies.update(originalPolicy.ID, updatedPolicy, 204);

    updatedPolicy.ID = originalPolicy.ID;
    updatedPolicy.orgID = originalPolicy.orgID;
    // Let's attach our updated policy to this expense type
    await ExpensePolicies.createMapping({
      policyID: updatedPolicy.ID,
      expenseTypeID: testET.vehicleServicesExpenseType?.ID,
      isPersonal: false,
      expectedStatusCode: 200,
    });

    // Let's make sure that all fields have correct type
    await ExpensePolicies.getByID(updatedPolicy.ID, 200);

    const transactionID = await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 1000,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });

    response = await Expenses.getByTransactionID(transactionID, 200);
    const expense = response.body.items[0]!;

    // We want default value to be set up
    expect(_.get(expense, String(fields[1].property))).to.be.equal(fields[1].defaultValue);

    let request: any = {
      customFields: {
        customDropdownField: "Baba-Yaga",
        // customSearchableDropdownField: "Not a value"
        // customSwitchField: "Obviously not boolean value"
      },
      purpose: "Plutonium recharge.",
    };

    // We expect errors when providing wrong custom fields values
    await Expenses.update(expense.ID, request, 400);

    request = {
      customFields: {
        // customDropdownField: "Baba-Yaga",
        // customSearchableDropdownField: "Not a value"
        customSwitchField: "Obviously not boolean value",
      },
      purpose: "Plutonium recharge.",
    };

    // We expect errors when providing wrong custom fields values
    await Expenses.update(expense.ID, request, 400);

    request = {
      customFields: {
        // customDropdownField: "Baba-Yaga",
        customSearchableDropdownField: "Not a value",
        // customSwitchField: "Obviously not boolean value"
      },
      purpose: "Plutonium recharge.",
    };

    // We expect errors when providing wrong custom fields values
    await Expenses.update(expense.ID, request, 400);

    // Should be able to update fields one by one
    request = {
      customFields: {
        customDropdownField: "Value 1",
        // customSearchableDropdownField: "Value 2",
        // customSwitchField: true
      },
      purpose: "Plutonium recharge.",
    };

    // We expect valid custom field values to work
    await Expenses.update(expense.ID, request, 200);

    request = {
      customFields: {
        customSwitchField: false,
      },
      purpose: "Plutonium recharge.",
    };

    // We expect valid custom field values to work
    await Expenses.update(expense.ID, request, 200);

    // Should be able to update fields one by one
    request = {
      customFields: {
        // customDropdownField: "Value 1"
        customSearchableDropdownField: "Value 2",
        // customSwitchField: true
      },
      purpose: "Plutonium recharge.",
    };

    // We expect valid custom field values to work
    response = await Expenses.update(expense.ID, request, 200);

    expect(response.body.customFields.customSwitchField).to.equal(false);
    expect(response.body.customFields.customSearchableDropdownField).to.equal("Value 2");
    expect(response.body.customFields.customDropdownField).to.equal("Value 1");

    // Put the original policy back
    await ExpensePolicies.update(originalPolicy.ID, originalPolicy, 204);
  });

  // Right now we get forms from forms service (deprecated functionality)
  it.skip("FM should be able to set/use a custom fields and expect specific action to be executed", async function () {
    let response = await ExpensePolicies.getAll(200);
    expect(response.body.length).to.be.greaterThan(0);
    const originalPolicy = _.find(response.body, (policy: any) => {
      return policy.name === "Default Expense Policy";
    });
    expect(originalPolicy).to.exist;

    try {
      const fields = [
        {
          custom: true,
          property: "customFields.project",
          type: "string",
          hidden: true,
        },
        {
          custom: true,
          property: "customFields.customDropdownField",
          description: "Some Custom Dropdown Field",
          type: "dropdown-list",
          defaultValue: "none",
          values: [
            {
              name: "Value 1",
              type: "string",
            },
            {
              name: "Value 2",
              type: "string",
            },
            {
              name: "none",
              type: "string",
            },
          ],
        },
      ];
      const updatedPolicy = _.cloneDeep(originalPolicy);
      updatedPolicy.name = "Updated Policy";
      updatedPolicy.rules = [
        {
          description: "Set Field",
          if: "all",
          conditions: [
            { operator: "eq", property: "customFields.customDropdownField", value: "Value 2" },
          ],
          actions: [{ operator: "set", property: "customFields.project", value: "SG: Atlantis" }],
        },
      ];

      updatedPolicy.form.fields = fields;
      updatedPolicy.status = "draft";
      delete updatedPolicy.ID;
      delete updatedPolicy.orgID;

      //Update the policy.
      await ExpensePolicies.update(originalPolicy.ID, updatedPolicy, 204);

      updatedPolicy.ID = originalPolicy.ID;
      updatedPolicy.orgID = originalPolicy.orgID;

      const transactionID = await EventBus.receiveSettlement({
        dateTime: "2018-11-15T12:00:00",
        mcc: "7542",
        amountInPennies: 1000,
        spenderUserID: ctx.user.ID,
        transactionID: 31337,
        cardReferenceID: "216000055585",
      });

      response = await Expenses.getByTransactionID(transactionID, 200);
      const expense = response.body.items[0]!;

      // Testing if action won't be triggered by some random updates when expected field is not there yet
      const request = {
        purpose: "",
        // customFields: {
        // 	customDropdownField: "Value 1"
        // }
      };

      response = await Expenses.update(expense.ID, request, 200);
      expect(response.body.customFields.length).to.not.equal(0);
      // Let's attach our updated policy to this expense type
      await ExpensePolicies.createMapping({
        policyID: updatedPolicy.ID,
        expenseTypeID: testET.vehicleServicesExpenseType?.ID,
        isPersonal: false,
        expectedStatusCode: 200,
      });

      response = await Expenses.getByID(expense.ID, 200);
      expect(response.body.customFields.length).to.not.equal(0);

      let request1: any = {
        customFields: {
          customDropdownField: "Value 2",
        },
      };

      await Expenses.update(expense.ID, request1, 200);
      response = await Expenses.getByID(expense.ID, 200);

      expect(response.body.customFields.project).to.equal(updatedPolicy.rules[0].actions[0].value);

      // Splits also should have custom fields values checked and set if the rule conditions match
      request1 = {
        splits: [
          {
            customFields: {
              customDropdownField: "Value 2",
            },
            purpose: "One plutonium cell",
            expenseTypeID: expense.expenseTypeID,
            amount: 500,
            merchantName: "LibyanRads Store",
            dateTime: expense.dateTime,
          },
          {
            customFields: {
              customDropdownField: "Value 2",
            },
            purpose: "One plutonium cell",
            expenseTypeID: expense.expenseTypeID,
            amount: 500,
            merchantName: "LibyanRads Store",
            dateTime: expense.dateTime,
          },
        ],
      };

      await Expenses.update(expense.ID, request1, 200);
      response = await Expenses.getByID(expense.ID, 200);

      expect(response.body.splits[0].customFields.project).to.equal(
        updatedPolicy.rules[0].actions[0].value,
      );
    } finally {
      // let request1 =
      // 	{
      // 		purpose: ""
      // 	};
      // await Expenses.update(expense.ID, request1, 204);
      // response = await Expenses.getByID(expense.ID, 200);
      // response = await Expenses.getByID(expense.ID, 200);
      // response = await Expenses.getByID(expense.ID, 200);
      // Put the original policy back
      await ExpensePolicies.update(originalPolicy.ID, originalPolicy, 204);
    }
  });

  it.skip("FM should be able to set values on a multiple custom fields using action", async function () {
    let response = await ExpensePolicies.getAll(200);
    expect(response.body.length).to.be.greaterThan(0);

    const originalPolicy = _.find(response.body, (policy: any) => {
      return policy.name === "Default Expense Policy";
    });
    expect(originalPolicy).to.exist;

    const fields = [
      {
        custom: true,
        property: "customFields.project",
        type: "string",
        hidden: true,
      },
      // {
      // 	custom: true,
      // 	property: "customFields.activityCode",
      // 	type: "string",
      // 	hidden: true
      // },
      // {
      // 	custom: true,
      // 	property: "customFields.division",
      // 	type: "string",
      // 	hidden: true
      // },
    ];

    const transactionID = await EventBus.receiveSettlement({
      dateTime: "2018-11-15T12:00:00",
      mcc: "7542",
      amountInPennies: 1000,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });

    response = await Expenses.getByTransactionID(transactionID, 200);
    const expense = response.body.items[0]!;
    expect(expense).to.exist;
    Expect.exists(expense);

    // @ts-expect-error TS18047
    const expenseTypeID = testET.vehicleServicesExpenseType.ID;
    const { costCenterID, ID } = expense;
    const updatedPolicy = _.cloneDeep(originalPolicy);
    updatedPolicy.name = "Updated Policy";
    updatedPolicy.rules = [
      {
        description: "Multi Set Field Value",
        if: "all",
        conditions: [{ operator: "neq", property: "status", value: "approved" }],
        actions: [
          {
            operator: "multiSet",
            lookAtProperties: ["customFields.project", "costCenterID", "expenseTypeID"],
            andSetValuesFrom: {},
          },
          {
            operator: "multiSet",
            lookAtProperties: ["isOOP"],
            andSetValuesFrom: {},
          },
        ],
      },
    ];

    const setRule = {
      set: {
        "customFields.activityCode": "ACT1",
        purpose: "Special trip",
        "customFields.division": "Night Watch",
      },
    };
    const setRule1 = {
      false: {
        set: {
          "customFields.vendorID": "VENDOR_FALSE_OOP",
        },
      },
      true: {
        set: {
          "customFields.vendorID": "VENDOR_TRUE_OOP",
        },
      },
    };

    const topSet = {
      set: {
        "customFields.division": "Golden Company",
      },
    };
    _.set(updatedPolicy, 'rules[0].actions[0].andSetValuesFrom["White.Walkers"]', topSet);
    _.set(
      updatedPolicy,
      `rules[0].actions[0].andSetValuesFrom["White.Walkers"].${costCenterID}.${expenseTypeID}`,
      setRule,
    );
    _.set(updatedPolicy, "rules[0].actions[1].andSetValuesFrom", setRule1);

    updatedPolicy.form.fields = fields;
    updatedPolicy.status = "draft";
    delete updatedPolicy.ID;
    delete updatedPolicy.orgID;

    //Update the policy.
    await ExpensePolicies.update(originalPolicy.ID, updatedPolicy, 204);

    updatedPolicy.ID = originalPolicy.ID;
    updatedPolicy.orgID = originalPolicy.orgID;

    // Let's attach our updated policy to this expense type
    await ExpensePolicies.createMapping({
      policyID: updatedPolicy.ID,
      expenseTypeID,
      isPersonal: false,
      expectedStatusCode: 200,
    });

    const request0: any = {
      notes: "!",
      costCenterID: "dsfds",
    };

    response = await Expenses.update(ID, request0, 200);
    expect(response.body.purpose).to.not.equal(setRule.set["purpose"]);
    const request1: any = {
      customFields: {
        project: "White.Walkers",
      },
    };

    response = await Expenses.update(ID, request1, 200);
    expect(response.body.customFields.division).to.equal(topSet.set["customFields.division"]);

    const request2: any = {
      costCenterID,
    };

    response = await Expenses.update(ID, request2, 200);
    expect(response.body.customFields.vendorID).to.equal(
      setRule1.false.set["customFields.vendorID"],
    );
    // expect(response.body.customFields.activityCode).to.equal(setRule.set["customFields.activityCode"]);
    expect(response.body.customFields.division).to.equal(setRule.set["customFields.division"]);
    expect(response.body.purpose).to.equal(setRule.set["purpose"]);

    // Put the original policy back
    await ExpensePolicies.update(originalPolicy.ID, originalPolicy, 204);
  });

  // It's unclear how this test worked before. Should have been broken for few months
  // ExpenseProjector doesn't handle "update" events outside of batch event
  // So, no update events will be added to audit log
  it.skip("Policy infinite loop breaker a.k.a `Stormbreaker` should be able to stop infinite flagging/unflagging", async function () {
    let response = await ExpensePolicies.getAll(200);
    expect(response.body.length).to.be.greaterThan(0);

    const originalPolicy = _.find(response.body, (policy: any) => {
      return policy.name === "Default Expense Policy";
    });
    expect(originalPolicy).to.exist;
    let policyMapping: any;
    try {
      const updatedPolicy = _.cloneDeep(originalPolicy);

      // If an expense is personal, make it not personal.
      const revertPersonal = {
        description: "Stop a user from making an expense personal",
        if: "all",
        conditions: [{ property: "isPersonal", operator: "eq", value: true }],
        actions: [{ operator: "set", property: "isPersonal", value: false }],
      };

      updatedPolicy.name = "Updated Policy";
      updatedPolicy.rules.push(revertPersonal);

      updatedPolicy.status = "draft";
      delete updatedPolicy.ID;
      delete updatedPolicy.orgID;

      //Update the policy.
      await ExpensePolicies.update(originalPolicy.ID, updatedPolicy, 204);
      updatedPolicy.ID = originalPolicy.ID;
      updatedPolicy.orgID = originalPolicy.orgID;

      //Get policy mapping information
      const request = { httpMethod: "GET", url: "/v3.0/policies/mappings" };
      response = await callAPI(request);

      const { expenseTypeID } = response.body.find(
        (
          { policyID }, // get policy expenseID
        ) => policyID === updatedPolicy.ID,
      );
      policyMapping = await ExpensePolicies.createMapping({
        policyID: updatedPolicy.ID,
        expenseTypeID,
        isPersonal: true,
        expectedStatusCode: 200,
      });

      // @ts-expect-error TS18048
      const eventStore = ctx.params.eventStoreClient;

      // Add create event directly to EventStore so we can manipulate the timeStamp...
      const newExpenseID = Utils.newID();
      const createTimeStamp = moment().utc().subtract(5, "m").toISOString(); // 5 minutes in the past
      const createEventData = {
        ID: newExpenseID,
        expenseTypeID,
        policyID: updatedPolicy.ID, //Map to policy
        isPersonal: false,
        status: "unsubmitted",
        userID: ctx.user.ID,
        userFullName: `${ctx.user.firstName} ${ctx.user.lastName}`,
        dateTime: createTimeStamp,
      };

      const createEvent = eventStore.createEvent(
        "create",
        ctx.user.orgID,
        createEventData,
        createTimeStamp,
      ); // create event with timeStamp into the past

      // Create first repeated event outside of StormBreaker's time window
      const initialRepeatTimeStamp = moment() // 2 minutes 30 seconds in the past
        .utc()
        .subtract(2, "m")
        .subtract(30, "s")
        .toISOString();

      const repeatEventData = {
        userID: ctx.user.ID,
        userFullName: `${ctx.user.firstName} ${ctx.user.lastName}`,
        ID: newExpenseID,
        isPersonal: true,
      };

      let repeatEvent = eventStore.createEvent(
        "update",
        ctx.user.orgID,
        repeatEventData,
        initialRepeatTimeStamp,
      ); // create event with timeStamp into the past

      // write to EventStore
      await eventStore.writeEvent(createEvent, ctx);
      await eventStore.writeEvent(repeatEvent, ctx);

      // Create 9 identical events that are in 2 minute range.
      for (let i = 0; i < 9; i++) {
        repeatEvent = eventStore.createEvent("update", ctx.user.orgID, repeatEventData);
        await eventStore.writeEvent(repeatEvent, ctx);
      }

      // Event Bus still expects EventStoreV1 style events
      const createEventSNS = {
        entityType: "expense",
        eventType: "create",
        timeStamp: createTimeStamp,
        key: ctx.user.orgID,
        data: createEventData,
      };

      // @ts-expect-error TS2345
      await EventBus.receiveEvent(null, createEventSNS); // simulate SNS

      response = await Expenses.getByID(newExpenseID, 200);
      expect(_.get(response, "body.isPersonal")).to.equal(false);
      expect(_.get(response, "body.events.length")).to.equal(12);

      repeatEvent = eventStore.createEvent("update", ctx.user.orgID, repeatEventData);
      await eventStore.writeEvent(repeatEvent, ctx);

      const repeatEventSNS = {
        entityType: "expense",
        eventType: "update",
        timeStamp: moment().utc().toISOString(),
        immediate: "expense",
        key: ctx.user.orgID,
        data: repeatEventData,
      };
      // @ts-expect-error TS2345
      await EventBus.receiveEvent(null, repeatEventSNS);

      // There should now be enough events within a minute for StormBreaker to have taken notice. It should prevent
      // the revert policy from forcing isPersonal back to false.
      response = await Expenses.getByID(newExpenseID, 200);
      expect(_.get(response.body, "isPersonal")).to.equal(true);
      expect(_.get(response.body, "events.length")).to.equal(13);
    } finally {
      // Testing action should not add duplicate flags to an expense
      await ExpensePolicies.update(originalPolicy.ID, originalPolicy, 204);
      if (policyMapping) {
        await ExpensePolicies.deleteMapping(policyMapping.body.ID, 204);
      }
    }
  });

  it("FM should be able to get a list of all policy mappings for their org", async function () {
    const request = { httpMethod: "GET", url: "/v3.0/policies/mappings" };
    const response = await callAPI(request);
    expect(response.statusCode).to.equal(200);
  });

  it("FM should be able to create a default expense policy mapping for their organization", async function () {
    await ExpensePolicies.createMapping({
      policyID: testPolicies.defaultPolicy.ID,
      isPersonal: false,
      expectedStatusCode: 200,
    });
  });

  it("FM should be able to create a default expense policy mapping for a cost center", async function () {
    const costCenter = CostCenters.find("Company");
    await ExpensePolicies.createMapping({
      policyID: testPolicies.defaultPolicy.ID,
      costCenterID: costCenter.ID,
      isPersonal: false,
      expectedStatusCode: 200,
    });
  });

  it("FM should be able to create an expense policy mapping for an expense type", async function () {
    const expenseType = ExpenseTypes.find("Dining & Meals");
    expect(expenseType).to.exist;
    const response = await ExpensePolicies.createMapping({
      policyID: testPolicies.mealsPolicy.ID,
      expenseTypeID: expenseType.ID,
      isPersonal: false,
      expectedStatusCode: 200,
    });
    expect(response.body.ID).to.exist;
  });

  it("FM should be able to create an expense policy mapping for a personal expense", async function () {
    const response = await ExpensePolicies.createMapping({
      policyID: testPolicies.personalPolicy.ID,
      isPersonal: true,
      expectedStatusCode: 200,
    });
    expect(response.body.ID).to.exist;
  });

  it("FM should be able to delete a policy mapping", async function () {
    const response: any = await ExpensePolicies.createMapping({
      policyID: testPolicies.personalPolicy.ID,
      isPersonal: true,
      expectedStatusCode: 200,
    });
    const mappingID = response.body.ID;
    expect(mappingID).to.exist;

    await ExpensePolicies.deleteMapping(mappingID, 204);
  });

  it("Policies should not require a receipt when amount <= $10", async function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/policies",
      queryParams: { amount: 999, personal: false },
    };
    const response = await callAPI(request);
    expect(response.statusCode).to.equal(200);
    expect(response.body.length).to.equal(1);

    const policy = response.body[0]!;

    expect(policy.name).to.equal("Default Expense Policy");
    const receiptsField = ExpenseForms.findField(policy.form, "receipt");
    expect(receiptsField).to.exist;
    expect(receiptsField.required).to.be.false;
  });

  it("Policies should require a receipt when amount > $10", async function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/policies",
      queryParams: { amount: 2500, personal: false },
    };
    const response = await callAPI(request);
    expect(response.statusCode).to.equal(200);
    expect(response.body.length).to.equal(1);

    const policy = response.body[0]!;

    expect(policy.name).to.equal("Default Expense Policy");
    const receiptsField = ExpenseForms.findField(policy.form, "receipt");
    expect(receiptsField).to.exist;
    expect(receiptsField.required).to.be.true;
  });

  it("FM should get a 404 when requesting a non-existent policy", async function () {
    await ExpensePolicies.getByID(Utils.newID(), 404);
  });

  it("FM should be able to get an existing policy by its ID", async function () {
    await ExpensePolicies.getByID(testPolicies.mealsPolicy.ID, 200);
  });

  it("Policy engine should return all forms when no query parameters pare passed (GET request)", async function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/policies/forms",
    };

    const response = await callAPI(request);
    Expect.paginatedResponse(response);
  });

  it("Policy engine should return 400 if request has no body (POST request)", async function () {
    const request = {
      httpMethod: "POST",
      url: "/v3.0/policies/forms",
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(400);
    expect(response.body.errorMessage).to.equal("Invalid request. Body should be valid expense.");
  });

  it("Policy engine should return 400 if query includes expensetypeid but not amount (GET request)", async function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/policies/forms",
      queryParams: { expensetypeid: "b27b45f8-c15e-457e-b511-15ebd80f72ed" },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(400);
    expect(response.body.errorMessage).to.equal(
      "Invalid request. You must provide a value for amount if you specify provide expensetypeid.",
    );
  });

  it("Policy engine should return 400 if query includes expensetypeid but not amount (POST request)", async function () {
    const request = {
      httpMethod: "POST",
      url: "/v3.0/policies/forms",
      body: {
        expenseTypeID: "b27b45f8-c15e-457e-b511-15ebd80f72ed",
      },
    };

    const response = await callAPI(request);
    expect(response.statusCode).to.equal(400);
    expect(response.body.errorMessage).to.equal(
      "Invalid request. You must provide a value for amount if expenseTypeID is in the request body.",
    );
  });

  it("Policy engine should return the form for the Dining & Meals expense type (GET request)", async function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/policies/forms",
      // @ts-expect-error TS18047
      queryParams: { expensetypeid: testET.diningExpenseType.ID, amount: 15000 },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse(response);
    expect(response.body.items.length).to.equal(1);

    const fields = response.body.items[0]!;

    //Should have fields for purpose, attendees, receipt, and notes.
    let field = ExpenseForms.findField(fields, "purpose");
    expect(field).to.exist;

    field = ExpenseForms.findField(fields, "attendees");
    expect(field).to.exist;

    field = ExpenseForms.findField(fields, "receipt");
    expect(field).to.exist;
    expect(field.required).to.be.true;

    field = ExpenseForms.findField(fields, "notes");
    expect(field).to.exist;
  });

  it("Policy engine should return the form for the Dining & Meals expense type (POST request)", async function () {
    const request = {
      httpMethod: "POST",
      url: "/v3.0/policies/forms",
      body: {
        // @ts-expect-error TS18047
        expenseTypeID: testET.diningExpenseType.ID,
        amount: 15000,
      },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse(response);
    expect(response.body.items.length).to.equal(1);

    const fields = response.body.items[0]!;

    //Should have fields for purpose, attendees, receipt, and notes.
    let field = ExpenseForms.findField(fields, "purpose");
    expect(field).to.exist;

    field = ExpenseForms.findField(fields, "attendees");
    expect(field).to.exist;

    field = ExpenseForms.findField(fields, "receipt");
    expect(field).to.exist;
    expect(field.required).to.be.true;

    field = ExpenseForms.findField(fields, "notes");
    expect(field).to.exist;
  });

  it("Policy engine should return the personal expense form when the expense is marked personal (GET request)", async function () {
    const request = {
      httpMethod: "GET",
      url: "/v3.0/policies/forms",
      queryParams: { personal: true },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpenseForm>(response);
    expect(response.body.items.length).to.equal(1);

    const form = response.body.items[0]!;

    //Only the notes field should be on the form.
    expect(form.fields.length).to.be.above(2);
    const field = ExpenseForms.getFormField(form, "notes");
    expect(field).to.exist;
  });

  it("Policy engine should return the personal expense form when the expense is marked personal (POST request)", async function () {
    const request = {
      httpMethod: "POST",
      url: "/v3.0/policies/forms",
      body: { isPersonal: true },
    };

    const response = await callAPI(request);
    Expect.paginatedResponse<IExpenseForm>(response);
    expect(response.body.items.length).to.equal(1);

    const form = response.body.items[0]!;

    //Only the notes field should be on the form.
    expect(form.fields.length).to.be.above(2);
    const field = ExpenseForms.getFormField(form, "notes");
    expect(field).to.exist;
  });

  it("Should be able to clear value from expense", async function () {
    const dateTime = moment().utc().subtract(10, "days").format();
    const transactionID = await EventBus.receiveSettlement({
      dateTime,
      mcc: "7542",
      amountInPennies: 200,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });

    let response = await Expenses.getByTransactionID(transactionID, 200);
    const expense = response.body.items[0]!;
    response = await Expenses.getByID(expense.ID, 200);
    let length = _.get(response.body, "events.length");
    expect(typeof length).to.equal("number");

    // Testing flagging an expense
    let request: any = {
      purpose: "test",
    };
    length += 1;

    // Should update purpose from undefined to "test"
    response = await Expenses.update(expense.ID, request, 200);
    expect(_.get(response.body, "events.length")).to.equal(length);
    expect(_.get(response.body, "purpose")).to.equal("test");

    request = {
      purpose: "",
    };
    length += 1;

    // Should update purpose from "test" to null
    response = await Expenses.update(expense.ID, request, 200);
    expect(_.get(response.body, "events.length")).to.equal(length);
    expect(_.get(response.body, "purpose")).to.equal("");

    request = {
      notes: "test",
    };
    length += 1;

    // Should update notes from undefined to "test"
    response = await Expenses.update(expense.ID, request, 200);
    expect(_.get(response.body, "events.length")).to.equal(length);
    expect(_.get(response.body, "notes")).to.equal("test");

    request = {
      notes: "",
    };
    length += 1;

    // Should update notes from "test" to null
    response = await Expenses.update(expense.ID, request, 200);
    expect(_.get(response.body, "events.length")).to.equal(length);
    expect(_.get(response.body, "notes")).to.equal("");
  });

  it("Expense should not be updated twice with same empty value", async function () {
    const dateTime = moment().utc().subtract(10, "days").format();
    const transactionID = await EventBus.receiveSettlement({
      dateTime,
      mcc: "7542",
      amountInPennies: 200,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });

    let response = await Expenses.getByTransactionID(transactionID, 200);
    const expense = response.body.items[0]!;
    response = await Expenses.getByID(expense.ID, 200);
    let length = _.get(response.body, "events.length");
    expect(typeof length).to.equal("number");

    // Testing flagging an expense
    let request: any = {
      purpose: "",
    };
    length += 1;

    // Should update purpose from undefined to null
    response = await Expenses.update(expense.ID, request, 200);
    expect(_.get(response.body, "events.length")).to.equal(length);

    // Another update should not add new events
    response = await Expenses.update(expense.ID, request, 200);
    expect(_.get(response.body, "events.length")).to.equal(length);

    request = {
      notes: "",
    };
    length += 1;

    // Should update notes from undefined to null
    response = await Expenses.update(expense.ID, request, 200);
    expect(_.get(response.body, "events.length")).to.equal(length);

    // Another update should not add new events
    response = await Expenses.update(expense.ID, request, 200);
    expect(_.get(response.body, "events.length")).to.equal(length);

    request = {
      amount: 0,
    };
    length += 1;

    // Should update amount from undefined to 0
    response = await Expenses.update(expense.ID, request, 200);
    expect(_.get(response.body, "events.length")).to.equal(length);

    // Another update should not add new events
    response = await Expenses.update(expense.ID, request, 200);
    expect(_.get(response.body, "events.length")).to.equal(length);
  });

  it("Policy engine should flag and unflag an expense if conditions are true", async function () {
    let response = await ExpensePolicies.getAll(200);
    expect(response.body.length).to.be.greaterThan(0);

    const originalPolicy = _.find(response.body, (policy: any) => {
      return policy.name === "Default Expense Policy";
    });
    expect(originalPolicy).to.exist;

    let updatedPolicy = _.cloneDeep(originalPolicy);
    const dateTime = moment().utc().subtract(10, "days").format();

    const daysWithinRule = {
      description: "Flag Expense Within Given Time",
      if: "all",
      conditions: [{ property: "dateTime", operator: "daysWithin", value: 10 }],
      actions: [
        {
          operator: "flagExpense",
          flag: {
            ID: "unit-test-flag-id-4",
            title: "expense is within days",
            description:
              "The expense should be flagged if it is within 30 days past its created date",
            type: "delinquentSubmission",
            group: { name: "Policy Violation", type: "policyViolation" },
          },
        },
      ],
    };

    const daysAfterRule = {
      description: "Flag expense after a given time",
      if: "all",
      conditions: [{ property: "dateTime", operator: "daysAfter", value: 10 }],
      actions: [
        {
          operator: "flagExpense",
          flag: {
            ID: "unit-test-flag-id-4",
            title: "expense is after day",
            description: "The expense should be flagged if it is 10 days after its created date",
            type: "delinquentSubmission",
            group: { name: "Policy Violation", type: "policyViolation" },
          },
        },
      ],
    };

    updatedPolicy.name = "Updated Policy";
    updatedPolicy.rules = [...testPolicies.flagPolicy.rules, daysAfterRule, daysWithinRule];

    updatedPolicy.rules.push(daysWithinRule, daysAfterRule);

    updatedPolicy.status = "draft";
    delete updatedPolicy.ID;
    delete updatedPolicy.orgID;

    //Update the policy.
    await ExpensePolicies.update(originalPolicy.ID, updatedPolicy, 204);

    updatedPolicy.ID = originalPolicy.ID;
    updatedPolicy.orgID = originalPolicy.orgID;

    const transactionID = await EventBus.receiveSettlement({
      dateTime,
      mcc: "7542",
      amountInPennies: 200,
      spenderUserID: ctx.user.ID,
      transactionID: 31337,
      cardReferenceID: "216000055585",
    });

    response = await Expenses.getByTransactionID(transactionID, 200);
    const expense = response.body.items[0]!;

    // Testing flagging an expense
    let request: any = {
      purpose: "1",
    };

    // Should receive the days after but not days within flag.
    await Expenses.update(expense.ID, request, 200);
    response = await Expenses.getByID(expense.ID, 200);
    expect(_.get(response.body, "flags.length")).to.equal(2);

    // Testing action should not add duplicate flags to an expense
    request = {
      purpose: "2",
    };

    await Expenses.update(expense.ID, request, 200);
    response = await Expenses.getByID(expense.ID, 200);
    expect(response.body.flags.length).to.equal(2);

    // Unflag the same expense by updating the policy rules
    updatedPolicy = _.cloneDeep(originalPolicy);
    updatedPolicy.rules = testPolicies.flagPolicy.rules;

    // Update the policy with updated rule.
    await ExpensePolicies.update(originalPolicy.ID, updatedPolicy, 204);

    const newRequest = {
      amount: 99,
    };

    await Expenses.update(expense.ID, newRequest, 200);
    response = await Expenses.getByID(expense.ID, 200);
    expect(response.body.flags.length).to.equal(1);

    await ExpensePolicies.update(originalPolicy.ID, originalPolicy, 204);
  });

  it("Expenses endpoint should return flagged expenses or isPersonal in one response", async function () {
    ctx.user = testUsers.spender;

    let response = await ExpensePolicies.getAll(200);
    expect(response.body.length).to.be.greaterThan(0);

    const originalPolicy = _.find(response.body, (policy: any) => {
      return policy.name === "Default Expense Policy";
    });
    expect(originalPolicy).to.exist;

    const updatedPolicy = _.cloneDeep(originalPolicy);

    const daysWithinRule = {
      description: "Flag Expense Within Given Time",
      if: "all",
      conditions: [{ property: "dateTime", operator: "daysWithin", value: 30 }],
      actions: [
        {
          operator: "flagExpense",
          flag: {
            ID: "unit-test-flag-id-4",
            title: "expense is within days",
            description:
              "The expense should be flagged if it is within 30 days past its created date",
            type: "delinquentSubmission",
            group: { name: "Policy Violation", type: "policyViolation" },
          },
        },
      ],
    };

    updatedPolicy.name = "Updated Policy";
    updatedPolicy.rules = [...testPolicies.flagPolicy.rules, daysWithinRule];

    updatedPolicy.rules.push(daysWithinRule);

    updatedPolicy.status = "draft";
    delete updatedPolicy.ID;
    delete updatedPolicy.orgID;

    //Update the policy.
    await ExpensePolicies.update(originalPolicy.ID, updatedPolicy, 204);

    updatedPolicy.ID = originalPolicy.ID;
    updatedPolicy.orgID = originalPolicy.orgID;

    const transactionID = "01";
    const transactionID1 = "02";
    let request: any = {
      amount: 7900,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.airfareExpenseType.ID,
      merchantName: "Southwest",
      purpose: "Wanna get away? YES!!!",
      transactionID,
    };

    await Expenses.create(request, 200);

    request = {
      amount: 8900,
      dateTime: Time.now(),
      // @ts-expect-error TS18047
      expenseTypeID: testET.airfareExpenseType.ID,
      merchantName: "Southwest",
      purpose: "Wanna get away? YES!!!",
      transactionID: transactionID1,
    };

    await Expenses.create(request, 200);
    response = await Expenses.getByTransactionID(transactionID1, 200);
    const personalExpense = response.body.items[0]!;

    response = await Expenses.getByTransactionID(transactionID, 200);
    const flaggedExpense = response.body.items[0]!;

    // Testing flagging an expense
    request = {
      purpose: "",
      isPersonal: true,
    };

    await Expenses.update(personalExpense.ID, request, 200);

    request = {
      purpose: "",
    };

    await Expenses.update(flaggedExpense.ID, request, 200);
    response = await Expenses.getByID(flaggedExpense.ID, 200);
    expect(_.get(response.body, "flags.length")).to.equal(2);

    const filter = "isPersonal[eq]:true;flags.group.type[eq]:policyViolation";

    ctx.user = testUsers.financeManager;

    const flagsIncludeGroupType = function (expense, groupName: string): boolean {
      let foundGroupName = false;
      if (expense.flags) {
        expense.flags.forEach((flag) => {
          if (_.get(flag, "group.type", "") === groupName) {
            foundGroupName = true;
            return;
          }
        });
      }

      return foundGroupName;
    };

    const request1: any = { httpMethod: "GET", url: "/v3.0" };
    request1.queryParams = { filter };
    response = await callAPI(request1);
    response.body.items.forEach((expense) => {
      let isPersonalOrHasViolationFlag = false;
      if (expense.isPersonal || flagsIncludeGroupType(expense, "policyViolation")) {
        isPersonalOrHasViolationFlag = true;
      }

      expect(isPersonalOrHasViolationFlag).to.be.true;
    });

    await ExpensePolicies.update(originalPolicy.ID, originalPolicy, 204);
  });
});
