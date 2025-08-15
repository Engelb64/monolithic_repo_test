import * as fs from "fs";
import { beforeAll, describe, expect, it } from "vitest";

import { Utils } from "@core/common";

import { ctx, Fields, setup } from "./setup-unit-tests";
import { S3, TestUtils } from "./utils";

const etsToAdd = [
  { name: "Expense type 1" },
  { name: "Expense type 2" },
  { name: "Expense type 3" },
];

describe("Bulk Import: Upload CSV file with expense types", function () {
  const filePath = `${__dirname}/filesForTests/export-expense-types.csv`;
  beforeAll(setup);
  // Fields.getListItemsFileURI: GET /v3.0/fields/values/uploaduri
  // Fields.verifyListItemsFile: GET /v3.0/fields/values/verifyfile
  // Fields.importListItems: PUT /v3.0/fields/{fieldID}/values/importlistitems
  const bucket = TestUtils.getBucketName();

  it("Validation: Empty file", async function () {
    const fileToUploadOnS3 = `test-${Utils.newID()}.csv`;
    const fileName = "emptyData.csv";
    const buffer = fs.readFileSync(`${__dirname}/filesForTests/expenseTypesImport/${fileName}`);
    const key = `list-field/${fileToUploadOnS3}`;
    await S3.putObject({ Bucket: bucket, Key: key, Body: buffer });

    // @ts-expect-error TS2345
    const { body } = await Fields.verifyListItemsFile(fileToUploadOnS3, 400, "true");
    expect(body.errorMessage).to.equal("Invalid request. File contains no data");
  });

  it("Validation: Duplicate columns", async function () {
    const fileToUploadOnS3 = `test-${Utils.newID()}.csv`;
    const fileName = "duplicateColumns.csv";
    const buffer = fs.readFileSync(`${__dirname}/filesForTests/expenseTypesImport/${fileName}`);
    const key = `list-field/${fileToUploadOnS3}`;
    await S3.putObject({ Bucket: bucket, Key: key, Body: buffer });

    // @ts-expect-error TS2345
    const { body } = await Fields.verifyListItemsFile(fileToUploadOnS3, 400, "true");
    expect(body.errorMessage).to.equal(
      "Invalid request. File has duplicate columns which should only be one: expensetype, accountCode",
    );
  });

  it("Validation: Invalid columns", async function () {
    const fileToUploadOnS3 = `test-${Utils.newID()}.csv`;
    const fileName = "invalidColumns.csv";
    const buffer = fs.readFileSync(`${__dirname}/filesForTests/expenseTypesImport/${fileName}`);
    const key = `list-field/${fileToUploadOnS3}`;
    await S3.putObject({ Bucket: bucket, Key: key, Body: buffer });

    // @ts-expect-error TS2345
    const { body } = await Fields.verifyListItemsFile(fileToUploadOnS3, 400, "true");
    expect(body.errorMessage).to.equal(
      "Invalid request. File contains invalid header: invalidcolumn, invalidcolumn2",
    );
  });

  it("Import: Success import with creating new expense types", async function () {
    let response = await Fields.getAll(200);
    let expenseTypeID = response.body.find((field) => field.property === "expenseTypeID").ID;
    let expenseTypeField = await Fields.getByID(expenseTypeID, 200);
    // Check that field is from 0000 organisation
    expect(expenseTypeField.body.creatorID).to.equal("UNIT_TEST");
    const fileToUploadOnS3 = `test-${Utils.newID()}.csv`;
    const fileName = "importExpenseTypes1.csv";
    const buffer = fs.readFileSync(`${__dirname}/filesForTests/expenseTypesImport/${fileName}`);
    const key = `list-field/${fileToUploadOnS3}`;
    await S3.putObject({ Bucket: bucket, Key: key, Body: buffer });

    response = await Fields.getAll(200);
    expenseTypeID = response.body.find((field) => field.property === "expenseTypeID").ID;

    response = await Fields.importListItems(
      expenseTypeID,
      { fileName: fileToUploadOnS3, deactivateExistingItems: false, expenseTypesImport: true },
      200,
    );
    expect(response.body.totalCount).to.equal(3);
    expect(response.body.deactivateItemsCount).to.equal(0);
    response = await Fields.getAll(200);
    expenseTypeID = response.body.find((field) => field.property === "expenseTypeID").ID;
    expenseTypeField = await Fields.getByID(expenseTypeID, 200);
    // Check that field has been created for organisation after import
    expect(expenseTypeField.body.creatorID).to.equal(ctx.user.ID);
  });

  it("Import: Success import with updating exist expense types", async function () {
    const fileToUploadOnS3 = `test-${Utils.newID()}.csv`;
    const fileName = "importExpenseTypes2.csv";
    const buffer = fs.readFileSync(`${__dirname}/filesForTests/expenseTypesImport/${fileName}`);
    const key = `list-field/${fileToUploadOnS3}`;
    await S3.putObject({ Bucket: bucket, Key: key, Body: buffer });

    let response = await Fields.getAll(200);
    const expenseTypeID = response.body.find((field) => field.property === "expenseTypeID").ID;

    response = await Fields.getListItemsByFieldID(expenseTypeID, {}, 200);

    const existExpenseType = response.body.items.find((item) => item.name === "expense type2");

    response = await Fields.importListItems(
      expenseTypeID,
      { fileName: fileToUploadOnS3, deactivateExistingItems: false, expenseTypesImport: true },
      200,
    );
    expect(response.body.totalCount).to.equal(1);
    expect(response.body.deactivateItemsCount).to.equal(0);

    response = await Fields.getListItemsByFieldID(expenseTypeID, {}, 200);
    const updatedExpenseType = response.body.items.find((item) => item.name === "expense type2");
    await Fields.getByID(expenseTypeID, 200);
    expect(updatedExpenseType.glCodeID).not.to.equal(existExpenseType.glCodeID);
  });

  it("Import: Success import with deactivating expense types", async function () {
    const fileToUploadOnS3 = `test-${Utils.newID()}.csv`;
    const fileName = "importExpenseTypes3.csv";
    const buffer = fs.readFileSync(`${__dirname}/filesForTests/expenseTypesImport/${fileName}`);
    const key = `list-field/${fileToUploadOnS3}`;
    await S3.putObject({ Bucket: bucket, Key: key, Body: buffer });

    let response = await Fields.getAll(200);
    const expenseTypeID = response.body.find((field) => field.property === "expenseTypeID").ID;

    response = await Fields.getListItemsByFieldID(expenseTypeID, {}, 200);

    response = await Fields.importListItems(
      expenseTypeID,
      { fileName: fileToUploadOnS3, deactivateExistingItems: true, expenseTypesImport: true },
      200,
    );
    expect(response.body.totalCount).to.equal(1);
    expect(response.body.deactivateItemsCount).to.equal(4);
  });

  it("Import: Success import with reactivating expense types", async function () {
    const fileToUploadOnS3 = `test-${Utils.newID()}.csv`;
    const fileName = "importExpenseTypes4.csv";
    const buffer = fs.readFileSync(`${__dirname}/filesForTests/expenseTypesImport/${fileName}`);
    const key = `list-field/${fileToUploadOnS3}`;
    await S3.putObject({ Bucket: bucket, Key: key, Body: buffer });

    let response = await Fields.getAll(200);
    const expenseTypeID = response.body.find((field) => field.property === "expenseTypeID").ID;

    response = await Fields.getListItemsByFieldID(expenseTypeID, {}, 200);

    response = await Fields.importListItems(
      expenseTypeID,
      { fileName: fileToUploadOnS3, deactivateExistingItems: false, expenseTypesImport: true },
      200,
    );
    expect(response.body.totalCount).to.equal(0);
    expect(response.body.deactivateItemsCount).to.equal(0);

    response = await Fields.getListItemsByFieldID(expenseTypeID, {}, 200);
    response.body.items.forEach((et) => {
      expect(et.isDeleted).to.be.false;
    });
  });

  it('Import: Success import with updating existing expense types, should not update property "ruleIDs"', async function () {
    const fileToUploadOnS3 = `test-${Utils.newID()}.csv`;
    const fileName = "importExpenseTypes4.csv";
    const buffer = fs.readFileSync(`${__dirname}/filesForTests/expenseTypesImport/${fileName}`);
    const key = `list-field/${fileToUploadOnS3}`;
    await S3.putObject({ Bucket: bucket, Key: key, Body: buffer });

    let response = await Fields.getAll(200);
    const expenseTypeID = response.body.find((field) => field.property === "expenseTypeID").ID;

    response = await Fields.getListItemsByFieldID(expenseTypeID, {}, 200);
    let existExpenseTypeItem = response.body.items.find((item) => item.name === "expense type2");

    // add visibility rules
    const newRule = {
      if: "all",
      conditions: [
        {
          operator: "eq",
          property: "amount",
          value: 1000,
        },
      ],
      listItems: [],
    };
    const { body: createdRule } = await Fields.addVisibilityRule(
      expenseTypeID,
      {
        ...newRule,
        listItems: [existExpenseTypeItem.ID],
      },
      200,
    );

    response = await Fields.getListItemsByFieldID(
      expenseTypeID,
      { ruleids: [createdRule.ID] },
      200,
    );

    existExpenseTypeItem = response.body.items.find((item) => item.ID === existExpenseTypeItem.ID);
    response = await Fields.importListItems(
      expenseTypeID,
      { fileName: fileToUploadOnS3, deactivateExistingItems: false, expenseTypesImport: true },
      200,
    );
    expect(response.body.totalCount).to.equal(0);
    expect(response.body.deactivateItemsCount).to.equal(0);

    response = await Fields.getListItemsByFieldID(
      expenseTypeID,
      { ruleids: [createdRule.ID] },
      200,
    );
    const updatedExpenseType = response.body.items.find((item) => item.name === "expense type2");
    expect(updatedExpenseType.ruleIDs).to.deep.equal(existExpenseTypeItem.ruleIDs);
  });

  it("Import: Return file with error", async function () {
    const fileToUploadOnS3 = `test-${Utils.newID()}.csv`;
    const fileName = "importExpenseTypes5.csv";
    const buffer = fs.readFileSync(`${__dirname}/filesForTests/expenseTypesImport/${fileName}`);
    const key = `list-field/${fileToUploadOnS3}`;
    await S3.putObject({ Bucket: bucket, Key: key, Body: buffer });

    let response = await Fields.getAll(200);
    const expenseTypeID = response.body.find((field) => field.property === "expenseTypeID").ID;

    response = await Fields.getListItemsByFieldID(expenseTypeID, {}, 200);

    response = await Fields.importListItems(
      expenseTypeID,
      { fileName: fileToUploadOnS3, deactivateExistingItems: false, expenseTypesImport: true },
      400,
    );
    expect(response.body.message).to.equal(
      "Not all expense types were imported. Download the error file for details",
    );
    expect(response.body.downloadURI).to.exist;

    const file = (await S3.getObject({
      Bucket: bucket,
      Key: key.replace(".csv", ".error.csv"),
    })) as any;
    const fileBodyArray = String.fromCodePoint(...file.Body)
      .split("\n")
      .filter((row) => row.length);

    expect(fileBodyArray[1]).to.include("Not enough data to import Expense Type and GL Account.");
    expect(fileBodyArray[2]).to.include("Not enough data to import Expense Type and GL Account.");
    expect(fileBodyArray[3]).to.include("Not enough data to import Expense Type and GL Account.");
    expect(fileBodyArray[4]).to.include("Not enough data to import Expense Type.");
  });

  describe("Export Expense Types", function () {
    let expenseTypeID;
    beforeAll(async () => {
      await setup();
      const response = await Fields.getAll(200);
      expenseTypeID = response.body.find((field) => field.property === "expenseTypeID").ID;
      await TestUtils.forEachBatch(etsToAdd, (values) =>
        Fields.addListItemsValues(expenseTypeID, { values }, 200),
      );
    });

    it("should correct export", async function () {
      const exportResponse = await Fields.exportListItems(expenseTypeID, 200, "true");
      const buffer = Buffer.from("\ufeff" + exportResponse.body);
      fs.writeFileSync(filePath, buffer, "utf8");
      let bufferFromFile;
      try {
        bufferFromFile = fs.readFileSync(filePath);
      } catch {
        bufferFromFile = "error";
      }
      const fileDataArrayForCheck = String.fromCodePoint(...bufferFromFile);
      fileDataArrayForCheck.split("\n").forEach((row, index) => {
        if (index === 0) return;

        // @ts-expect-error TS2532
        expect(row).to.have.string(etsToAdd[index - 1].name);
      });
    });
  });
});
