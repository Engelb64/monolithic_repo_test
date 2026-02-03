import * as fs from "fs";
import * as _ from "lodash";
import { afterEach, beforeAll, describe, expect, it } from "vitest";

import { Utils } from "@core/common";

import { FieldUIType } from "../Types";
import { companyCostCenter, engineeringCostCenter, Fields, setup } from "./setup-unit-tests";
import { parseFileData, S3, TestUtils } from "./utils";

describe(
  "Bulk Import: Upload CSV file with field items",
  { timeout: 20_000, sequential: true },
  () => {
    beforeAll(setup);
    // Fields.getListItemsFileURI: GET /v3.0/fields/values/uploaduri
    // Fields.verifyListItemsFile: GET /v3.0/fields/values/verifyfile
    // Fields.importListItems: PUT /v3.0/fields/{fieldID}/values/importlistitems
    let bucket = TestUtils.getBucketName();
    it("Correct get URI for import", async () => {
      const fieldBody = {
        defaultValue: "check",
        values: [{ name: "item 1" }, { name: "check 1" }, { name: "3S test name" }],
        name: "CustomTest",
        uiType: FieldUIType.list,
      };
      const { body: createdField } = await Fields.create(fieldBody, 200);
      const responseURI = await Fields.getListItemsFileURI(createdField.ID, "text.csv", 200);
      expect(responseURI.body.fileID).to.exist;
      expect(responseURI.body.URI).to.exist;
    });

    it("Correct import list items file", async () => {
      const fieldBody = {
        defaultValue: "check",
        values: [{ name: "item 1" }, { name: "check 1" }, { name: "3S test name" }],
        name: "CustomTest",
        uiType: FieldUIType.list,
      };
      const { body: createdField } = await Fields.create(fieldBody, 200);
      const fileToUploadOnS3 = `test-${Utils.newID()}.csv`;
      //Load the csv file in S3
      const fileName = "testFile.csv";
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const key = `list-field/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: key, Body: buffer });
      // get URI
      const responseURI = await Fields.getListItemsFileURI(createdField.ID, "text.csv", 200);
      expect(responseURI.body.fileID).to.exist;
      expect(responseURI.body.URI).to.exist;
      // validate file
      const verityResponse = await Fields.verifyListItemsFile(fileToUploadOnS3, 200);
      expect(verityResponse.body.importListItemsWithVisibilityRules).to.be.false;
      // confirm upload file
      const requestBody = { fileName: fileToUploadOnS3, deactivateExistingItems: true };
      const importResponse = await Fields.importListItems(createdField.ID, requestBody, 200);
      expect(importResponse.body.totalCount).to.exist;
      expect(importResponse.body.deactivateItemsCount).to.exist;
      expect(importResponse.body.totalCount).to.equal(13);
      expect(importResponse.body.deactivateItemsCount).to.equal(1);
      // check add new list items
      const { body: checkField } = await Fields.getByID(createdField.ID, 200);
      expect(checkField.values).to.exist;
      expect(checkField.values.some((item) => (item.name = "test"))).to.be.true;
    });

    it("Check deactivate and reactivate list items", { timeout: 300000 }, async () => {
      const fieldBody = {
        defaultValue: "check",
        values: [],
        name: "CustomTest",
        uiType: FieldUIType.list,
      };
      const { body: createdField } = await Fields.create(fieldBody, 200);
      const correctFileOnS3 = `test-${Utils.newID()}.csv`;
      const fileWithDuplicatesOnS3 = `test-${Utils.newID()}.csv`;
      // upload and import correct file
      const fileName = "correctFile.csv";
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      await S3.putObject({ Bucket: bucket, Key: `list-field/${correctFileOnS3}`, Body: buffer });
      let verifyResponse = await Fields.verifyListItemsFile(correctFileOnS3, 200);
      expect(verifyResponse.body.importListItemsWithVisibilityRules).to.be.false;
      const requestBody = { fileName: correctFileOnS3, deactivateExistingItems: false };
      const importResponse = await Fields.importListItems(createdField.ID, requestBody, 200);
      expect(importResponse.body.totalCount).to.exist;
      expect(importResponse.body.deactivateItemsCount).to.exist;
      expect(importResponse.body.totalCount).to.equal(10);
      expect(importResponse.body.deactivateItemsCount).to.equal(0);
      const countResponse1 = await Fields.getPaginatedItemsForAField(
        200,
        createdField.ID,
        0,
        // @ts-expect-error TS2345
        null,
        null,
        null,
        true,
        null,
        false,
        true,
      );
      expect(countResponse1.body.totalCount).to.equal(importResponse.body.totalCount);
      const fileWithDuplicates = "fileWithDuplicates.csv";
      const bufferDuplicates = fs.readFileSync(`${__dirname}/filesForTests/${fileWithDuplicates}`);
      await S3.putObject({
        Bucket: bucket,
        Key: `list-field/${fileWithDuplicatesOnS3}`,
        Body: bufferDuplicates,
      });
      verifyResponse = await Fields.verifyListItemsFile(fileWithDuplicatesOnS3, 200);
      expect(verifyResponse.body.importListItemsWithVisibilityRules).to.be.false;
      const requestBody2 = { fileName: fileWithDuplicatesOnS3, deactivateExistingItems: true };
      const secondImportResponse = await Fields.importListItems(createdField.ID, requestBody2, 200);
      expect(secondImportResponse.body.totalCount).to.exist;
      expect(secondImportResponse.body.deactivateItemsCount).to.exist;
      expect(secondImportResponse.body.totalCount).to.equal(5);
      expect(secondImportResponse.body.deactivateItemsCount).to.equal(5);
      // check field items after upload file with duplicates
      const { body: checkFieldAfterDuplicates } = await Fields.getByID(createdField.ID, 200);
      expect(checkFieldAfterDuplicates.values).to.exist;
      expect(checkFieldAfterDuplicates.values.length).to.equal(15);
      expect(checkFieldAfterDuplicates.values.filter((item) => item.isDeleted).length).to.equal(5);
      expect(checkFieldAfterDuplicates.values.filter((item) => !item.isDeleted).length).to.equal(
        10,
      );
      // reactivate
      const reactivateRequestBody = { fileName: correctFileOnS3, deactivateExistingItems: false };
      const reactivateImportResponse = await Fields.importListItems(
        createdField.ID,
        reactivateRequestBody,
        200,
      );
      expect(reactivateImportResponse.body.totalCount).to.exist;
      expect(reactivateImportResponse.body.deactivateItemsCount).to.exist;
      expect(reactivateImportResponse.body.totalCount).to.equal(0);
      expect(reactivateImportResponse.body.deactivateItemsCount).to.equal(0);
      const { body: checkFieldAfterReactivate } = await Fields.getByID(createdField.ID, 200);
      expect(checkFieldAfterReactivate.values).to.exist;
      expect(checkFieldAfterReactivate.values.length).to.equal(15);
      expect(checkFieldAfterReactivate.values.filter((item) => item.isDeleted).length).to.equal(0);
      expect(checkFieldAfterReactivate.values.filter((item) => !item.isDeleted).length).to.equal(
        15,
      );
    });

    it("Correct import list item duplicates that are different by newline characters", async () => {
      const fieldBody = {
        defaultValue: "check",
        values: [{ name: "item 1" }, { name: "check 1" }, { name: "3S test name" }],
        name: "CustomTest",
        uiType: FieldUIType.list,
      };
      const { body: createdField } = await Fields.create(fieldBody, 200);
      const fileToUploadOnS3 = `test-${Utils.newID()}.csv`;
      //Load the csv file in S3
      const fileName = "testFileNewlineCharacters.csv";
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const key = `list-field/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: key, Body: buffer });
      // get URI
      const responseURI = await Fields.getListItemsFileURI(createdField.ID, "text.csv", 200);
      expect(responseURI.body.fileID).to.exist;
      expect(responseURI.body.URI).to.exist;
      // validate file
      const verifyResponse = await Fields.verifyListItemsFile(fileToUploadOnS3, 200);
      expect(verifyResponse.body.importListItemsWithVisibilityRules).to.be.false;
      // confirm upload file
      const requestBody = { fileName: fileToUploadOnS3, deactivateExistingItems: true };
      const importResponse = await Fields.importListItems(createdField.ID, requestBody, 200);
      expect(importResponse.body.totalCount).to.exist;
      expect(importResponse.body.deactivateItemsCount).to.exist;
      expect(importResponse.body.totalCount).to.equal(2);
      expect(importResponse.body.deactivateItemsCount).to.equal(fieldBody.values.length);
      // check add new list items
      const { body: checkField } = await Fields.getByID(createdField.ID, 200);
      expect(checkField.values).to.exist;
      expect(checkField.values.length).to.equal(fieldBody.values.length + 2);
    });

    it("Check file validation with different languages", async () => {
      const fileToUploadOnS3 = `test-${Utils.newID()}.csv`;
      const fileName = "differentLanguages.csv";
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const key = `list-field/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: key, Body: buffer });
      const verifyResponse = await Fields.verifyListItemsFile(fileToUploadOnS3, 200);
      expect(verifyResponse.body.importListItemsWithVisibilityRules).to.be.false;
    });

    it("Get URI check error 'Missing required parameter contenttype'", async () => {
      const fieldBody = {
        defaultValue: "check",
        values: [{ name: "item 1" }, { name: "check 1" }, { name: "3S test name" }],
        name: "CustomTest",
        uiType: FieldUIType.list,
      };
      const { body: createdField } = await Fields.create(fieldBody, 200);
      const response = await Fields.getListItemsFileURI(createdField.ID, undefined, 400);
      expect(response.body.errorMessage).to.include(
        "Invalid request. Missing required parameter 'contenttype'.",
      );
    });

    it("Validate file check error 'Missing required parameter filename'", async () => {
      const response = await Fields.verifyListItemsFile(undefined, 400);
      expect(response.body.errorMessage).to.include(
        "Invalid request. Missing required parameter 'filename'.",
      );
    });

    it("Check Empty file", async () => {
      const fileToUploadOnS3 = `empty-${Utils.newID()}.csv`;
      const fileName = "emptyData.csv";
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const key = `list-field/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: key, Body: buffer });
      // validate empty file
      const response = await Fields.verifyListItemsFile(fileToUploadOnS3, 400);
      expect(response.body.errorMessage).to.include("File is empty");
    });

    it("Check incorect file", async () => {
      const fileToUploadOnS3 = `jpg-${Utils.newID()}.csv`;
      const fileName = "testImg.jpg";
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const key = `list-field/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: key, Body: buffer });
      // validate incorect file
      const response = await Fields.verifyListItemsFile(fileToUploadOnS3, 400);
      expect(response.body.errorMessage).to.include("Invalid file format");
    });

    it("Check the mapping rules file", async () => {
      const fileToUploadOnS3 = `mapping-${Utils.newID()}.csv`;
      const fileName = "testMapping.csv";
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const key = `list-field/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: key, Body: buffer });
      // validate incorect file
      const response = await Fields.verifyListItemsFile(fileToUploadOnS3, 400);
      expect(response.body.errorMessage).to.include(
        "Invalid request. Mapping rules csv format detected - please correct the errors and re-import the corrected file",
      );
    });

    it("Import List Items: incorrect body in request", async () => {
      const requestBody = { deactivateExistingItems: true };
      const response = await Fields.importListItems("someID", requestBody, 400);
      expect(response.body.errorMessage).to.include('instance requires property "fileName"');
    });

    it("Import List Items: Field does not exist in the system", async () => {
      const requestBody = { fileName: "someFileName", deactivateExistingItems: true };
      const response = await Fields.importListItems("someID", requestBody, 404);
      expect(response.body.errorMessage).to.include("Field does not exist in the system");
    });

    describe("Import large file", { sequential: true }, () => {
      bucket = TestUtils.getBucketName();
      const fileToUploadOnS3 = `test-${Utils.newID()}.csv`;
      const mediumFileToUploadOnS3 = `test-${Utils.newID()}.csv`;
      const emptyFileToUploadOnS3 = `test-${Utils.newID()}.csv`;
      let fieldID;

      beforeAll(async () => {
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
        // add largeFile to S3
        const largeFileName = "testLarge.csv";
        const bufferL = fs.readFileSync(`${__dirname}/filesForTests/${largeFileName}`);
        const largeFileDataForCheck = parseFileData(bufferL);
        const largeFileKey = `list-field/${fileToUploadOnS3}`;
        await S3.putObject({ Bucket: bucket, Key: largeFileKey, Body: bufferL });
        let verifyResponse = await Fields.verifyListItemsFile(fileToUploadOnS3, 200);
        expect(verifyResponse.body.importListItemsWithVisibilityRules).to.be.false;
        const fileData: any = await S3.getObject({
          Bucket: bucket,
          Key: `list-field/${fileToUploadOnS3}`,
        });
        const fileDataArray = parseFileData(fileData.Body);
        expect(largeFileDataForCheck?.length).to.equal(fileDataArray?.length);
        // add emptyFile to S3
        const emptyFileName = "emptyData.csv";
        const bufferE = fs.readFileSync(`${__dirname}/filesForTests/${emptyFileName}`);
        const emptyFileKey = `list-field/${emptyFileToUploadOnS3}`;
        await S3.putObject({ Bucket: bucket, Key: emptyFileKey, Body: bufferE });

        const mediumFileName = "half-testLarge.csv";
        const bufferM = fs.readFileSync(`${__dirname}/filesForTests/${mediumFileName}`);
        const mediumFileKey = `list-field/${mediumFileToUploadOnS3}`;
        await S3.putObject({ Bucket: bucket, Key: mediumFileKey, Body: bufferM });
        verifyResponse = await Fields.verifyListItemsFile(mediumFileToUploadOnS3, 200);
        expect(verifyResponse.body.importListItemsWithVisibilityRules).to.be.false;
      });

      it("Import large file in empty Field", { timeout: 3000000 }, async () => {
        const requestBody = { fileName: fileToUploadOnS3, deactivateExistingItems: false };
        const importResponse = await Fields.importListItems(fieldID, requestBody, 200);
        expect(importResponse.body.totalCount).to.exist;
        expect(importResponse.body.deactivateItemsCount).to.exist;
        expect(importResponse.body.totalCount).to.equal(100000);
        expect(importResponse.body.deactivateItemsCount).to.equal(0);
        // wait for add 100000 items to ES
        const itemsCountFromFile = importResponse.body.totalCount;
        let currentItemsCountFromES = 0;
        do {
          await Utils.wait(1000);
          const countResponse = await Fields.getPaginatedItemsForAField(
            200,
            fieldID,
            0,

            // @ts-expect-error TS2345
            null,
            null,
            null,
            true,
            null,
            false,
            true,
          );
          currentItemsCountFromES = countResponse.body.totalCount;
        } while (itemsCountFromFile != currentItemsCountFromES);
        // check add new list items
        const { body: checkField } = await Fields.getByID(fieldID, 200);
        expect(checkField.values).to.exist;
        expect(checkField.totalValuesSize).to.equal(100000);
      });

      it(
        "Import the same file, with the deactivateExistingItems flag",
        { timeout: 3000000 },
        async () => {
          // confirm upload file
          const requestBody = { fileName: fileToUploadOnS3, deactivateExistingItems: true };
          const importResponse = await Fields.importListItems(fieldID, requestBody, 200);
          expect(importResponse.body.totalCount).to.exist;
          expect(importResponse.body.deactivateItemsCount).to.exist;
          expect(importResponse.body.totalCount).to.equal(0);
          expect(importResponse.body.deactivateItemsCount).to.equal(0);
          // wait for check 1000 items to ES
          await Utils.wait(1000);
          // check add new list items
          const { body: checkField } = await Fields.getByID(fieldID, 200);
          expect(checkField.values).to.exist;
          expect(checkField.totalValuesSize).to.equal(100000);
          expect(checkField.values[0].isDeleted).to.be.false;
          expect(checkField.values[10].isDeleted).to.be.false;
          expect(checkField.values[99].isDeleted).to.be.false;
        },
      );

      it(
        "Import empty file, with the deactivateExistingItems flag for deactivate all items",
        { timeout: 3000000 },
        async () => {
          // confirm upload file
          const { body: initialField } = await Fields.getByID(fieldID, 200);
          expect(initialField.values).to.exist;

          const requestBody = { fileName: emptyFileToUploadOnS3, deactivateExistingItems: true };
          const importResponse = await Fields.importListItems(fieldID, requestBody, 200);
          expect(importResponse.body.totalCount).to.exist;
          expect(importResponse.body.deactivateItemsCount).to.exist;
          expect(importResponse.body.totalCount).to.equal(0);
          expect(importResponse.body.deactivateItemsCount).to.equal(100000);
          // wait for deactivate 1000 items to ES
          const deactivateItemsCountFromFile = importResponse.body.deactivateItemsCount;
          let deactivateItemsCountFromES = 0;
          do {
            await Utils.wait(1000);
            const countResponse = await Fields.getPaginatedItemsForAField(
              200,
              fieldID,
              0,

              // @ts-expect-error TS2345
              null,
              null,
              null,
              true,
              null,
              false,
              true,
            );
            deactivateItemsCountFromES = countResponse.body.deactivateItemsCount;
          } while (deactivateItemsCountFromFile != deactivateItemsCountFromES);
          // check add new list items
          const { body: checkField } = await Fields.getByID(fieldID, 200);
          expect(checkField.values).to.exist;
          expect(checkField.totalValuesSize).to.equal(100000);
          expect(checkField.values[0].isDeleted).to.be.true;
          expect(checkField.values[10].isDeleted).to.be.true;
          expect(checkField.values[99].isDeleted).to.be.true;
        },
      );

      it(
        "Import empty file, with false deactivateExistingItems flag for activate all items",
        { timeout: 3000000 },
        async () => {
          // confirm upload file
          const { body: initialField } = await Fields.getByID(fieldID, 200);
          expect(initialField.values).to.exist;

          const requestBody = { fileName: fileToUploadOnS3, deactivateExistingItems: false };
          const importResponse = await Fields.importListItems(fieldID, requestBody, 200);
          expect(importResponse.body.totalCount).to.exist;
          expect(importResponse.body.deactivateItemsCount).to.exist;
          expect(importResponse.body.totalCount).to.equal(0);
          expect(importResponse.body.deactivateItemsCount).to.equal(0);
          // check add new list items
          const { body: checkField } = await Fields.getByID(fieldID, 200);
          expect(checkField.values).to.exist;
          expect(checkField.totalValuesSize).to.equal(100000);
          expect(checkField.values[0].isDeleted).to.be.false;
          expect(checkField.values[1].isDeleted).to.be.false;
          expect(checkField.values[10].isDeleted).to.be.false;
          expect(checkField.values[99].isDeleted).to.be.false;

          const requestBodyHalf = {
            fileName: mediumFileToUploadOnS3,
            deactivateExistingItems: true,
          };
          const importResponseHalf = await Fields.importListItems(fieldID, requestBodyHalf, 200);
          expect(importResponseHalf.body.totalCount).to.equal(0);
          expect(importResponseHalf.body.deactivateItemsCount).to.equal(50000);
          const { body: checkFieldHalf } = await Fields.getByID(fieldID, 200);
          expect(checkFieldHalf.values).to.exist;
          expect(checkFieldHalf.totalValuesSize).to.equal(100000);
        },
      );
    });

    describe("Import list item with visibility rules", { sequential: true }, () => {
      bucket = TestUtils.getBucketName();
      const fileWithDuplicateColumnsToUploadS3 = `test-${Utils.newID()}.csv`;
      const fileWithInvalidColumnsToUploadS3 = `test-${Utils.newID()}.csv`;
      const fileWithMissingColumnsToUploadS3 = `test-${Utils.newID()}.csv`;
      const fileWithInvalidValueToUploadS3 = `test-${Utils.newID()}.csv`;
      const correctFileToUploadS3 = `test-${Utils.newID()}.csv`;
      const fileForCorrectImportToUploadS3 = `test-${Utils.newID()}.csv`;
      const fileForDeactivationItemsAndRulesToUploadS3 = `test-${Utils.newID()}.csv`;
      const fileForImportWithIsDeactivateToUploadS3 = `test-${Utils.newID()}.csv`;
      const fileForCheckImportWithExistingRuleToUploadS3 = `test-${Utils.newID()}.csv`;
      const firstFileForAggregationToUploadS3 = `test-${Utils.newID()}.csv`;
      const secondFileForAggregationToUploadS3 = `test-${Utils.newID()}.csv`;
      const fileWithOneRuleToUploadS3 = `test-${Utils.newID()}.csv`;
      const fileWithoutOperatorsToUploadS3 = `test-${Utils.newID()}.csv`;
      const thirdFileForAggregationToUploadS3 = `test-${Utils.newID()}.csv`;
      const fileWithExistingRuleToUploadS3 = `test-${Utils.newID()}.csv`;
      const fourthFileForAggregationToUploadS3 = `test-${Utils.newID()}.csv`;
      const secondFileWithExistingRuleToUploadS3 = `test-${Utils.newID()}.csv`;
      const fileWithDoubleQuoteToUploadS3 = `test-${Utils.newID()}.csv`;
      const fifthFileForAggregationToUploadS3 = `test-${Utils.newID()}.csv`;

      const fileWithDuplicateColumnsName = "fileWithDuplicateColumns.csv";
      const fileWithInvalidColumnsName = "fileWithInvalidColumns.csv";
      const fileWithMissingColumnsName = "fileWithMissingColumns.csv";
      const fileWithInvalidValueToName = "fileWithInvalidValue.csv";
      const correctFileName = "correctFileWithVisibilityRules.csv";
      const fileForCorrectImportName = "fileForCorrectImport.csv";
      const fileForDeactivationItemsAndRulesName = "fileForDeactivationItemsAndRules.csv";
      const fileForImportWithIsDeactivateName = "fileForImportWithIsDeactivate.csv";
      const fileForCheckImportWithExistingRuleName = "fileForCheckImportWithExistingRule.csv";
      const firstFileForAggregationName = "firstFileForAggregation.csv";
      const secondFileForAggregationName = "secondFileForAggregation.csv";
      const fileWithOneRuleName = "fileWithOneRule.csv";
      const fileWithoutOperatorsName = "fileWithoutOperators.csv";
      const thirdFileForAggregationName = "thirdFileForAggregation.csv";
      const fileWithExistingRuleName = "fileWithExistingRule.csv";
      const fourthFileForAggregationName = "fourthFileForAggregation.csv";
      const secondFileWithExistingRuleName = "secondFileWithExistingRule.csv";
      const fifthFileWithAggregationRuleName = "fifthFileForAggregation.csv";
      const fileWithDoubleQuoteName = "fileWithDoubleQuote.csv";

      let fieldID;

      beforeAll(async () => {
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
        /*
            Upload file for it = Should return error (file has duplicate columns)
        */
        let buffer = fs.readFileSync(
          `${__dirname}/filesForTests/visibilityRulesImport/listItems/${fileWithDuplicateColumnsName}`,
        );
        const fileWithDuplicateColumnsKey = `list-field/${fileWithDuplicateColumnsToUploadS3}`;
        await S3.putObject({ Bucket: bucket, Key: fileWithDuplicateColumnsKey, Body: buffer });
        /*
           Upload file for it = Should return error (file with invalid columns)
        */
        buffer = fs.readFileSync(
          `${__dirname}/filesForTests/visibilityRulesImport/listItems/${fileWithInvalidColumnsName}`,
        );
        const fileWithInvalidColumnsKey = `list-field/${fileWithInvalidColumnsToUploadS3}`;
        await S3.putObject({ Bucket: bucket, Key: fileWithInvalidColumnsKey, Body: buffer });
        /*
            Upload file for it = Should return error (file with missing columns)
        */
        buffer = fs.readFileSync(
          `${__dirname}/filesForTests/visibilityRulesImport/listItems/${fileWithMissingColumnsName}`,
        );
        const fileWithMissingColumnsKey = `list-field/${fileWithMissingColumnsToUploadS3}`;
        await S3.putObject({ Bucket: bucket, Key: fileWithMissingColumnsKey, Body: buffer });
        /*
            Upload file
        */
        buffer = fs.readFileSync(
          `${__dirname}/filesForTests/visibilityRulesImport/listItems/${correctFileName}`,
        );
        const correctFileKey = `list-field/${correctFileToUploadS3}`;
        await S3.putObject({ Bucket: bucket, Key: correctFileKey, Body: buffer });
        const verifyResponse = await Fields.verifyListItemsFile(correctFileToUploadS3, 200);
        expect(verifyResponse.body.importListItemsWithVisibilityRules).to.be.true;
        /*
           Upload file for it = Should return file with errors (file with invalid values)
        */
        buffer = fs.readFileSync(
          `${__dirname}/filesForTests/visibilityRulesImport/listItems/${fileWithInvalidValueToName}`,
        );
        const fileWithInvalidValueKey = `list-field/${fileWithInvalidValueToUploadS3}`;
        await S3.putObject({ Bucket: bucket, Key: fileWithInvalidValueKey, Body: buffer });
        /*
         * 	Upload file for it = Import should pass without errors
         * */
        buffer = fs.readFileSync(
          `${__dirname}/filesForTests/visibilityRulesImport/listItems/${fileForCorrectImportName}`,
        );
        const fileToCorrectImportKey = `list-field/${fileForCorrectImportToUploadS3}`;
        await S3.putObject({ Bucket: bucket, Key: fileToCorrectImportKey, Body: buffer });
        /*
         * 	Upload file for it = Import should pass without errors
         * */
        buffer = fs.readFileSync(
          `${__dirname}/filesForTests/visibilityRulesImport/listItems/${fileForDeactivationItemsAndRulesName}`,
        );
        const fileForDeactivationItemsAndRulesKey = `list-field/${fileForDeactivationItemsAndRulesToUploadS3}`;
        await S3.putObject({
          Bucket: bucket,
          Key: fileForDeactivationItemsAndRulesKey,
          Body: buffer,
        });
        /*
         *  Upload file for it = Import should pass success with isDeactivate = true
         * */
        buffer = fs.readFileSync(
          `${__dirname}/filesForTests/visibilityRulesImport/listItems/${fileForImportWithIsDeactivateName}`,
        );
        const fileToImportWithIsDeactivateKey = `list-field/${fileForImportWithIsDeactivateToUploadS3}`;
        await S3.putObject({ Bucket: bucket, Key: fileToImportWithIsDeactivateKey, Body: buffer });
        /*
         *  Upload file for it = Import should not add a rule if there is one for the field
         * */
        buffer = fs.readFileSync(
          `${__dirname}/filesForTests/visibilityRulesImport/listItems/${fileForCheckImportWithExistingRuleName}`,
        );
        const fileForCheckImportWithExistingRuleKey = `list-field/${fileForCheckImportWithExistingRuleToUploadS3}`;
        await S3.putObject({
          Bucket: bucket,
          Key: fileForCheckImportWithExistingRuleKey,
          Body: buffer,
        });
        /*
         *  Upload file for it = Import should pass success with isDeactivate = true and there are no rules for deactivation
         * */
        buffer = fs.readFileSync(
          `${__dirname}/filesForTests/visibilityRulesImport/listItems/${fileWithOneRuleName}`,
        );
        const fileWithOneRuleKey = `list-field/${fileWithOneRuleToUploadS3}`;
        await S3.putObject({ Bucket: bucket, Key: fileWithOneRuleKey, Body: buffer });
        /*
         *  Upload file for it = Check correct set default operators
         * */
        buffer = fs.readFileSync(
          `${__dirname}/filesForTests/visibilityRulesImport/listItems/${fileWithoutOperatorsName}`,
        );
        const fileWithoutOperatorsKey = `list-field/${fileWithoutOperatorsToUploadS3}`;
        await S3.putObject({ Bucket: bucket, Key: fileWithoutOperatorsKey, Body: buffer });
        /*
         *  Upload file for it = Check correct aggregation mechanism
         * */
        buffer = fs.readFileSync(
          `${__dirname}/filesForTests/visibilityRulesImport/listItems/${firstFileForAggregationName}`,
        );
        const firstFileForAggregationKey = `list-field/${firstFileForAggregationToUploadS3}`;
        await S3.putObject({ Bucket: bucket, Key: firstFileForAggregationKey, Body: buffer });
        /*
         *  Upload file for it = Check correct aggregation mechanism (with deactivateExistingItems = true)
         * */
        buffer = fs.readFileSync(
          `${__dirname}/filesForTests/visibilityRulesImport/listItems/${secondFileForAggregationName}`,
        );
        const secondFileForAggregationKey = `list-field/${secondFileForAggregationToUploadS3}`;
        await S3.putObject({ Bucket: bucket, Key: secondFileForAggregationKey, Body: buffer });
        /*
         *  Upload file for it = Check correct aggregation mechanism with existing rules and deactivateExistingItems = true
         * */
        buffer = fs.readFileSync(
          `${__dirname}/filesForTests/visibilityRulesImport/listItems/${thirdFileForAggregationName}`,
        );
        const thirdFileForAggregationKey = `list-field/${thirdFileForAggregationToUploadS3}`;
        await S3.putObject({ Bucket: bucket, Key: thirdFileForAggregationKey, Body: buffer });
        /*
         *  Upload file for it = Check correct import with existing rule (deactivateExistingItems = true)
         * */
        buffer = fs.readFileSync(
          `${__dirname}/filesForTests/visibilityRulesImport/listItems/${fileWithExistingRuleName}`,
        );
        let fileWithExistingRuleKey = `list-field/${fileWithExistingRuleToUploadS3}`;
        await S3.putObject({ Bucket: bucket, Key: fileWithExistingRuleKey, Body: buffer });
        buffer = fs.readFileSync(
          `${__dirname}/filesForTests/visibilityRulesImport/listItems/${secondFileWithExistingRuleName}`,
        );
        fileWithExistingRuleKey = `list-field/${secondFileWithExistingRuleToUploadS3}`;
        await S3.putObject({ Bucket: bucket, Key: fileWithExistingRuleKey, Body: buffer });
        /*
         *  Upload file for it = Check correct import rules with receipt
         * */
        buffer = fs.readFileSync(
          `${__dirname}/filesForTests/visibilityRulesImport/listItems/${fourthFileForAggregationName}`,
        );
        const fourthFileForAggregationKey = `list-field/${fourthFileForAggregationToUploadS3}`;
        await S3.putObject({ Bucket: bucket, Key: fourthFileForAggregationKey, Body: buffer });
        /*
         *  Upload file for it = Check correct aggregation mechanism (deactivateVisibilityRules = true, deactivateExistingItems = true)
         * */
        buffer = fs.readFileSync(
          `${__dirname}/filesForTests/visibilityRulesImport/listItems/${fifthFileWithAggregationRuleName}`,
        );
        const fifthFileForAggregationKey = `list-field/${fifthFileForAggregationToUploadS3}`;
        await S3.putObject({ Bucket: bucket, Key: fifthFileForAggregationKey, Body: buffer });
        /*
         *  Upload file for it = Check correct import rules with double quote characters
         * */
        buffer = fs.readFileSync(
          `${__dirname}/filesForTests/visibilityRulesImport/listItems/${fileWithDoubleQuoteName}`,
        );
        const fileWithDoubleQuoteKey = `list-field/${fileWithDoubleQuoteToUploadS3}`;
        await S3.putObject({ Bucket: bucket, Key: fileWithDoubleQuoteKey, Body: buffer });
      });

      afterEach(async () => {
        const response = await Fields.getByID(fieldID, 200);
        const listItemsID = response.body.values?.map(({ ID }) => ID) ?? [];
        if (listItemsID.length) {
          await Fields.deleteVisibilityRules(fieldID, listItemsID, 204);
          for await (const listItemID of listItemsID) {
            await Fields.deleteListItemByID({
              expectedStatusCode: 204,
              fieldID,
              listItemID,
              hardDelete: true,
            });
          }
        }
      });

      it("Should not return error, if file has no header and no rules, ", async () => {
        const fileWithoutHeaderToUploadOnS3 = `without-header-${Utils.newID()}.csv`;
        let fileName = "fileWithoutHeader.csv";
        let buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
        let key = `list-field/${fileWithoutHeaderToUploadOnS3}`;
        await S3.putObject({ Bucket: bucket, Key: key, Body: buffer });

        let response = await Fields.verifyListItemsFile(fileWithoutHeaderToUploadOnS3, 200);
        expect(response.body.importListItemsWithVisibilityRules).to.be.false;

        const fileWithIncorrectHeaderToUploadOnS3 = `with-incorrect-header-${Utils.newID()}.csv`;
        fileName = "fileWithIncorrectHeader.csv";
        buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
        key = `list-field/${fileWithIncorrectHeaderToUploadOnS3}`;
        await S3.putObject({ Bucket: bucket, Key: key, Body: buffer });

        response = await Fields.verifyListItemsFile(fileWithIncorrectHeaderToUploadOnS3, 200);
        expect(response.body.importListItemsWithVisibilityRules).to.be.false;
      });

      it("Should return error (file has duplicate columns)", async () => {
        const response = await Fields.verifyListItemsFile(fileWithDuplicateColumnsToUploadS3, 400);
        expect(response.body.errorMessage).to.equal(
          "Invalid request. File contains duplicate columns: conditionrule, cost center",
        );
      });

      it("Should return error (file with invalid columns)", async () => {
        const response = await Fields.verifyListItemsFile(fileWithInvalidColumnsToUploadS3, 400);
        expect(response.body.errorMessage).to.equal(
          "Invalid request. File contains Invalid Condition Criteria Name that cannot be matched to an existing field: invalid field, amountone, amountthre",
        );
      });

      it("Should return error (file with missing columns)", async () => {
        const response = await Fields.verifyListItemsFile(fileWithMissingColumnsToUploadS3, 400);
        expect(response.body.errorMessage).to.equal(
          "Invalid request. File misses required columns: cost center",
        );
      });

      it("Should return file with errors (file with invalid values)", async () => {
        const verifyResponse = await Fields.verifyListItemsFile(
          fileWithInvalidValueToUploadS3,
          200,
        );
        expect(verifyResponse.body.importListItemsWithVisibilityRules).to.be.true;
        const requestBody = {
          fileName: fileWithInvalidValueToUploadS3,
          importListItemsWithVisibilityRules:
            verifyResponse.body.importListItemsWithVisibilityRules,
        };
        const response: any = await Fields.importListItems(fieldID, requestBody, 400);
        expect(response.body.message).to.equal(
          "Not all list items were imported. Download the error file for details",
        );
        expect(response.body.downloadURI).to.exist;

        const file = (await S3.getObject({
          Bucket: bucket,
          Key: `list-field/${fileWithInvalidValueToUploadS3}`.replace(".csv", ".error.csv"),
        })) as any;
        const fileBodyArray = String.fromCodePoint(...file.Body)
          .split("\n")
          .filter((row) => row.length);
        expect(fileBodyArray[1])
          .to.include("item1")
          .and.to.include("Non-existent rule value for column 'cost center'.");
        expect(fileBodyArray[2])
          .to.include("item2")
          .and.to.include(
            "Invalid condition criteria operator 'equals' for column 'cost center:operator'",
          );
        expect(fileBodyArray[3]).to.include("item3").and.to.include("Incorrect rule operator.");
        expect(fileBodyArray[4])
          .to.include("item4")
          .and.to.include("Invalid value 'str' for column 'amount'");
        expect(fileBodyArray[5])
          .to.include("item5")
          .and.to.include("Invalid condition criteria operator 'aea' for column 'amount:operator'");
        expect(fileBodyArray[6])
          .to.include("item6")
          .and.to.include("'cost center' is missing value.");
        expect(fileBodyArray[7])
          .to.include("item10")
          .and.to.include("There is only one value for receipt");
      });

      it("Import should pass success", async () => {
        await Fields.addListItemsValues(fieldID, { values: [{ name: "item5" }] }, 200);
        const verifyResponse = await Fields.verifyListItemsFile(
          fileForCorrectImportToUploadS3,
          200,
        );
        expect(verifyResponse.body.importListItemsWithVisibilityRules).to.be.true;
        const requestBody = {
          fileName: fileForCorrectImportToUploadS3,
          importListItemsWithVisibilityRules:
            verifyResponse.body.importListItemsWithVisibilityRules,
        };
        let response: any = await Fields.importListItems(fieldID, requestBody, 200);
        expect(response.body.totalCount).to.equal(4);
        expect(response.body.deactivateItemsCount).to.equal(0);
        expect(response.body.downloadURI).not.to.exist;

        response = await Fields.getByID(fieldID, 200);
        const visibilityRulesWithoutID = response.body.visibilityRules.map((rule) =>
          _.omit(rule, ["ID"]),
        );
        expect(visibilityRulesWithoutID)
          .to.have.lengthOf(4)
          .and.to.deep.include.members([
            {
              if: "all",
              conditions: [
                {
                  property: "costCenterID",
                  value: companyCostCenter.ID,
                  operator: "eq",
                },
                {
                  property: "amount",
                  value: 1000,
                  operator: "eq",
                },
                {
                  property: "amount",
                  value: 500,
                  operator: "gt",
                },
              ],
            },
            {
              if: "all",
              conditions: [
                {
                  property: "costCenterID",
                  value: engineeringCostCenter.ID,
                  operator: "neq",
                },
                {
                  property: "amount",
                  value: 1000,
                  operator: "eq",
                },
                {
                  property: "amount",
                  value: 500,
                  operator: "gt",
                },
              ],
            },
            {
              if: "any",
              conditions: [
                {
                  property: "costCenterID",
                  value: engineeringCostCenter.ID,
                  operator: "neq",
                },
                {
                  property: "amount",
                  value: 500,
                  operator: "eq",
                },
              ],
            },
            {
              if: "any",
              conditions: [
                {
                  property: "costCenterID",
                  value: engineeringCostCenter.ID,
                  operator: "eq",
                },
                {
                  property: "amount",
                  value: 200,
                  operator: "eq",
                },
              ],
            },
          ]);
      });

      it("Import should handle properly deactivation options (deactivateVisibilityRules = false, deactivateExistingItems = true)", async () => {
        // import base items with rules
        const verifyBaseItemsResponse = await Fields.verifyListItemsFile(
          fileForCorrectImportToUploadS3,
          200,
        );
        expect(verifyBaseItemsResponse.body.importListItemsWithVisibilityRules).to.be.true;
        const baseItemsRequestBody = {
          fileName: fileForCorrectImportToUploadS3,
          importListItemsWithVisibilityRules:
            verifyBaseItemsResponse.body.importListItemsWithVisibilityRules,
        };
        await Fields.importListItems(fieldID, baseItemsRequestBody, 200);

        // import file: item5 without rules, item3 deleted.
        const verifyResponse = await Fields.verifyListItemsFile(
          fileForDeactivationItemsAndRulesToUploadS3,
          200,
        );
        expect(verifyResponse.body.importListItemsWithVisibilityRules).to.be.true;
        const requestBody = {
          fileName: fileForDeactivationItemsAndRulesToUploadS3,
          deactivateExistingItems: true,
          deactivateVisibilityRules: false,
          importListItemsWithVisibilityRules:
            verifyResponse.body.importListItemsWithVisibilityRules,
        };
        const importListItemsResponse: any = await Fields.importListItems(
          fieldID,
          requestBody,
          200,
        );
        // check import results
        expect(importListItemsResponse.body.totalCount).to.equal(0);
        expect(importListItemsResponse.body.deactivateItemsCount).to.equal(1);
        expect(importListItemsResponse.body.downloadURI).not.to.exist;

        // check field
        const response = await Fields.getByID(fieldID, 200);

        // check no rules was deleted
        const visibilityRulesWithoutID = response.body.visibilityRules.map((rule) =>
          _.omit(rule, ["ID"]),
        );
        expect(visibilityRulesWithoutID)
          .to.have.lengthOf(4)
          .and.to.deep.include.members([
            {
              if: "all",
              conditions: [
                {
                  property: "costCenterID",
                  value: companyCostCenter.ID,
                  operator: "eq",
                },
                {
                  property: "amount",
                  value: 1000,
                  operator: "eq",
                },
                {
                  property: "amount",
                  value: 500,
                  operator: "gt",
                },
              ],
            },
            {
              if: "all",
              conditions: [
                {
                  property: "costCenterID",
                  value: engineeringCostCenter.ID,
                  operator: "neq",
                },
                {
                  property: "amount",
                  value: 1000,
                  operator: "eq",
                },
                {
                  property: "amount",
                  value: 500,
                  operator: "gt",
                },
              ],
            },
            {
              if: "any",
              conditions: [
                {
                  property: "costCenterID",
                  value: engineeringCostCenter.ID,
                  operator: "neq",
                },
                {
                  property: "amount",
                  value: 500,
                  operator: "eq",
                },
              ],
            },
            {
              if: "any",
              conditions: [
                {
                  property: "costCenterID",
                  value: engineeringCostCenter.ID,
                  operator: "eq",
                },
                {
                  property: "amount",
                  value: 200,
                  operator: "eq",
                },
              ],
            },
          ]);

        // check one item is deleted
        const activeItems = response.body.values.filter((item) => !item.isDeleted);
        expect(activeItems).to.have.lengthOf(4);

        // check item3 is deleted and has rule in ruleIDs array
        const item3 = response.body.values.find((item) => item.name === "item3");
        expect(item3.isDeleted).to.be.true;
        expect(item3.ruleIDs).to.have.lengthOf(1);
      });

      it("Import should handle properly deactivation options (deactivateVisibilityRules = true, deactivateExistingItems = false)", async () => {
        // import base items with rules
        const verifyBaseItemsResponse = await Fields.verifyListItemsFile(
          fileForCorrectImportToUploadS3,
          200,
        );
        expect(verifyBaseItemsResponse.body.importListItemsWithVisibilityRules).to.be.true;
        const baseItemsRequestBody = {
          fileName: fileForCorrectImportToUploadS3,
          importListItemsWithVisibilityRules:
            verifyBaseItemsResponse.body.importListItemsWithVisibilityRules,
        };
        await Fields.importListItems(fieldID, baseItemsRequestBody, 200);

        // import file: item5 without rules, item3 deleted.
        const verifyResponse = await Fields.verifyListItemsFile(
          fileForDeactivationItemsAndRulesToUploadS3,
          200,
        );
        expect(verifyResponse.body.importListItemsWithVisibilityRules).to.be.true;
        const requestBody = {
          fileName: fileForDeactivationItemsAndRulesToUploadS3,
          deactivateExistingItems: false,
          deactivateVisibilityRules: true,
          importListItemsWithVisibilityRules:
            verifyResponse.body.importListItemsWithVisibilityRules,
        };
        const importListItemsResponse: any = await Fields.importListItems(
          fieldID,
          requestBody,
          200,
        );
        // check import results
        expect(importListItemsResponse.body.totalCount).to.equal(0);
        expect(importListItemsResponse.body.deactivateItemsCount).to.equal(0);
        expect(importListItemsResponse.body.downloadURI).not.to.exist;
        // check field
        const response = await Fields.getByID(fieldID, 200);

        // check item5 and item3 rules was deleted
        const visibilityRulesWithoutID = response.body.visibilityRules.map((rule) =>
          _.omit(rule, ["ID"]),
        );
        expect(visibilityRulesWithoutID)
          .to.have.lengthOf(2)
          .and.to.deep.include.members([
            {
              if: "all",
              conditions: [
                {
                  property: "costCenterID",
                  value: companyCostCenter.ID,
                  operator: "eq",
                },
                {
                  property: "amount",
                  value: 1000,
                  operator: "eq",
                },
                {
                  property: "amount",
                  value: 500,
                  operator: "gt",
                },
              ],
            },
            {
              if: "all",
              conditions: [
                {
                  property: "costCenterID",
                  value: engineeringCostCenter.ID,
                  operator: "neq",
                },
                {
                  property: "amount",
                  value: 1000,
                  operator: "eq",
                },
                {
                  property: "amount",
                  value: 500,
                  operator: "gt",
                },
              ],
            },
          ]);

        // check no item was deleted
        const activeItems = response.body.values.filter((item) => !item.isDeleted);
        expect(activeItems).to.have.lengthOf(5);
      });

      it("Import should handle properly deactivation options (deactivateVisibilityRules = true, deactivateExistingItems = true)", async () => {
        // import base items with rules
        const verifyBaseItemsResponse = await Fields.verifyListItemsFile(
          fileForCorrectImportToUploadS3,
          200,
        );
        expect(verifyBaseItemsResponse.body.importListItemsWithVisibilityRules).to.be.true;
        const baseItemsRequestBody = {
          fileName: fileForCorrectImportToUploadS3,
          importListItemsWithVisibilityRules:
            verifyBaseItemsResponse.body.importListItemsWithVisibilityRules,
        };
        await Fields.importListItems(fieldID, baseItemsRequestBody, 200);

        // import file: item5 without rules, item3 deleted.
        const verifyResponse = await Fields.verifyListItemsFile(
          fileForDeactivationItemsAndRulesToUploadS3,
          200,
        );
        expect(verifyResponse.body.importListItemsWithVisibilityRules).to.be.true;
        const requestBody = {
          fileName: fileForDeactivationItemsAndRulesToUploadS3,
          deactivateExistingItems: true,
          deactivateVisibilityRules: true,
          importListItemsWithVisibilityRules:
            verifyResponse.body.importListItemsWithVisibilityRules,
        };
        const importListItemsResponse: any = await Fields.importListItems(
          fieldID,
          requestBody,
          200,
        );
        // check import results
        expect(importListItemsResponse.body.totalCount).to.equal(0);
        expect(importListItemsResponse.body.deactivateItemsCount).to.equal(1);
        expect(importListItemsResponse.body.downloadURI).not.to.exist;
        // check field
        const response = await Fields.getByID(fieldID, 200);

        // check item5 and item3 rules was deleted
        const visibilityRulesWithoutID = response.body.visibilityRules.map((rule) =>
          _.omit(rule, ["ID"]),
        );
        expect(visibilityRulesWithoutID)
          .to.have.lengthOf(2)
          .and.to.deep.include.members([
            {
              if: "all",
              conditions: [
                {
                  property: "costCenterID",
                  value: companyCostCenter.ID,
                  operator: "eq",
                },
                {
                  property: "amount",
                  value: 1000,
                  operator: "eq",
                },
                {
                  property: "amount",
                  value: 500,
                  operator: "gt",
                },
              ],
            },
            {
              if: "all",
              conditions: [
                {
                  property: "costCenterID",
                  value: engineeringCostCenter.ID,
                  operator: "neq",
                },
                {
                  property: "amount",
                  value: 1000,
                  operator: "eq",
                },
                {
                  property: "amount",
                  value: 500,
                  operator: "gt",
                },
              ],
            },
          ]);

        // check one item is deleted
        const activeItems = response.body.values.filter((item) => !item.isDeleted);
        expect(activeItems).to.have.lengthOf(4);

        // check item3 is deleted and has empty ruleIDs array
        const item3 = response.body.values.find((item) => item.name === "item3");
        expect(item3.isDeleted).to.be.true;
        expect(item3.ruleIDs).to.have.lengthOf(0);
      });

      it("Import should pass success with deactivateExistingItems = true", async () => {
        const listItems = [{ name: "item5" }, { name: "item6" }];
        let response: any = await Fields.addListItemsValues(fieldID, { values: listItems }, 200);
        const rule1 = {
          if: "all",
          conditions: [
            { property: "costCenterID", operator: "eq", value: engineeringCostCenter.ID },
          ],
          listItems: [response.body.appliedChanges[0].ID],
        };
        const rule2 = {
          if: "any",
          conditions: [{ property: "costCenterID", operator: "eq", value: companyCostCenter.ID }],
          listItems: [response.body.appliedChanges[1].ID],
        };
        await Fields.addVisibilityRule(fieldID, rule1, 200);
        await Fields.addVisibilityRule(fieldID, rule2, 200);

        const verifyResponse = await Fields.verifyListItemsFile(
          fileForImportWithIsDeactivateToUploadS3,
          200,
        );
        expect(verifyResponse.body.importListItemsWithVisibilityRules).to.be.true;
        const requestBody = {
          fileName: fileForImportWithIsDeactivateToUploadS3,
          deactivateExistingItems: true,
          importListItemsWithVisibilityRules:
            verifyResponse.body.importListItemsWithVisibilityRules,
        };
        response = await Fields.importListItems(fieldID, requestBody, 200);
        expect(response.body.totalCount).to.equal(4);
        expect(response.body.deactivateItemsCount).to.equal(2);
        expect(response.body.downloadURI).not.to.exist;

        response = await Fields.getByID(fieldID, 200);
        const deactivatedListItemsName = response.body.values
          .filter((listItem) => listItem.isDeleted)
          .map((listItem) => listItem.name);
        expect(deactivatedListItemsName)
          .to.have.lengthOf(2)
          .and.to.include.members(["item5", "item6"]);
        const visibilityRulesWithoutIDs = response.body.visibilityRules.map((rule) =>
          _.omit(rule, ["ID"]),
        );
        expect(visibilityRulesWithoutIDs)
          .to.have.lengthOf(3)
          .and.to.deep.include.members([
            {
              if: "any",
              conditions: [
                { property: "costCenterID", operator: "eq", value: companyCostCenter.ID },
              ],
            },
            {
              if: "all",
              conditions: [
                { property: "costCenterID", operator: "eq", value: companyCostCenter.ID },
                { property: "amount", operator: "eq", value: 1000 },
              ],
            },
            {
              if: "all",
              conditions: [
                { property: "costCenterID", operator: "neq", value: engineeringCostCenter.ID },
                { property: "amount", operator: "eq", value: 1000 },
              ],
            },
          ]);
      });

      it("Import should not add a rule if there is one for the field", async () => {
        const listItem = [{ name: "item1" }];
        let response: any = await Fields.addListItemsValues(fieldID, { values: listItem }, 200);
        const rule = {
          if: "all",
          conditions: [
            {
              operator: "neq",
              value: companyCostCenter.ID,
              property: "costCenterID",
            },
          ],
          listItems: [response.body.appliedChanges[0].ID],
        };

        await Fields.addVisibilityRule(fieldID, rule, 200);
        const verifyResponse = await Fields.verifyListItemsFile(
          fileForCheckImportWithExistingRuleToUploadS3,
          200,
        );
        expect(verifyResponse.body.importListItemsWithVisibilityRules).to.be.true;

        const requestBody = {
          fileName: fileForCheckImportWithExistingRuleToUploadS3,
          importListItemsWithVisibilityRules:
            verifyResponse.body.importListItemsWithVisibilityRules,
        };
        response = await Fields.importListItems(fieldID, requestBody, 200);
        expect(response.body.totalCount).to.equal(1);
        expect(response.body.deactivateItemsCount).to.equal(0);
        expect(response.body.downloadURI).not.to.exist;

        response = await Fields.getByID(fieldID, 200);
        const listItem1 = response.body.values.find((item) => item.name === "item1");
        expect(listItem1.ruleIDs).to.have.lengthOf(2);
        const listItem2 = response.body.values.find((item) => item.name === "item2");
        expect(listItem2.ruleIDs).to.have.lengthOf(1);
        const visibilityRulesWithoutIDs = response.body.visibilityRules.map((el) =>
          _.omit(el, ["ID"]),
        );
        expect(visibilityRulesWithoutIDs)
          .to.have.lengthOf(2)
          .and.to.deep.include.members([
            {
              if: "all",
              conditions: [
                {
                  operator: "neq",
                  value: companyCostCenter.ID,
                  property: "costCenterID",
                },
              ],
            },
            {
              if: "all",
              conditions: [
                {
                  operator: "eq",
                  value: engineeringCostCenter.ID,
                  property: "costCenterID",
                },
              ],
            },
          ]);
      });

      it("Import should pass success with isDeactivate = true and there are no rules for deactivation", async () => {
        const verifyResponse = await Fields.verifyListItemsFile(fileWithOneRuleToUploadS3, 200);
        expect(verifyResponse.body.importListItemsWithVisibilityRules).to.be.true;
        let requestBody: any = {
          fileName: fileWithOneRuleToUploadS3,
          importListItemsWithVisibilityRules:
            verifyResponse.body.importListItemsWithVisibilityRules,
        };
        let response = await Fields.importListItems(fieldID, requestBody, 200);
        expect(response.body.totalCount).to.equal(1);
        expect(response.body.deactivateItemsCount).to.equal(0);
        expect(response.body.downloadURI).not.to.exist;

        response = await Fields.getByID(fieldID, 200);
        let visibilityRulesWithoutID = response.body.visibilityRules.map((rule) =>
          _.omit(rule, ["ID"]),
        );
        expect(visibilityRulesWithoutID)
          .to.have.lengthOf(1)
          .and.to.deep.include.members([
            {
              if: "all",
              conditions: [
                {
                  property: "costCenterID",
                  value: companyCostCenter.ID,
                  operator: "eq",
                },
              ],
            },
          ]);

        requestBody = {
          fileName: fileWithOneRuleToUploadS3,
          deactivateExistingItems: true,
          importListItemsWithVisibilityRules:
            verifyResponse.body.importListItemsWithVisibilityRules,
        };
        response = await Fields.importListItems(fieldID, requestBody, 200);
        expect(response.body.totalCount).to.equal(0);
        expect(response.body.deactivateItemsCount).to.equal(0);
        expect(response.body.downloadURI).not.to.exist;

        response = await Fields.getByID(fieldID, 200);
        visibilityRulesWithoutID = response.body.visibilityRules.map((rule) =>
          _.omit(rule, ["ID"]),
        );
        expect(visibilityRulesWithoutID)
          .to.have.lengthOf(1)
          .and.to.deep.include.members([
            {
              if: "all",
              conditions: [
                {
                  property: "costCenterID",
                  value: companyCostCenter.ID,
                  operator: "eq",
                },
              ],
            },
          ]);
      });

      it("Check correct set default operators", async () => {
        const verifyResponse = await Fields.verifyListItemsFile(
          fileWithoutOperatorsToUploadS3,
          200,
        );
        expect(verifyResponse.body.importListItemsWithVisibilityRules).to.be.true;
        const requestBody: any = {
          fileName: fileWithoutOperatorsToUploadS3,
          importListItemsWithVisibilityRules:
            verifyResponse.body.importListItemsWithVisibilityRules,
        };
        let response = await Fields.importListItems(fieldID, requestBody, 200);
        expect(response.body.totalCount).to.equal(1);
        expect(response.body.deactivateItemsCount).to.equal(0);
        expect(response.body.downloadURI).not.to.exist;

        response = await Fields.getByID(fieldID, 200);
        const visibilityRulesWithoutID = response.body.visibilityRules.map((rule) =>
          _.omit(rule, ["ID"]),
        );
        expect(visibilityRulesWithoutID)
          .to.have.lengthOf(1)
          .and.to.deep.include.members([
            {
              if: "any",
              conditions: [
                {
                  property: "costCenterID",
                  value: companyCostCenter.ID,
                  operator: "eq",
                },
                {
                  property: "amount",
                  value: 10000,
                  operator: "gt",
                },
              ],
            },
          ]);
      });

      it("Check correct aggregation mechanism", async () => {
        const secondFieldBody = {
          values: [
            { name: "second field item 1" },
            { name: "second field item 2" },
            { name: "second field item 3" },
          ],
          name: "Second Field",
          uiType: FieldUIType.list,
        };
        const createdResponse = await Fields.create(secondFieldBody, 200);
        const {
          body: { property: secondFieldProperty },
        } = await Fields.getByID(createdResponse.body.ID, 200);

        const verifyResponse = await Fields.verifyListItemsFile(
          firstFileForAggregationToUploadS3,
          200,
        );
        expect(verifyResponse.body.importListItemsWithVisibilityRules).to.be.true;
        const requestBody = {
          fileName: firstFileForAggregationToUploadS3,
          importListItemsWithVisibilityRules:
            verifyResponse.body.importListItemsWithVisibilityRules,
        };
        let response: any = await Fields.importListItems(fieldID, requestBody, 200);
        expect(response.body.downloadURI).not.to.exist;
        expect(response.body.totalCount).to.equal(3);
        expect(response.body.deactivateItemsCount).to.equal(0);

        response = await Fields.getByID(fieldID, 200);
        const visibilityRulesWithoutIDs = response.body.visibilityRules.map((rule) =>
          _.omit(rule, ["ID"]),
        );
        expect(visibilityRulesWithoutIDs).to.have.lengthOf(3);
        expect(
          _.isEqual(visibilityRulesWithoutIDs, [
            {
              if: "all",
              conditions: [
                {
                  property: "costCenterID",
                  value: companyCostCenter.ID,
                  operator: "eq",
                },
                {
                  property: secondFieldProperty,
                  value: "second field item 1",
                  operator: "eq",
                },
              ],
            },
            {
              if: "all",
              conditions: [
                {
                  property: "costCenterID",
                  value: engineeringCostCenter.ID,
                  operator: "eq",
                },
                {
                  property: secondFieldProperty,
                  value: "second field item 2",
                  operator: "eq",
                },
              ],
            },
            {
              if: "all",
              conditions: [
                {
                  property: "costCenterID",
                  value: companyCostCenter.ID,
                  operator: "eq",
                },
                {
                  property: secondFieldProperty,
                  value: "second field item 3",
                  operator: "eq",
                },
              ],
            },
          ]),
        ).to.be.true;

        const firstListItem = response.body.values.find((listItem) => listItem.name === "item1");
        const thirdListItem = response.body.values.find((listItem) => listItem.name === "item3");
        expect(firstListItem.ruleIDs).to.deep.equal(thirdListItem.ruleIDs);
      });

      it("Check correct aggregation mechanism (with deactivateExistingItems = true)", async () => {
        const thirdFieldBody = {
          values: [
            { name: "third field item 1" },
            { name: "third field item 2" },
            { name: "third field item 3" },
          ],
          name: "Third Field",
          uiType: FieldUIType.list,
        };
        const createdResponse = await Fields.create(thirdFieldBody, 200);
        const {
          body: { property: thirdFieldProperty },
        } = await Fields.getByID(createdResponse.body.ID, 200);

        const values = [{ name: "item2" }, { name: "item3" }];
        const valuesResponse = await Fields.addListItemsValues(fieldID, { values }, 200);
        const rules = [
          {
            if: "any",
            conditions: [
              { property: "costCenterID", operator: "eq", value: engineeringCostCenter.ID },
              {
                property: thirdFieldProperty,
                operator: "nof",
                value: ["third field item 1", "third field item 2"],
              },
            ],
            listItems: [valuesResponse.body.appliedChanges[0].ID],
          },
          {
            if: "all",
            conditions: [
              { property: "costCenterID", operator: "neq", value: companyCostCenter.ID },
            ],
            listItems: [
              valuesResponse.body.appliedChanges[0].ID,
              valuesResponse.body.appliedChanges[1].ID,
            ],
          },
        ];
        for await (const rule of rules) {
          await Fields.addVisibilityRule(fieldID, rule, 200);
        }
        const verifyResponse = await Fields.verifyListItemsFile(
          secondFileForAggregationToUploadS3,
          200,
        );
        expect(verifyResponse.body.importListItemsWithVisibilityRules).to.be.true;
        const requestBody = {
          fileName: secondFileForAggregationToUploadS3,
          deactivateExistingItems: true,
          importListItemsWithVisibilityRules:
            verifyResponse.body.importListItemsWithVisibilityRules,
        };
        let response: any = await Fields.importListItems(fieldID, requestBody, 200);
        expect(response.body.downloadURI).not.to.exist;
        expect(response.body.totalCount).to.equal(1);
        expect(response.body.deactivateItemsCount).to.equal(1);

        response = await Fields.getByID(fieldID, 200);
        const visibilityRulesWithoutIDs = response.body.visibilityRules.map((rule) =>
          _.omit(rule, ["ID"]),
        );
        expect(visibilityRulesWithoutIDs).to.have.lengthOf(2);
        expect(
          _.isEqual(visibilityRulesWithoutIDs, [
            {
              if: "any",
              conditions: [
                {
                  operator: "neq",
                  value: companyCostCenter.ID,
                  property: "costCenterID",
                },
                {
                  operator: "of",
                  value: ["third field item 1", "third field item 2"],
                  property: thirdFieldProperty,
                },
              ],
            },
            {
              if: "all",
              conditions: [
                {
                  operator: "eq",
                  value: engineeringCostCenter.ID,
                  property: "costCenterID",
                },
                {
                  operator: "nof",
                  value: ["third field item 1", "third field item 2", "third field item 3"],
                  property: thirdFieldProperty,
                },
              ],
            },
          ]),
        ).to.be.true;

        const firstListItem = response.body.values.find((listItem) => listItem.name === "item1");
        const secondListItem = response.body.values.find((listItem) => listItem.name === "item2");
        expect(firstListItem.ruleIDs).to.have.lengthOf(1);
        expect(secondListItem.ruleIDs).to.have.lengthOf(1);
      });

      it("Check correct aggregation mechanism with existing rules and deactivateExistingItems = true", async () => {
        const values = [{ name: "item1" }];
        const valuesResponse = await Fields.addListItemsValues(fieldID, { values }, 200);
        const rules = [
          {
            if: "any",
            conditions: [{ property: "costCenterID", operator: "eq", value: companyCostCenter.ID }],
            listItems: [valuesResponse.body.appliedChanges[0].ID],
          },
          {
            if: "any",
            conditions: [
              { property: "costCenterID", operator: "eq", value: engineeringCostCenter.ID },
            ],
            listItems: [valuesResponse.body.appliedChanges[0].ID],
          },
        ];
        for await (const rule of rules) {
          await Fields.addVisibilityRule(fieldID, rule, 200);
        }
        const verifyResponse = await Fields.verifyListItemsFile(
          thirdFileForAggregationToUploadS3,
          200,
        );
        expect(verifyResponse.body.importListItemsWithVisibilityRules).to.be.true;
        const requestBody = {
          fileName: thirdFileForAggregationToUploadS3,
          deactivateExistingItems: true,
          importListItemsWithVisibilityRules:
            verifyResponse.body.importListItemsWithVisibilityRules,
        };
        let response: any = await Fields.importListItems(fieldID, requestBody, 200);
        expect(response.body.downloadURI).not.to.exist;
        expect(response.body.totalCount).to.equal(0);
        expect(response.body.deactivateItemsCount).to.equal(0);

        response = await Fields.getByID(fieldID, 200);
        const visibilityRulesWithoutIDs = response.body.visibilityRules.map((rule) =>
          _.omit(rule, ["ID"]),
        );
        expect(visibilityRulesWithoutIDs).to.have.lengthOf(1);
        expect(
          _.isEqual(visibilityRulesWithoutIDs, [
            {
              if: "any",
              conditions: [
                {
                  property: "costCenterID",
                  value: [engineeringCostCenter.ID, companyCostCenter.ID].sort(),
                  operator: "of",
                },
              ],
            },
          ]),
        ).to.be.true;

        const firstListItem = response.body.values.find((listItem) => listItem.name === "item1");
        expect(firstListItem.ruleIDs).to.have.lengthOf(1);
      });

      it("Check correct import with existing rule (deactivateExistingItems = true)", async () => {
        const values = [{ name: "item1" }];
        const valuesResponse = await Fields.addListItemsValues(fieldID, { values }, 200);
        let rules = [
          {
            if: "all",
            conditions: [{ property: "costCenterID", operator: "eq", value: companyCostCenter.ID }],
            listItems: [valuesResponse.body.appliedChanges[0].ID],
          },
        ];

        for await (const rule of rules) {
          await Fields.addVisibilityRule(fieldID, rule, 200);
        }
        let verifyResponse = await Fields.verifyListItemsFile(fileWithExistingRuleToUploadS3, 200);
        expect(verifyResponse.body.importListItemsWithVisibilityRules).to.be.true;
        let requestBody: any = {
          fileName: fileWithExistingRuleToUploadS3,
          deactivateExistingItems: true,
          importListItemsWithVisibilityRules:
            verifyResponse.body.importListItemsWithVisibilityRules,
        };
        let response: any = await Fields.importListItems(fieldID, requestBody, 200);
        expect(response.body.downloadURI).not.to.exist;
        expect(response.body.totalCount).to.equal(1);
        expect(response.body.deactivateItemsCount).to.equal(0);

        response = await Fields.getByID(fieldID, 200);
        let visibilityRulesWithoutIDs: any = response.body.visibilityRules.map((rule) =>
          _.omit(rule, ["ID"]),
        );
        expect(visibilityRulesWithoutIDs).to.have.lengthOf(1);
        expect(
          _.isEqual(visibilityRulesWithoutIDs, [
            {
              if: "all",
              conditions: [
                {
                  operator: "eq",
                  value: companyCostCenter.ID,
                  property: "costCenterID",
                },
              ],
            },
          ]),
        ).to.be.true;

        let firstListItem = response.body.values.find((listItem) => listItem.name === "item1");
        let secondListItem = response.body.values.find((listItem) => listItem.name === "item2");
        expect(firstListItem.ruleIDs).to.have.lengthOf(0);
        expect(secondListItem.ruleIDs).to.have.lengthOf(1);

        await Fields.deleteVisibilityRules(
          fieldID,
          response.body.values.map(({ ID }) => ID),
          204,
        );

        rules = [
          {
            if: "all",
            conditions: [{ property: "costCenterID", operator: "eq", value: companyCostCenter.ID }],
            listItems: [firstListItem.ID],
          },
          {
            if: "all",
            conditions: [
              { property: "costCenterID", operator: "eq", value: engineeringCostCenter.ID },
            ],
            listItems: [firstListItem.ID],
          },
        ];
        for await (const rule of rules) {
          await Fields.addVisibilityRule(fieldID, rule, 200);
        }
        verifyResponse = await Fields.verifyListItemsFile(
          secondFileWithExistingRuleToUploadS3,
          200,
        );
        requestBody = {
          fileName: secondFileWithExistingRuleToUploadS3,
          deactivateExistingItems: true,
          importListItemsWithVisibilityRules:
            verifyResponse.body.importListItemsWithVisibilityRules,
        };
        response = await Fields.importListItems(fieldID, requestBody, 200);
        expect(response.body.downloadURI).not.to.exist;
        expect(response.body.totalCount).to.equal(0);
        expect(response.body.deactivateItemsCount).to.equal(0);

        response = await Fields.getByID(fieldID, 200);
        visibilityRulesWithoutIDs = response.body.visibilityRules.map((rule) =>
          _.omit(rule, ["ID"]),
        );
        expect(visibilityRulesWithoutIDs).to.have.lengthOf(1);
        expect(
          _.isEqual(visibilityRulesWithoutIDs, [
            {
              if: "all",
              conditions: [
                {
                  operator: "eq",
                  value: companyCostCenter.ID,
                  property: "costCenterID",
                },
              ],
            },
          ]),
        ).to.be.true;

        firstListItem = response.body.values.find((listItem) => listItem.name === "item1");
        secondListItem = response.body.values.find((listItem) => listItem.name === "item2");
        expect(firstListItem.ruleIDs).to.have.lengthOf(1);
        expect(secondListItem.ruleIDs).to.have.lengthOf(0);
      });

      it("Check correct import rules with receipt", async () => {
        const verifyResponse = await Fields.verifyListItemsFile(
          fourthFileForAggregationToUploadS3,
          200,
        );
        expect(verifyResponse.body.importListItemsWithVisibilityRules).to.be.true;
        const requestBody = {
          fileName: fourthFileForAggregationToUploadS3,
          importListItemsWithVisibilityRules:
            verifyResponse.body.importListItemsWithVisibilityRules,
        };
        let response: any = await Fields.importListItems(fieldID, requestBody, 200);
        expect(response.body.downloadURI).not.to.exist;
        expect(response.body.totalCount).to.equal(2);
        expect(response.body.deactivateItemsCount).to.equal(0);

        response = await Fields.getByID(fieldID, 200);
        const visibilityRulesWithoutIDs = response.body.visibilityRules.map((rule) =>
          _.omit(rule, ["ID"]),
        );
        expect(visibilityRulesWithoutIDs).to.have.lengthOf(4);
        expect(
          _.isEqual(visibilityRulesWithoutIDs, [
            {
              conditions: [
                {
                  property: "costCenterID",
                  value: [engineeringCostCenter.ID, companyCostCenter.ID].sort(),
                  operator: "of",
                },
                {
                  property: "receipt",
                  value: true,
                  operator: "eq",
                },
              ],
              if: "all",
            },
            {
              conditions: [
                {
                  property: "costCenterID",
                  value: companyCostCenter.ID,
                  operator: "eq",
                },
                { property: "receipt", value: true, operator: "eq" },
              ],
              if: "all",
            },
            {
              conditions: [
                {
                  property: "costCenterID",
                  value: companyCostCenter.ID,
                  operator: "eq",
                },
                { property: "hasReceipts", value: true, operator: "eq" },
              ],
              if: "all",
            },
            {
              conditions: [
                {
                  property: "costCenterID",
                  value: companyCostCenter.ID,
                  operator: "eq",
                },
                {
                  property: "receiptAffidavit.receiptAffidavitAvailable",
                  value: true,
                  operator: "eq",
                },
              ],
              if: "all",
            },
          ]),
        ).to.be.true;
      });

      it("Check correct aggregation mechanism (deactivateVisibilityRules = true, deactivateExistingItems = true)", async () => {
        const fieldBody = {
          values: [
            { name: "06P00913 - PORT EVERGLADES SOUTH PORT TURNING NOTCH" },
            { name: "06E01215 - 2014 Hanko Workboat" },
            { name: "06E00239 - Container 40 Piile Driving" },
            { name: "06E01234 - Orion CB 415" },
            { name: "04P02613 - SH 36 at Brazos River - Dolphin Replacement" },
          ],
          name: "Project Number",
          uiType: FieldUIType.list,
        };
        const fieldResponse = await Fields.create(fieldBody, 200);
        const newField = await Fields.getByID(fieldResponse.body.ID, 200);
        const verifyResponse = await Fields.verifyListItemsFile(
          fifthFileForAggregationToUploadS3,
          200,
        );
        expect(verifyResponse.body.importListItemsWithVisibilityRules).to.be.true;
        const requestBody = {
          fileName: fifthFileForAggregationToUploadS3,
          importListItemsWithVisibilityRules:
            verifyResponse.body.importListItemsWithVisibilityRules,
          deactivateExistingItems: true,
          deactivateVisibilityRules: true,
        };
        let response: any = await Fields.importListItems(fieldID, requestBody, 200);
        expect(response.body.downloadURI).not.to.exist;
        expect(response.body.totalCount).to.equal(3);
        expect(response.body.deactivateItemsCount).to.equal(0);

        response = await Fields.getByID(fieldID, 200);
        const visibilityRulesWithoutIDs = response.body.visibilityRules.map((rule) =>
          _.omit(rule, ["ID"]),
        );
        expect(visibilityRulesWithoutIDs).to.have.lengthOf(3);
        expect(
          _.isEqual(visibilityRulesWithoutIDs, [
            {
              conditions: [
                {
                  property: newField.body.property,
                  value: [
                    "06E00239 - Container 40 Piile Driving",
                    "06P00913 - PORT EVERGLADES SOUTH PORT TURNING NOTCH",
                  ],
                  operator: "of",
                },
              ],
              if: "all",
            },
            {
              conditions: [
                {
                  property: newField.body.property,
                  value: [
                    "06E00239 - Container 40 Piile Driving",
                    "06E01215 - 2014 Hanko Workboat",
                    "06E01234 - Orion CB 415",
                  ],
                  operator: "of",
                },
              ],
              if: "all",
            },
            {
              conditions: [
                {
                  property: newField.body.property,
                  value: [
                    "04P02613 - SH 36 at Brazos River - Dolphin Replacement",
                    "06P00913 - PORT EVERGLADES SOUTH PORT TURNING NOTCH",
                  ],
                  operator: "of",
                },
              ],
              if: "all",
            },
          ]),
        ).to.be.true;
      });

      it("Check correct import rules with double quote characters", async () => {
        const verifyResponse = await Fields.verifyListItemsFile(fileWithDoubleQuoteToUploadS3, 200);
        expect(verifyResponse.body.importListItemsWithVisibilityRules).to.be.true;
        const requestBody = {
          fileName: fileWithDoubleQuoteToUploadS3,
          importListItemsWithVisibilityRules:
            verifyResponse.body.importListItemsWithVisibilityRules,
        };
        let response: any = await Fields.importListItems(fieldID, requestBody, 200);
        expect(response.body.downloadURI).not.to.exist;

        expect(response.body.totalCount).to.equal(5);
        expect(response.body.deactivateItemsCount).to.equal(0);

        response = await Fields.getByID(fieldID, 200);
        const names = response.body.values.map((v) => v.name);
        expect(["list 1", 'list"2', '"list 3"', '"list 4', 'list 5"']).to.include.members(names);
      });
    });
  },
);
