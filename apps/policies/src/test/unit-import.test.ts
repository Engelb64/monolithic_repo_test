import fs from "fs";
import { promisify } from "util";
import parse from "csv-parse";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { Utils } from "@core/common";

import { INTERNAL_VERIFY } from "../ImportCSV";
import { RuleType } from "../rules";
import { Utils as PoliciesUtils } from "../utils";
import { allFields } from "./fields";
import { Rules, setup } from "./setup-unit-tests";
import { getBucketName, S3 } from "./utils";

const parser = promisify(parse);

describe("Mapping rule type", { timeout: 50000 }, () => {
  let standardFields;
  let testRuleID;
  let bucket;
  let fileToUploadOnS3;
  let buffer;

  beforeAll(async () => {
    await setup();
    standardFields = allFields.filter((item) => item.canBeUsedOn?.includes("mappingConfiguration"));
    const ruleBody = {
      type: RuleType.mappingConfiguration,
      description: "Simple mapping rule",
      evaluation: {
        if: "all",
        conditions: [
          {
            operator: "neq",
            property: "status",
            value: "pendingSettlement",
          },
        ],
        actions: [
          {
            andSetValuesFrom: [standardFields[0].property],
            operator: "multiSetElastic",
            setValueToField: "customFields.balls_fcfb8b22-dbc8-4221-9bd6-629c39a73c5f",
          },
        ],
      },
    };

    const newRuleResponse = await Rules.create(ruleBody, 200);
    testRuleID = newRuleResponse.body.ID;
    // S3 file
    bucket = getBucketName();
    fileToUploadOnS3 = `test-${Utils.newID()}.csv`;
    const fileName = "testMapping.csv";
    buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
    const key = `mapping-rules/${fileToUploadOnS3}`;
    await S3.putObject({ Bucket: bucket, Key: key, Body: buffer });
  });

  it("Get URI for mapping items", async () => {
    const responseURI = await Rules.getMappingRuleItemsFileURI("text.csv", 200);
    expect(responseURI.body.fileID).to.exist;
    expect(responseURI.body.URI).to.exist;
  });

  it("Get URI error: Missing required parameter 'contenttype'", async () => {
    const responseURI = await Rules.getMappingRuleItemsFileURI(undefined, 400);
    expect(responseURI.body.errorMessage).to.include("Missing required parameter 'contenttype'");
  });

  it("Check correct validation mapping file", async () => {
    const fileToS3 = `test-${Utils.newID()}.csv`;
    //Load the csv file in S3
    const fileName = "testMapping.csv";
    const buff = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
    // @ts-expect-error TS2554
    const parseFile: string[][] = await parser(buff, {
      relax: true,
      relax_column_count: true,
      delimiter: ",",
    });
    // @ts-expect-error TS2532
    expect(parseFile[0].length).to.equal(7);
    const key = `mapping-rules/${fileToS3}`;
    await S3.putObject({ Bucket: bucket, Key: key, Body: buff });
    // get URI
    const responseURI = await Rules.getMappingRuleItemsFileURI("text.csv", 200);
    expect(responseURI.body.fileID).to.exist;
    expect(responseURI.body.URI).to.exist;
    // validate file
    await Rules.verifyMappingRuleItemsFileURI(testRuleID, fileToS3, 204);
    const ext = PoliciesUtils.getExtension(fileToS3);
    const verifyFile = PoliciesUtils.formatString(
      fileToS3.replace(`.${ext}`, `-${INTERNAL_VERIFY}.${ext}`),
    );
    const fileData: any = await S3.getObject({
      Bucket: bucket,
      Key: `mapping-rules/${verifyFile}`,
    });
    // @ts-expect-error TS2554
    const parseData: string[][] = await parser(fileData.Body, {
      relax: true,
      relax_column_count: true,
      delimiter: ",",
    });
    // @ts-expect-error TS2532
    expect(parseData[0].length).to.deep.equal(4);
    expect(parseData.length).to.equal(22);
    // const requestBody = { fileName: fileToS3, deactivateExistingItems: true };
    // await Rules.importRuleMappingItems(testRuleID, requestBody, 200)
  });

  it("Check validation error: Missing required parameter 'filename'.", async () => {
    const response = await Rules.verifyMappingRuleItemsFileURI(testRuleID, undefined, 400);
    expect(response.body.errorMessage).to.include(" Missing required parameter 'filename'");
  });

  it("Check validation error: Missing required parameter 'ruleID'", async () => {
    const response = await Rules.verifyMappingRuleItemsFileURI(undefined, fileToUploadOnS3, 400);
    expect(response.body.errorMessage).to.include("Missing required parameter 'ruleID'");
  });

  it("Check validation error: Not found. Invalid rule ID", async () => {
    const response = await Rules.verifyMappingRuleItemsFileURI("123", fileToUploadOnS3, 404);
    expect(response.body.errorMessage).to.include("Not found. Invalid rule ID");
  });

  it("Check validation error: File contains duplicated field names", async () => {
    // create incorrect rule
    const ruleBody = {
      type: RuleType.mappingConfiguration,
      description: "Simple mapping rule",
      evaluation: {
        if: "all",
        conditions: [
          {
            operator: "neq",
            property: "status",
            value: "pendingSettlement",
          },
        ],
        actions: [
          {
            andSetValuesFrom: [standardFields[0].property],
            operator: "multiSetElastic",
            setValueToField: "customFields.mappingConfigurationField",
          },
        ],
      },
    };
    const newRuleResponse = await Rules.create(ruleBody, 200);
    const currTestRuleID = newRuleResponse.body.ID;
    const currFileToUploadOnS3 = `test-${Utils.newID()}.csv`;
    const fileName = "multipleSetFieldName.csv";
    const buff = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
    const key = `mapping-rules/${currFileToUploadOnS3}`;
    await S3.putObject({ Bucket: bucket, Key: key, Body: buff });
    // check error
    const response = await Rules.verifyMappingRuleItemsFileURI(
      currTestRuleID,
      currFileToUploadOnS3,
      400,
    );
    expect(response.body.errorMessage).to.include("File contains duplicated field names");
  });

  it("Check validation error: Set Field in the file was not found", async () => {
    // create incorrect rule
    const ruleBody = {
      type: RuleType.mappingConfiguration,
      description: "Simple mapping rule",
      evaluation: {
        if: "all",
        conditions: [
          {
            operator: "neq",
            property: "status",
            value: "pendingSettlement",
          },
        ],
        actions: [
          {
            andSetValuesFrom: [standardFields[0].property],
            operator: "multiSetElastic",
            setValueToField: "Test44",
          },
        ],
      },
    };

    const newRuleResponse = await Rules.create(ruleBody, 200);
    const testRuleIDWithIncorrectActions = newRuleResponse.body.ID;
    // check error
    const response = await Rules.verifyMappingRuleItemsFileURI(
      testRuleIDWithIncorrectActions,
      fileToUploadOnS3,
      400,
    );
    expect(response.body.errorMessage).to.include("Set Field in the file was not found");
  });

  it("Check validation error: File is empty", async () => {
    const currFileToUploadOnS3 = `test-${Utils.newID()}.csv`;
    const fileName = "emptyData.csv";
    const buff = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
    const key = `mapping-rules/${currFileToUploadOnS3}`;
    await S3.putObject({ Bucket: bucket, Key: key, Body: buff });
    const response = await Rules.verifyMappingRuleItemsFileURI(
      testRuleID,
      currFileToUploadOnS3,
      400,
    );
    expect(response.body.errorMessage).to.include("File is empty");
  });

  it("Check validation error: File does not contain rules", async () => {
    const currFileToUploadOnS3 = `test-${Utils.newID()}.csv`;
    const fileName = "headersColumnOnly.csv";
    const buff = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
    const key = `mapping-rules/${currFileToUploadOnS3}`;
    await S3.putObject({ Bucket: bucket, Key: key, Body: buff });
    const response = await Rules.verifyMappingRuleItemsFileURI(
      testRuleID,
      currFileToUploadOnS3,
      400,
    );
    expect(response.body.errorMessage).to.include("File does not contain rules");
  });

  it("Check validation error: Invalid file format", async () => {
    const currFileToUploadOnS3 = `jpg-${Utils.newID()}.csv`;
    const fileName = "testImg.jpg";
    const buff = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
    const key = `mapping-rules/${currFileToUploadOnS3}`;
    await S3.putObject({ Bucket: bucket, Key: key, Body: buff });
    const response = await Rules.verifyMappingRuleItemsFileURI(
      testRuleID,
      currFileToUploadOnS3,
      400,
    );
    expect(response.body.errorMessage).to.include("Invalid file format");
  });

  it("Check validation error: Fields in the file are duplicated", async () => {
    const currFileToUploadOnS3 = `test-${Utils.newID()}.csv`;
    const fileName = "duplicateHeaders.csv";
    const buff = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
    const key = `mapping-rules/${currFileToUploadOnS3}`;
    await S3.putObject({ Bucket: bucket, Key: key, Body: buff });
    const response = await Rules.verifyMappingRuleItemsFileURI(
      testRuleID,
      currFileToUploadOnS3,
      400,
    );
    expect(response.body.errorMessage).to.include("Fields in the file are duplicated");
  });

  it("Check validation error: File contains Invalid Field Name that cannot be matched to an existing field", async () => {
    const currFileToUploadOnS3 = `test-${Utils.newID()}.csv`;
    const fileName = "incorrectRule.csv";
    const buff = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
    const key = `mapping-rules/${currFileToUploadOnS3}`;
    await S3.putObject({ Bucket: bucket, Key: key, Body: buff });
    const response = await Rules.verifyMappingRuleItemsFileURI(
      testRuleID,
      currFileToUploadOnS3,
      400,
    );
    expect(response.body.errorMessage).to.include(
      "File contains Invalid Field Name that cannot be matched to an existing field",
    );
  });

  it("Check import error: Check body - instance requires property 'fileName'", async () => {
    const requestBody = { deactivateExistingItems: true };
    const response = await Rules.importRuleMappingItems(testRuleID, requestBody, 400);
    expect(response.body.errorMessage).to.include('instance requires property "fileName"');
  });

  it("Check import error: Missing required parameter 'ruleID'.", async () => {
    const requestBody = { fileName: fileToUploadOnS3, deactivateExistingItems: true };
    const response = await Rules.importRuleMappingItems(undefined, requestBody, 400);
    expect(response.body.errorMessage).to.include("Missing required parameter 'ruleID'.");
  });

  it("Check import error: Invalid rule ID", async () => {
    const requestBody = { fileName: fileToUploadOnS3, deactivateExistingItems: true };
    const response = await Rules.importRuleMappingItems("123", requestBody, 404);
    expect(response.body.errorMessage).to.include("Invalid rule ID");
  });

  // TODO: implement uploadStream in S3UtilsV2 mock
  it.skip("Correct import users default approver", async () => {
    const currFileToUploadOnS3 = `test-${Utils.newID()}.csv`;
    const fileName = "usersDefaultApprover.csv";
    const buff = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
    const key = `users/${currFileToUploadOnS3}`;
    await S3.putObject({ Bucket: bucket, Key: key, Body: buff });
    const response = await Rules.importUsersDefaultApprover(currFileToUploadOnS3, 200);
    expect(response.body.usersCount).to.equal(3);
  });

  it("Import users default approver error: Missing required parameter 'filename'", async () => {
    const response = await Rules.importUsersDefaultApprover(undefined, 400);
    expect(response.body.errorMessage).to.include("Missing required parameter 'filename'");
  });

  // TODO: implement uploadStream in S3UtilsV2 mock
  it.skip("Import users default approver error: The file contains invalid data", async () => {
    const currFileToUploadOnS3 = `test-${Utils.newID()}.csv`;
    const fileName = "usersDefaultApproverError.csv";
    const buff = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
    const key = `users/${currFileToUploadOnS3}`;
    await S3.putObject({ Bucket: bucket, Key: key, Body: buff });
    const response = await Rules.importUsersDefaultApprover(currFileToUploadOnS3, 400);

    expect(response.body.errorMessage.message).to.equal(
      "Invalid request. The file contains invalid data. Please correct the data and try again.",
    );
    expect(response.body.errorMessage.downloadURI).to.exist;
    // check errors in file
    const fileData: any = await S3.getObject({
      Bucket: bucket,
      Key: `users/${fileToUploadOnS3.replace(".csv", "")}.error.csv`,
    });
    const fileDataArray = String.fromCodePoint(...fileData.Body)
      .split("\n")
      .filter((row) => row.length > 0);
    expect(fileDataArray.length).to.equal(2);
    expect(fileDataArray[1]).to.include("The user by emailAddress was not found in the system");
    expect(fileDataArray[1]).to.include(
      "The user by defaultApprover email was not found in the system",
    );
  });

  afterAll(async () => {
    await Rules.delete(testRuleID, 204);
  });
});
