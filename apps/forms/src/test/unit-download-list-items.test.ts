import * as fs from "fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { testLog } from "@core/test-utils";

import { FieldUIType } from "../Types";
import { Fields, setup } from "./setup-unit-tests";
import { TestUtils } from "./utils";

describe.sequential("Download CSV with list items", { timeout: 30000 }, () => {
  let fieldID;
  const filePath = `${__dirname}/filesForTests/test-fileName.csv`;

  const itemsToAdd = [
    { name: "مَسَاء الخَيْر" },
    { name: "tést" },
    { name: "Тест ру" },
    { name: "Test item, 8" },
    { name: "test.en" },
    { name: "тест,ап" },
    { name: 'test"123"test' },
    { name: 'test"123"' },
    { name: '"123"' },
    { name: '"123", "456"' },
    ...Array.from({ length: 10_025 }, (__, i) => ({ name: `test-${i}` })),
  ];

  beforeAll(async function () {
    await setup();
    // Create new field
    const fieldBody = {
      defaultValue: "check",
      values: [],
      name: "CustomTest",
      uiType: FieldUIType.list,
    };

    const { body: createdField } = await Fields.create(fieldBody, 200);
    fieldID = createdField.ID;

    await TestUtils.forEachBatch(itemsToAdd, (values) =>
      Fields.addListItemsValues(fieldID, { values }, 200),
    );
  }, 30000);

  afterAll(async function () {
    await Fields.delete(fieldID, 204);
    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch (err) {
        testLog(err);
      }
    }
  });

  it("should create a buffer suitable for file creation and reading", async function () {
    const { body: checkField } = await Fields.getByID(fieldID, 200);
    expect(checkField.totalValuesSize).to.equal(itemsToAdd.length);
    const exportResponse = await Fields.exportListItems(fieldID, 200);
    expect(exportResponse.statusCode).to.equal(200);
    const buffer = Buffer.from("\ufeff" + exportResponse.body);
    fs.writeFileSync(filePath, buffer, "utf8");
    let bufferFromFile;
    try {
      bufferFromFile = fs.readFileSync(filePath);
    } catch {
      bufferFromFile = "error";
    }
    expect(bufferFromFile).to.not.equal("error");
    expect(bufferFromFile.length).to.not.equal(0);
  });

  it("should export list item duplicates that are different by newline characters", async function () {
    const fieldBody = {
      values: [
        { name: "4 . 0. 2 | Developer-Caused Delays Per/Day (Verified Documentation)" },
        { name: "4 . 0. 2 | \nDeveloper-Caused Delays Per/Day\n(Verified Documentation)\n\n" },
        { name: "4 . 0. 2 | Developer-Caused Delays Per/Day (Verified Documentation)\n" },
        { name: "4 . 0. 2 | Developer-Caused Delays Per/Day (Verified Documentation)\r\n\r\n" },
      ],
      name: "CustomTest2",
      uiType: FieldUIType.list,
    };
    const { body: createdField } = await Fields.create(fieldBody, 200);
    const { body: checkField } = await Fields.getByID(createdField.ID, 200);
    expect(checkField.totalValuesSize).to.equal(fieldBody.values.length);
    const exportResponse = await Fields.exportListItems(createdField.ID, 200);
    expect(exportResponse.statusCode).to.equal(200);
    const buffer = Buffer.from("\ufeff" + exportResponse.body);
    fs.writeFileSync(filePath, buffer, "utf8");
    let bufferFromFile;
    try {
      bufferFromFile = fs.readFileSync(filePath);
    } catch {
      bufferFromFile = "error";
    }
    expect(bufferFromFile).to.not.equal("error");
    expect(bufferFromFile.length).to.not.equal(0);

    const fileDataArrayForCheck = String.fromCodePoint(...bufferFromFile);
    fieldBody.values.forEach(({ name }) => expect(fileDataArrayForCheck).to.have.string(name));
  });
});
