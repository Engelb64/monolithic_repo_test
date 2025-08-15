import { beforeAll, describe, expect, it } from "vitest";

import { PaymentType } from "@core/rule-builder";
import { testLog } from "@core/test-utils";

import { Fields, Forms, setup } from "./setup-unit-tests";

describe("Dependency Fields from Forms evaluation end-point", { sequential: true }, function () {
  beforeAll(setup);

  it("should return dependency list based from field/section rules", async () => {
    const geFormRefreshFields = [
      "isOOP",
      "hasSplits",
      "isASplit",
      "fields.forex.originatingCurrency.amountRaw",
      "toggles",
      "paymentType",
    ];

    const expense = {
      dateTime: "2020",
      expenseTypeID: "ID1",
      costCenterID: "ID2",
      purpose: "Test",
      amount: 107,
      isMileage: false,
    };

    let response = await Forms.evaluateUsing(expense, 200, "false", undefined, null, undefined);
    expect(response.body.formRefreshFields).toEqual(undefined);
    response = await Forms.evaluateUsing(expense, 200, "false", undefined, null, undefined, true);
    expect(response.body.formRefreshFields).toEqual(geFormRefreshFields);
  });

  it("should return dependency list based from field/section rules and visibility rules", async () => {
    const distance = 10000;
    const mileageFormRefreshFields = ["fields.mileage.distanceMode", "status", "toggles"];

    const expense = {
      dateTime: "2020",
      expenseTypeID: "ID1",
      costCenterID: "ID1",
      purpose: "Test",
      amount: 107,
      fields: {
        mileage: {
          distance,
          distanceUnits: "ml",
        },
      },
      isMileage: true,
    };

    const response = await Forms.evaluateUsing(
      expense,
      200,
      "false",
      undefined,
      null,
      undefined,
      false,
    );
    expect(response.body.formRefreshFields).toEqual(undefined);
    const response0 = await Forms.evaluateUsing(
      expense,
      200,
      "false",
      undefined,
      null,
      undefined,
      true,
    );
    expect(response0.body.formRefreshFields).toEqual(mileageFormRefreshFields);

    const alpacasArray: { name: string }[] = [];
    const totalItems = 20;
    for (let i = 0; i < totalItems; i++) {
      alpacasArray.push({ name: `${i} fluffy alpacas` });
    }
    const fieldBody = {
      name: "Alpacino",
      uiType: "input-dropdown-list-search",
      values: alpacasArray,
    };

    const {
      body: { ID: newFieldID },
    } = await Fields.create(fieldBody, 200);
    const { body: createdField } = await Fields.getByID(newFieldID, 200);

    const newRule = {
      if: "all",
      conditions: [
        {
          operator: "eq",
          property: "amount",
          value: 107,
        },
      ],
      listItems: [createdField.values[0].ID],
    };
    const newRule2 = {
      if: "all",
      conditions: [
        {
          operator: "eq",
          property: "amount",
          value: 200,
        },
      ],
      listItems: [createdField.values[1].ID, createdField.values[2].ID],
    };

    const newRule3 = {
      if: "all",
      conditions: [
        {
          operator: "eq",
          property: "paymentType",
          value: PaymentType.Mileage,
        },
      ],
      listItems: [createdField.values[2].ID],
    };

    await Fields.addVisibilityRule(newFieldID, newRule, 200);
    await Fields.addVisibilityRule(newFieldID, newRule2, 200);
    await Fields.addVisibilityRule(newFieldID, newRule3, 200);

    const response1 = await Forms.evaluateUsing(
      expense,
      200,
      "false",
      undefined,
      null,
      undefined,
      true,
    );

    expect(response1.body.formRefreshFields).toEqual(
      expect.arrayContaining([...mileageFormRefreshFields, "amount", "paymentType"]),
    );
    expense.amount = 200;
    const response2 = await Forms.evaluateUsing(
      expense,
      200,
      "false",
      undefined,
      null,
      undefined,
      true,
    );
    expect(response2.body.formRefreshFields).toEqual(
      expect.arrayContaining([...mileageFormRefreshFields, "amount", "paymentType"]),
    );
  });
});
