import { afterEach, describe, expect, it } from "vitest";

import { Time } from "@core/common";

import {
  mockCtx as ctx,
  Expenses,
  FeatureFlags,
  Forms,
  MockDataSources,
  Purposes,
  setup,
  transformFieldListValues,
} from "./setup-unit-tests";

describe("Business purposes tests", { sequential: true }, () => {
  setup();

  afterEach(() => {
    // clear all mock data sources before next test
    MockDataSources.Fields.setData(null);
    MockDataSources.FieldListValuesSearch.setData(null);
    MockDataSources.FieldListValues.setData(null);
  });

  it("Should update purpose", async () => {
    const request = {
      isOOP: true,
      dateTime: Time.now(),
    };

    const response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    FeatureFlags.injectFeatureFlags(["web.ui."], ctx.user);
    const { body } = await Expenses.update(expenseID, { purpose: "test" }, 200);
    expect(body.purpose).to.equal("test");
  });

  it("Should save a new purpose for an user if there is no existing one", async () => {
    const purpose = "test purpose";

    const request = {
      isOOP: true,
      dateTime: Time.now(),
    };

    const response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    MockDataSources.Fields.setData([
      Forms.addValuesToField(
        Forms.generalForm().fields.find((f) => f.property === "purpose"),
        transformFieldListValues([purpose]),
      ),
    ]);
    // say that forms service doesn't find an existing purpose
    // need to create new one
    MockDataSources.FieldListValuesSearch.setData([]);

    await Expenses.update(expenseID, { purpose }, 200);

    const { body: userPurposes } = await Purposes.getByUserID(ctx.user.ID, false, 200);
    expect(userPurposes.recent).to.be.an("array").and.has.length.greaterThanOrEqual(1);
    expect(userPurposes.recent).contains(purpose);
  });

  it("Should update existing purpose for an user", async () => {
    const purpose = "test purpose";

    const request = {
      isOOP: true,
      dateTime: Time.now(),
    };

    const response = await Expenses.create(request, 200);
    const expenseID = response.body.ID;

    MockDataSources.Fields.setData([
      Forms.addValuesToField(
        Forms.generalForm().fields.find((f) => f.property === "purpose"),
        transformFieldListValues([purpose]),
      ),
    ]);
    // say that forms service doesn't find an existing purpose
    // need to create new one
    MockDataSources.FieldListValuesSearch.setData([purpose]);

    await Expenses.update(expenseID, { purpose }, 200);

    const { body: userPurposes } = await Purposes.getByUserID(ctx.user.ID, false, 200);
    expect(userPurposes.recent).to.be.an("array").and.has.length.greaterThanOrEqual(1);
    expect(userPurposes.recent).contains(purpose);
  });

  it("Should return all purposes for an user", async () => {
    const purposes = ["test purpose 1", "test purpose 2", "test purpose 3"];

    MockDataSources.Fields.setData([
      Forms.addValuesToField(
        Forms.generalForm().fields.find((f) => f.property === "purpose"),
        transformFieldListValues(purposes),
      ),
    ]);

    const { body: userPurposes } = await Purposes.getByUserID(ctx.user.ID, false, 200);

    expect(userPurposes.recent)
      .to.be.an("array")
      .and.has.length.greaterThanOrEqual(purposes.length);
    expect(userPurposes.recent).has.all.members(purposes);
  });

  it("Should return all purposes as objects for an user", async () => {
    const purposes = ["test purpose 1", "test purpose 2", "test purpose 3"];

    MockDataSources.Fields.setData([
      Forms.addValuesToField(
        Forms.generalForm().fields.find((f) => f.property === "purpose"),
        transformFieldListValues(purposes),
      ),
    ]);

    const { body: userPurposes } = await Purposes.getByUserID(ctx.user.ID, true, 200);
    expect(userPurposes.recentFields)
      .to.be.an("array")
      .and.has.length.greaterThanOrEqual(purposes.length);
    userPurposes.recentFields.map((purpose) =>
      expect(purpose).to.be.an("object").and.haveOwnProperty("ID"),
    );
    purposes.map((purpose) =>
      expect(userPurposes.recentFields.map(({ name }) => name)).include(purpose),
    );
  });

  it("Should return 404 if cannot find a visibility rule for a purpose to remove", async () => {
    MockDataSources.FieldByID.setData(
      // @ts-expect-error TS2345
      Forms.generalForm().fields.find((f) => f.property === "purpose"),
    );
    MockDataSources.FieldListValueByID.setData(null);

    const { body } = await Purposes.remove({
      userID: ctx.user.ID,
      fieldID: "purpose",
      listItemID: "non-existing-purpose",
      expectedStatusCode: 404,
    });
    expect(body.errorMessage).to.include("Visibility rule for the user not found");
  });
});
