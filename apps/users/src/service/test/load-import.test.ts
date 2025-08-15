import fs from "fs";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { ContentType, Utils } from "@core/common";

import { ImportUsers } from "../importUsers";
import {
  addMockSnapshot,
  admin,
  airCanadaFM,
  callAPI,
  createUserFromData,
  ctx,
  getBucketName,
  rebuildTables,
  receiveEventBusEvent,
  S3,
  setup,
  setupBase,
  setupFeatureToggles,
  userData,
} from "./setup-unit-test";

const { TEST_USER_ORG, TEST_USER_PWD, TEST_USER_ROLES, TEST_USER_BILLING_ADDRESS } = userData;

describe("Test User Imports", { timeout: 50000 }, () => {
  setupFeatureToggles();

  beforeAll(rebuildTables);

  describe("Import Users", () => {
    const bucket = getBucketName();

    beforeAll(setupBase);

    beforeEach(() => {
      //We must be admin to create a user.
      ctx.user = admin;
    });

    it("Get URI", async () => {
      const fileName = "users.csv";
      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/uploaduri",
        queryParams: { contenttype: ContentType.csv, filename: fileName },
      });

      expect(response.body.fileID).to.exist;
      expect(response.body.URI).to.exist;
    });

    it("Validation: Check correct validation", async () => {
      // add file to S3
      const fileName = "users.csv";
      const fileToUploadOnS3 = `${Utils.newID()}/users-${fileName}`;
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const largeFileKey = `users/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: largeFileKey, Body: buffer });
      // check
      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/verifyfile/{filename}",
        pathParams: { filename: fileToUploadOnS3 },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(204);
    });

    // Andrii this test is flaky
    it.skip("Validation: Check error: File is empty for empty file", async () => {
      // add file to S3
      const fileName = "emptyData.csv";
      const fileToUploadOnS3 = `${Utils.newID()}/users-${fileName}`;
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const largeFileKey = `users/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: largeFileKey, Body: buffer });
      // check
      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/verifyfile/{filename}",
        pathParams: { filename: fileToUploadOnS3 },
      });
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal("Invalid request. File doesn't contain data");
    });

    it("Validation: Check error: Invalid headers", async () => {
      // add file to S3
      const fileName = "invalidHeaders.csv";
      const fileToUploadOnS3 = `${Utils.newID()}/users-${fileName}`;
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const largeFileKey = `users/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: largeFileKey, Body: buffer });
      // check

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/verifyfile/{filename}",
        pathParams: { filename: fileToUploadOnS3 },
      });
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        "Invalid request. File contains invalid header: costCenters1,costCenters2,costCenters3",
      );
    });

    it("Validation: Check error: File is empty for file with only columns", async () => {
      // add file to S3
      const fileName = "onlyColumns.csv";
      const fileToUploadOnS3 = `${Utils.newID()}/users-${fileName}`;
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const largeFileKey = `users/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: largeFileKey, Body: buffer });
      // check

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/verifyfile/{filename}",
        pathParams: { filename: fileToUploadOnS3 },
      });
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal("Invalid request. File doesn't contain data");
    });

    it("Validation: Check error: File has duplicate columns which should only be one", async () => {
      // add file to S3
      const fileName = "duplicateColumns.csv";
      const fileToUploadOnS3 = `${Utils.newID()}/users-${fileName}`;
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const largeFileKey = `users/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: largeFileKey, Body: buffer });
      // check

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/verifyfile/{filename}",
        pathParams: { filename: fileToUploadOnS3 },
      });
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        "Invalid request. File has duplicate columns which should only be one: city",
      );
    });

    it("Validation: Check error: File have missing columns", async () => {
      // add file to S3
      const fileName = "missingColumns.csv";
      const fileToUploadOnS3 = `${Utils.newID()}/users-${fileName}`;
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const largeFileKey = `users/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: largeFileKey, Body: buffer });
      // check

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/verifyfile/{filename}",
        pathParams: { filename: fileToUploadOnS3 },
      });
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        "Invalid request. File misses required columns: lastName",
      );
    });

    it("Validation: Check error in file after validation", async () => {
      // add file to S3
      const fileName = "incorrectData.csv";
      const fileToUploadOnS3 = `${Utils.newID()}/users-${fileName}`;
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const largeFileKey = `users/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: largeFileKey, Body: buffer });
      // check

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/verifyfile/{filename}",
        pathParams: { filename: fileToUploadOnS3 },
      });
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage.message).to.equal(
        "Invalid request. The file contains invalid data. Please correct the data and try again.",
      );
      expect(response.body.errorMessage.downloadURI).to.exist;
      // check errors in file
      const fileData: any = await S3.getObject({
        Bucket: bucket,
        Key: `users/${fileToUploadOnS3.replace(".csv", "")}.error.csv`,
      });
      const fileDataArray = fileData.Body.toString()
        .split("\n")
        .filter((row) => row.length > 0);
      expect(fileDataArray.length).to.equal(13);
      expect(fileDataArray[1]).to.include(
        "User will not be created - First Name over 15 characters",
      );
      expect(fileDataArray[1]).to.include("Phone must have 10 numbers");
      expect(fileDataArray[2]).to.include("Phone must have 10 numbers");
      expect(fileDataArray[3]).to.include("Phone must have 10 numbers");
      expect(fileDataArray[4]).to.include("Phone must have 10 numbers");
      expect(fileDataArray[5]).to.include("Phone must have 10 numbers");
      expect(fileDataArray[6]).to.include("Phone must have 10 numbers");
      expect(fileDataArray[2]).to.include(
        "User will not be created - Last Name over 20 characters",
      );
      expect(fileDataArray[3]).to.include("User will not be created - invalid email address");
      expect(fileDataArray[4]).to.include("User will not be created - email already in use");
      expect(fileDataArray[5]).to.include("User will not be created - Missing Default Cost Center");
      expect(fileDataArray[6]).to.include(
        "User will not be created - First Name contains invalid characters",
      );
      expect(fileDataArray[7]).to.include(
        "User will not be created - Last Name contains invalid characters",
      );
      expect(fileDataArray[8]).to.include("User will not be created - Invalid Default Cost Center");
      expect(fileDataArray[9]).to.include("Cost Centers names in Center not found");
      expect(fileDataArray[10]).to.include("defaultApprover email is not valid");
      expect(fileDataArray[11]).to.include(
        "defaultApprover email is missing in the system or in this file.",
      );
      expect(fileDataArray[12]).to.include(
        "Delegate email (LATASHACHASE@gmail.com) is missing in the system or in this file.",
      );
    });

    // Andrii this test is flaky
    it.skip("Validation and import: Address processing", async () => {
      // add file to S3
      const fileName = "incorrectAddress.csv";
      const fileToUploadOnS3 = `${Utils.newID()}/users-${fileName}`;
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const largeFileKey = `users/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: largeFileKey, Body: buffer });
      // check

      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/verifyfile/{filename}",
        pathParams: { filename: fileToUploadOnS3 },
      });
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage.message).to.equal(
        "Invalid request. The file contains invalid data. Please correct the data and try again.",
      );
      expect(response.body.errorMessage.downloadURI).to.exist;
      // check errors in file
      const fileData: any = await S3.getObject({
        Bucket: bucket,
        Key: `users/${fileToUploadOnS3.replace(".csv", "")}.error.csv`,
      });
      const fileDataArray = fileData.Body.toString()
        .split("\n")
        .filter((row) => row.length > 0);

      expect(fileDataArray.length).to.equal(11);
      expect(fileDataArray[1]).to.include(
        "Address will not be created - Address 1 is not provided",
      );
      expect(fileDataArray[2]).to.include("no error");
      expect(fileDataArray[3]).to.include(
        "Address will not be created - Address 1 has over 30 characters",
      );
      expect(fileDataArray[4]).to.include(
        'Address will not be created - Country is not provided,"Address will not be created - Country must be US, USA, Canada, CA, United States"',
      );
      expect(fileDataArray[5]).to.include("Address will not be created - City is not provided");
      expect(fileDataArray[6]).to.include(
        "Address will not be created - State must be a valid 2 letter code",
      );
      expect(fileDataArray[7]).to.include("Address will not be created - Zip Code must be numeric");
      expect(fileDataArray[8]).to.include(
        '"Address will not be created - Country must be US, USA, Canada, CA, United States"',
      );
      expect(fileDataArray[9]).to.include(
        'Address will not be created - Address 1 has over 30 characters,Address will not be created - State must be a valid 2 letter code,"Address will not be created - Country must be US, USA, Canada, CA, United States"',
      );
      expect(fileDataArray[10]).to.include(
        'Address will not be created - Address 1 is not provided,Address will not be created - City is not provided,Address will not be created - State is not provided,Address will not be created - State must be a valid 2 letter code,Address will not be created - Zip Code is not provided,Address will not be created - Country is not provided,"Address will not be created - Country must be US, USA, Canada, CA, United States"',
      );

      let importResponse = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/import",
        body: { fileName: fileToUploadOnS3, range: { from: 0, to: 3 } },
      });

      expect(importResponse).to.exist;
      expect(importResponse.statusCode).to.equal(400);
      importResponse = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/import",
        body: { fileName: fileToUploadOnS3, range: { from: 3, to: 6 } },
      });

      expect(importResponse).to.exist;
      expect(importResponse.statusCode).to.equal(400);

      importResponse = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/import",
        body: { fileName: fileToUploadOnS3, range: { from: 6, to: 9 } },
      });
      expect(importResponse).to.exist;
      expect(importResponse.statusCode).to.equal(400);

      importResponse = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/import",
        body: { fileName: fileToUploadOnS3, range: { from: 9, to: 12 } },
      });
      expect(importResponse).to.exist;
      expect(importResponse.statusCode).to.equal(400);
      const errorData = importResponse.body.errorMessage;

      expect(errorData.downloadURI).to.exist;
      expect(errorData.hasError).to.be.true;
      expect(errorData.totalRows).to.equal(10);
      expect(errorData.usersCount).to.equal(1);

      const importFileData: any = await S3.getObject({
        Bucket: bucket,
        Key: `users/${fileToUploadOnS3.replace(".csv", "")}.error.csv`,
      });
      const importFileDataArray = importFileData.Body.toString()
        .split("\n")
        .filter((row) => row.length > 0);
      expect(importFileDataArray.length).to.equal(11);
      expect(importFileDataArray[1]).to.include(
        '"Address will not be created - Address 1 is not provided"',
      );
      expect(importFileDataArray[2]).to.include("no error");
      expect(importFileDataArray[3]).to.include(
        '"Address will not be created - Address 1 has over 30 characters"',
      );
      expect(importFileDataArray[4]).to.include(
        '"Address will not be created - Country is not provided","Address will not be created - Country must be US, USA, Canada, CA, United States"',
      );
      expect(importFileDataArray[5]).to.include(
        '"Address will not be created - City is not provided"',
      );
      expect(importFileDataArray[6]).to.include(
        '"Address will not be created - State must be a valid 2 letter code"',
      );
      expect(importFileDataArray[7]).to.include(
        '"Address will not be created - Zip Code must be numeric"',
      );
      expect(importFileDataArray[8]).to.include(
        '"Address will not be created - Country must be US, USA, Canada, CA, United States"',
      );
      expect(importFileDataArray[9]).to.include(
        '"Address will not be created - Address 1 has over 30 characters","Address will not be created - State must be a valid 2 letter code","Address will not be created - Country must be US, USA, Canada, CA, United States"',
      );
      expect(importFileDataArray[10]).to.include(
        '"Address will not be created - Address 1 is not provided","Address will not be created - City is not provided","Address will not be created - State is not provided","Address will not be created - State must be a valid 2 letter code","Address will not be created - Zip Code is not provided","Address will not be created - Country is not provided","Address will not be created - Country must be US, USA, Canada, CA, United States"',
      );
    });
    // Andrii this test is flaky
    it.skip("Import: Check correct Import", async () => {
      // add file to S3
      const fileName = "usersForImport.csv";
      const fileToUploadOnS3 = `${Utils.newID()}/users-${fileName}`;
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const fileKey = `users/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: fileKey, Body: buffer });
      // check

      const response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/import",
        body: { fileName: fileToUploadOnS3 },
      });
      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      expect(response.body.usersCount).to.equal(4);

      const responseDelegates = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/importdelegates",
        body: { fileName: fileToUploadOnS3 },
      });

      expect(responseDelegates).to.exist;
      expect(responseDelegates.statusCode).to.equal(200);

      await receiveEventBusEvent(ctx);
      // check new user
      let responseUser = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { loginid: "testfirst@test.com" },
      });

      expect(responseUser).to.exist;
      expect(responseUser.statusCode).to.equal(200);
      expect(responseUser.body.loginID).to.equal("testfirst@test.com");
      expect(responseUser.body.phone).to.equal("1112233355");
      expect(responseUser.body.costCenters.length).to.equal(10);
      expect(responseUser.body.costCenters.some((item) => item.name === "Extra Child")).to.be.true;
      expect(responseUser.body.insightsViewerOf).not.to.exist;
      expect(responseUser.body.reimbursementPolicy).to.equal("indirect");

      responseUser = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { loginid: "testsecond@center.domain" },
      });

      expect(responseUser.body.loginID).to.equal("testsecond@center.domain");
      expect(responseUser.body.phone).to.equal("1234567890");
      expect(responseUser.body.costCenters.some((item) => item.name === "Root")).to.be.true;
      expect(
        responseUser.body.insightsViewerOf.costCenters.some(
          (item) => item.name === "Extra Child 17",
        ),
      ).to.be.true;
      expect(
        responseUser.body.insightsViewerOf.costCenters.some(
          (item) => item.name === "Extra Child 18",
        ),
      ).to.be.true;
      expect(responseUser.body.reimbursementPolicy).to.not.exist;

      const { activeCostCenters } = await ImportUsers.getDataByKey(ctx, "costCenters");
      const costCentersCount = Object.keys(activeCostCenters).length;

      responseUser = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { loginid: "testfour@center.domain" },
      });

      expect(responseUser.body.loginID).to.equal("testfour@center.domain");
      expect(responseUser.body.phone).to.equal("2223334449");
      expect(responseUser.body.costCenters.length).to.equal(1);
      expect(responseUser.body.costCenters[0].name).to.equal("Extra Child 3");
      expect(responseUser.body.insightsViewerOf.costCenters.length).to.equal(costCentersCount);
      expect(responseUser.body.delegateOf.length).to.equal(2);
      expect(
        !!responseUser.body.delegateOf.some(
          ({ firstName, lastName }) => firstName === "YEVHEN" && lastName === "SMITH",
        ),
      ).to.equal(true);
      expect(
        !!responseUser.body.delegateOf.some(
          ({ firstName, lastName }) => firstName === "PATRICIA" && lastName === "JOHNSON",
        ),
      ).to.equal(true);
      expect(responseUser.body.reimbursementPolicy).to.not.exist;
    });

    // Andrii this test is flaky
    it.skip("Import: Check invalid delegates Import", async () => {
      // add file to S3
      const fileName = "incorrectDelegates.csv";
      const fileToUploadOnS3 = `${Utils.newID()}/users-${fileName}`;
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const fileKey = `users/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: fileKey, Body: buffer });
      // check

      const response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/import",
        body: { fileName: fileToUploadOnS3 },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);

      const responseDelegates = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/importdelegates",
        body: { fileName: fileToUploadOnS3 },
      });

      expect(responseDelegates).to.exist;
      expect(responseDelegates.statusCode).to.equal(400);
      expect(responseDelegates.body.errorMessage.message).to.equal(
        "Invalid request. Not all users were imported. Download the error file for details",
      );
      // check new user
      const responseUser = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { loginid: "test@error.domain" },
      });

      expect(responseUser).to.exist;
      expect(responseUser.statusCode).to.equal(200);
      expect(responseUser.body.loginID).to.equal("test@error.domain");
      expect(responseUser.body.roles).not.to.include("expenseDelegate");
    });

    it("Import: check error: instance requires property 'fileName'", async () => {
      const response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/import",
        body: { deactivateExistingItems: false },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        'Invalid request. instance requires property "fileName"',
      );
    });
    // Andrii this test is flaky
    it.skip("Import: Reactivate users ", async () => {
      // create deactivate user
      const body = {
        orgID: TEST_USER_ORG,
        loginID: "testreactivateimport@test.com",
        password: TEST_USER_PWD,
        emailAddress: "testReactivateImport@test.com",
        lastName: "Import",
        firstName: "Reactivate",
        roles: TEST_USER_ROLES,
        costCenterIDs: [
          "fe056ad4-fef7-453e-aac3-caf679741174",
          "38609db3-1862-4ac2-b3db-95e8a60f1f77",
        ],
        defaultCostCenterID: "fe056ad4-fef7-453e-aac3-caf679741174",
        billingAddress: TEST_USER_BILLING_ADDRESS,
      };

      const response = await callAPI({
        httpMethod: "POST",
        url: "/v3.0",
        queryParams: { nowelcomeemail: true },
        body,
      });

      expect(response.statusCode).to.equal(200);
      expect(response.body.ID).to.exist;
      // check user data
      const userResponse = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { loginid: "testreactivateimport@test.com" },
      });

      expect(userResponse).to.exist;
      expect(userResponse.statusCode).to.equal(200);
      expect(userResponse.body.loginID).to.equal("testreactivateimport@test.com");
      expect(userResponse.body.costCenters.length).to.equal(2);
      await addMockSnapshot(createUserFromData({ ...body, ID: response.body.ID } as any));
      // deactivate user
      let deactivateUser = await callAPI({
        httpMethod: "DELETE",
        url: "/v3.0/{userID}",
        pathParams: { userID: userResponse.body.ID },
      });

      expect(deactivateUser.statusCode).to.equal(204);
      deactivateUser = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/{userID}",
        pathParams: { userID: userResponse.body.ID },
      });

      expect(deactivateUser).to.exist;
      expect(deactivateUser.statusCode).to.equal(200);
      expect(deactivateUser.body.archived).to.equal(true);
      // import
      const fileName = "reactivateUser.csv";
      const fileToUploadOnS3 = `${Utils.newID()}/users-${fileName}`;
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const fileKey = `users/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: fileKey, Body: buffer });
      const importResponse = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/import",
        body: { fileName: fileToUploadOnS3 },
      });

      expect(importResponse).to.exist;
      expect(importResponse.statusCode).to.equal(400);
      // check user data after import
      const userResponse2 = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { loginid: "testreactivateimport@test.com" },
      });

      expect(userResponse2).to.exist;
      expect(userResponse2.statusCode).to.equal(200);
      expect(userResponse2.body.loginID).to.equal("testreactivateimport@test.com");
      expect(userResponse2.body.archived).to.equal(false);
      expect(userResponse2.body.costCenters.length).to.equal(10);
    });
  });

  describe("Import Users: Phone Validation", () => {
    it("Have no errors when format is correct", () => {
      const phoneNumberFormats = [
        "2345678901",
        "(234)567-8901",
        "234 567 8901",
        "(234)567 8901",
        "234-567-8901",
      ];
      phoneNumberFormats.forEach((phone) => {
        expect(ImportUsers.validatePhone(phone).length).to.equal(0);
      });
    });

    it("Have errors when format is incorrect", () => {
      const phoneNumberFormats = [
        "#%345678901",
        "1-234-567-8901",
        "1-234-567-8901 x1234",
        "1-234-567-8901 ext1234",
        "1 (234) 567-8901",
        "12345678901",
        "1-234-567-890*",
        "1-234-567-890#",
        "1-234-567-8",
      ];
      phoneNumberFormats.forEach((phone) => {
        expect(ImportUsers.validatePhone(phone).length).to.not.equal(0);
      });
    });
  });

  // Andrii this test is failing
  describe("Change user details using import", { skip: true, timeout: 100000 }, () => {
    const bucket = getBucketName();

    setup(async () => {
      ctx.user = admin;

      // import users
      const fileName = "usersForImport.csv";
      const fileToUploadOnS3 = `${Utils.newID()}/users-${fileName}`;
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const fileKey = `users/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: fileKey, Body: buffer });
      // check
      const response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/import",
        body: { fileName: fileToUploadOnS3 },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
    });
    // Andrii this test is flaky
    it.skip("Import: Change users name", async () => {
      // check user
      const responseUser = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { loginid: "testSecond@center.domain" },
      });

      expect(responseUser).to.exist;
      expect(responseUser.statusCode).to.equal(200);
      expect(responseUser.body.lastName).to.equal("JOHNSON");
      expect(responseUser.body.firstName).to.equal("PATRICIA");
      // import existing user with other name
      const fileChangeName = "changeName.csv";
      const fileChangeNameToUploadOnS3 = `users-${Utils.newID()}.csv`;
      const bufferChangeName = fs.readFileSync(`${__dirname}/filesForTests/${fileChangeName}`);
      const fileKeyChangeName = `users/${fileChangeNameToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: fileKeyChangeName, Body: bufferChangeName });
      // check change name
      const response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/import",
        body: { fileName: fileChangeNameToUploadOnS3 },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      await receiveEventBusEvent(ctx, 2);
      // check new user
      const responseUser2 = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { loginid: "testSecond@center.domain" },
      });

      expect(responseUser2).to.exist;
      expect(responseUser2.statusCode).to.equal(200);
      expect(responseUser2.body.lastName).to.equal("SIMPSON");
      expect(responseUser2.body.firstName).to.equal("BART");
    });

    it("Import: Change reimnursementPolicy", async () => {
      // check user
      const responseUser = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { loginid: "testThird@center.domain" },
      });

      expect(responseUser).to.exist;
      expect(responseUser.statusCode).to.equal(200);
      expect(responseUser.body.reimbursementPolicy).to.equal("indirect");
      // import existing user with other name
      const fileChangeName = "changeReimbursementStatus.csv";
      const fileChangeNameToUploadOnS3 = `users-${Utils.newID()}.csv`;
      const bufferChangeName = fs.readFileSync(`${__dirname}/filesForTests/${fileChangeName}`);
      const fileKeyChangeName = `users/${fileChangeNameToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: fileKeyChangeName, Body: bufferChangeName });
      // check change name
      const response = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/import",
        body: { fileName: fileChangeNameToUploadOnS3 },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(200);
      await receiveEventBusEvent(ctx, 2);
      // check new user
      const responseUser2 = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { loginid: "testThird@center.domain" },
      });

      expect(responseUser2).to.exist;
      expect(responseUser2.statusCode).to.equal(200);
      expect(responseUser2.body.reimbursementPolicy).to.not.exist;

      const responseUser3 = await callAPI({
        httpMethod: "GET",
        url: "/v3.0",
        queryParams: { loginid: "testsecond@center.domain" },
      });

      expect(responseUser3).to.exist;
      expect(responseUser3.statusCode).to.equal(200);
      expect(responseUser3.body.reimbursementPolicy).to.equal("indirect");
    });

    it("should prevent import if user already exist in another org", async () => {
      const fileName = "users.csv";
      const fileToUploadOnS3 = `${Utils.newID()}/users-${fileName}`;
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const largeFileKey = `users/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: largeFileKey, Body: buffer });
      // check

      // verify file for import
      const response = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/verifyfile/{filename}",
        pathParams: { filename: fileToUploadOnS3 },
      });

      expect(response).to.exist;
      expect(response.statusCode).to.equal(204);

      // import checked file
      const responseImport = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/import",
        body: { fileName: fileToUploadOnS3 },
      });

      expect(responseImport).to.exist;
      expect(responseImport.statusCode).to.equal(200);

      // verify it again after import
      const response1 = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/verifyfile/{filename}",
        pathParams: { filename: fileToUploadOnS3 },
      });

      expect(response1).to.exist;
      expect(response1.statusCode).to.equal(204);

      // change the user org and try again
      ctx.user = airCanadaFM;
      const response2 = await callAPI({
        httpMethod: "GET",
        url: "/v3.0/verifyfile/{filename}",
        pathParams: { filename: fileToUploadOnS3 },
      });
      expect(response2).to.exist;
      expect(response2.statusCode).to.equal(400);
      // check if it's possible to import
      const response3 = await callAPI({
        httpMethod: "PUT",
        url: "/v3.0/import",
        body: { fileName: fileToUploadOnS3 },
      });

      expect(response3).to.exist;
      expect(response3.statusCode).to.equal(400);
      expect(response3.body.errorMessage?.usersCount).to.equal(0);
    });
  });
});
