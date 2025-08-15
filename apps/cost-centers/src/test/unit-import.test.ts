import * as fs from "fs";
import _ from "lodash";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { ContentType, RoleCode, Utils } from "@core/common";
import { MongoInstance } from "@core/mongo";

import { createUser } from "./external-services";
import { allOrgCostCenters, callAPI, ctx, getAPI, getBucketName, S3 } from "./setup-unit-test";

const orgID = Utils.newID();
const admin = createUser(orgID, [RoleCode.SP], "user-0-SP");
ctx.user = admin;

const mongo = new MongoInstance(ctx);

async function clearCollections() {
  // Clear all data from local mongodb
  const costCenterCollection = await mongo.getCollection("CostCenter");
  await costCenterCollection.deleteMany({});
}

describe("Import Cost Centers File", { sequential: true }, () => {
  const bucket = getBucketName();

  beforeAll(clearCollections);

  afterAll(async () => {
    await MongoInstance.close();
  });

  describe("Validation", () => {
    beforeAll(async () => {
      const api = getAPI();
      const rootCC = await callAPI(
        api,
        "POST",
        "/v3.0",
        {
          body: {
            name: "new root",
          },
        },
        ctx,
      );

      for await (const costCenter of allOrgCostCenters) {
        await callAPI(
          api,
          "POST",
          "/v3.0",
          {
            body: { ...costCenter, parentID: rootCC.body.ID },
          },
          ctx,
        );
      }
    });

    it("Get URI", async () => {
      const api = getAPI();
      const response = await callAPI(
        api,
        "GET",
        "/v3.0/uploaduri",
        {
          queryParams: {
            contenttype: ContentType.csv,
            filename: "importCostCenter",
          },
        },
        ctx,
      );
      expect(response.body.fileID).to.exist;
      expect(response.body.URI).to.exist;
    });

    it("Validate file check error 'Missing required parameter filename'", async () => {
      const api = getAPI();
      const response = await callAPI(
        api,
        "GET",
        "/v3.0/verifyfile/{filename}",
        {
          pathParams: { filename: undefined },
        },
        ctx,
      );
      expect(response.body?.errorMessage).to.include("Missing required parameter 'filename'");
    });

    it("Validation: Check correct validation", async () => {
      // add file to S3
      const fileName = "costCenters.csv";
      //change fileToUploadOnS3
      const fileToUploadOnS3 = `${Utils.newID()}/costCenters.csv`;
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const largeFileKey = `cost-centers/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: largeFileKey, Body: buffer });
      // check
      const api = getAPI();
      const response = await callAPI(
        api,
        "GET",
        "/v3.0/verifyfile/{filename}",
        {
          pathParams: { filename: fileToUploadOnS3 },
        },
        ctx,
      );

      expect(response).to.exist;
      expect(response.statusCode).to.equal(204);
    });

    it("Validation: Check error: File is empty for empty file", async () => {
      // add file to S3
      const fileName = "emptyData.csv";
      const fileToUploadOnS3 = `empty-${Utils.newID()}.csv`;
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const largeFileKey = `cost-centers/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: largeFileKey, Body: buffer });
      // check
      const api = getAPI();
      const response = await callAPI(
        api,
        "GET",
        "/v3.0/verifyfile/{filename}",
        {
          pathParams: { filename: fileToUploadOnS3 },
        },
        ctx,
      );
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal("File contains no data");
    });

    it("Validation: Check error: File of the incorrect format", async () => {
      // add file to S3
      const fileName = "incorrectFormat.xlsx";
      const fileToUploadOnS3 = `incorrect-${Utils.newID()}.csv`;
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const largeFileKey = `cost-centers/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: largeFileKey, Body: buffer });
      // check
      const api = getAPI();
      const response = await callAPI(
        api,
        "GET",
        "/v3.0/verifyfile/{filename}",
        {
          pathParams: { filename: fileToUploadOnS3 },
        },
        ctx,
      );

      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.include("File misses required columns: name");
    });

    it("Validation: Check error: File is empty for table with only headlines", async () => {
      // add file to S3
      const fileName = "onlyColumns.csv";
      const fileToUploadOnS3 = `only-${Utils.newID()}.csv`;
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const largeFileKey = `cost-centers/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: largeFileKey, Body: buffer });
      // check
      const api = getAPI();
      const response = await callAPI(
        api,
        "GET",
        "/v3.0/verifyfile/{filename}",
        {
          pathParams: { filename: fileToUploadOnS3 },
        },
        ctx,
      );

      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal("File contains no data");
    });

    // Add duplicate columns with error file
    it("Validation: Check error: File has duplicate columns which should only be one", async () => {
      // add file to S3
      const fileName = "duplicateColumns.csv";
      const fileToUploadOnS3 = `cost-centers-${Utils.newID()}.csv`;
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const largeFileKey = `cost-centers/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: largeFileKey, Body: buffer });
      // check
      const api = getAPI();
      const response = await callAPI(
        api,
        "GET",
        "/v3.0/verifyfile/{filename}",
        {
          pathParams: { filename: fileToUploadOnS3 },
        },
        ctx,
      );
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        "File has duplicate columns which should only be one: name",
      );
    });

    // Add this with error file
    it("Validation: Check error: File have missing column", async () => {
      // add file to S3
      const fileName = "missingColumns.csv";
      const fileToUploadOnS3 = `cost-centers-${Utils.newID()}.csv`;
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const largeFileKey = `cost-centers/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: largeFileKey, Body: buffer });
      // check
      const api = getAPI();
      const response = await callAPI(
        api,
        "GET",
        "/v3.0/verifyfile/{filename}",
        {
          pathParams: { filename: fileToUploadOnS3 },
        },
        ctx,
      );
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal("File misses required columns: name");
    });

    it("Validation: Check error: File has spaces instead of name", async () => {
      const fileName = "fileWithSpacesInsteadOfName.csv";
      const fileToUploadOnS3 = `cost-centers-${Utils.newID()}.csv`;
      const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
      const fileKey = `cost-centers/${fileToUploadOnS3}`;
      await S3.putObject({ Bucket: bucket, Key: fileKey, Body: buffer });
      // check
      const api = getAPI();
      const response = await callAPI(
        api,
        "GET",
        "/v3.0/verifyfile/{filename}",
        {
          pathParams: { filename: fileToUploadOnS3 },
        },
        ctx,
      );
      expect(response.statusCode).to.equal(400);
      expect(response.body.downloadURI).to.exist;

      const file = (await S3.getObject({
        Bucket: bucket,
        Key: fileKey.replace(".csv", ".errored-rows.csv"),
      })) as any;
      const fileBodyArray = String.fromCodePoint(...file.Body)
        .split("\n")
        .filter((row) => row.length);
      expect(fileBodyArray[1]).to.include("Cost center name can not be empty or null!");
    });
  });

  describe("Import", () => {
    const api = getAPI();
    const rootName = "NEW root";

    describe("Import: Check import from CSV", () => {
      beforeAll(async () => {
        await clearCollections();
      });

      it("Import: Check correct import", async () => {
        const costCentersNames = [
          "level_1-1",
          "level_1-2",
          "level_2-1",
          "level_2-2",
          "level_3-1",
          "level_2-3",
          "level_3-2",
          "level_3-3",
        ];

        // Adding root cost center
        const root = await callAPI(
          api,
          "POST",
          "/v3.0",
          {
            body: { name: rootName },
          },
          ctx,
        );
        expect(root.statusCode).to.equal(200);
        expect(root.body).to.exist;
        expect(root.body.ID).to.exist;

        // add file to S3
        const fileName = "costCentersForImport.csv";
        const fileToUploadOnS3 = `cost-centers-${Utils.newID()}.csv`;
        const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
        const fileKey = `cost-centers/${fileToUploadOnS3}`;
        await S3.putObject({ Bucket: bucket, Key: fileKey, Body: buffer });
        // check
        const importCostCenters = await callAPI(
          api,
          "PUT",
          "/v3.0/import",
          {
            body: {
              fileName: fileToUploadOnS3,
              deactivateExistingItems: false,
            },
          },
          ctx,
        );
        expect(importCostCenters).to.exist;
        expect(importCostCenters.statusCode).to.equal(200);

        // Check if records are present in DB
        const allCostCenters = await callAPI(
          api,
          "GET",
          "/v3.0",
          {
            queryParams: { orgID: ctx.user.orgID },
          },
          ctx,
        );

        expect(allCostCenters).to.exist;

        costCentersNames.forEach((name) => {
          expect(allCostCenters.body.some((item) => item.name === name));
        });

        expect(allCostCenters).to.exist;

        // quantity of cost centers = imported cost centers from file + root
        expect(allCostCenters.body.length).to.equal(11);
      });

      it("Import: Checking records without parent get the root cost center as a parent", async () => {
        const allCostCenters = await callAPI(
          api,
          "GET",
          "/v3.0",
          {
            queryParams: { orgID: ctx.user.orgID },
          },
          ctx,
        );
        expect(allCostCenters).to.exist;

        const rootID = _.find(allCostCenters.body, { name: rootName }).ID;
        const costCentersWithoutRoot = allCostCenters.body.filter(
          (costCenter) => costCenter.name === "no root 1" || costCenter.name === "no root 2",
        );
        costCentersWithoutRoot.forEach((costCenter) => {
          expect(costCenter.parentID).to.be.equal(rootID);
        });
      });

      it("Import: Check correctness of nesting", async () => {
        const costCentersFromCSV = [
          { name: "LEVEL_1-1", parent: "new root", externalID: "" },
          { name: "level_1-2", parent: "new root", externalID: "" },
          { name: "level_2-1", parent: "level_1-1", externalID: "" },
          { name: "level_2-2", parent: "level_1-1", externalID: "" },
          { name: "level_3-1", parent: "level_2-1", externalID: "" },
          { name: "level_2-3", parent: "level_1-2", externalID: "" },
          { name: "level_3-2", parent: "level_2-3", externalID: "" },
          { name: "level_3-3", parent: "level_2-3", externalID: "" },
          { name: "new root", parent: "", externalID: "" },
          { name: "no root 1", parent: "", externalID: "" },
          { name: "no root 2", parent: "", externalID: "" },
        ];

        const allCostCenters = await callAPI(
          api,
          "GET",
          "/v3.0",
          {
            queryParams: { orgID: ctx.user.orgID },
          },
          ctx,
        );
        expect(allCostCenters).to.exist;

        allCostCenters.body.forEach((currentCostCenter) => {
          const children = allCostCenters.body.filter(
            (costCenter) => costCenter.parentID === currentCostCenter.ID,
          );

          if (children) {
            children.forEach((child) => {
              const parentName = _.find(
                allCostCenters.body,
                (cc) => cc.ID === child.parentID,
              ).name.toLowerCase();
              const record = _.find(
                costCentersFromCSV,
                (rec) => rec.name.toLowerCase() === child.name.toLowerCase(),
              );
              // @ts-expect-error these parameters don't match signatures
              if (record.parent)
                // @ts-expect-error these parameters don't match signatures
                expect(parentName).to.be.equal(record.parent.toLowerCase());
            });
          }
        });
      });
    });

    describe("Import: Update existing CCs", () => {
      beforeAll(async () => {
        await clearCollections();
      });

      it("Import: Import with update", async () => {
        // Adding root cost center
        const root = await callAPI(
          api,
          "POST",
          "/v3.0",
          {
            body: { name: rootName },
          },
          ctx,
        );
        expect(root.statusCode).to.equal(200);
        expect(root.body).to.exist;
        expect(root.body.ID).to.exist;

        // Adding cost centers for activation
        const firstChild = await callAPI(
          api,
          "POST",
          "/v3.0",
          {
            body: { name: "first child", parentID: root.body.ID },
          },
          ctx,
        );
        expect(firstChild.statusCode).to.equal(200);
        expect(firstChild.body).to.exist;
        expect(firstChild.body.ID).to.exist;

        const deactivationFirst = await callAPI(
          api,
          "DELETE",
          "/v3.0/{costCenterID}",
          { pathParams: { costCenterID: firstChild.body.ID } },
          ctx,
        );
        expect(deactivationFirst.statusCode == 204).to.be.true;

        const secondChild = await callAPI(
          api,
          "POST",
          "/v3.0",
          {
            body: { name: "second child", parentID: root.body.ID },
          },
          ctx,
        );
        expect(secondChild.statusCode).to.equal(200);
        expect(secondChild.body).to.exist;
        expect(secondChild.body.ID).to.exist;

        const deactivationSecond = await callAPI(
          api,
          "DELETE",
          "/v3.0/{costCenterID}",
          { pathParams: { costCenterID: secondChild.body.ID } },
          ctx,
        );
        expect(deactivationSecond.statusCode == 204).to.be.true;

        const allCostCenters = await callAPI(
          api,
          "GET",
          "/v3.0",
          {
            queryParams: { orgID: ctx.user.orgID },
          },
          ctx,
        );
        expect(allCostCenters.body).to.exist;

        // Check CCs were deactivated
        const deactivatedCCs = _.filter(
          allCostCenters.body,
          (cc) => cc.name === "first child" || cc.name === "second child",
        );
        deactivatedCCs.forEach((cc) => expect(cc.archived).to.be.true);

        // add file to S3
        const fileName = "ImportWithActivation.csv";
        const fileToUploadOnS3 = `cost-centers-${Utils.newID()}.csv`;
        const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
        const fileKey = `cost-centers/${fileToUploadOnS3}`;
        await S3.putObject({ Bucket: bucket, Key: fileKey, Body: buffer });
        // check
        const importCostCenters = await callAPI(
          api,
          "PUT",
          "/v3.0/import",
          {
            body: {
              fileName: fileToUploadOnS3,
              deactivateExistingItems: false,
            },
          },
          ctx,
        );

        expect(importCostCenters).to.exist;
        expect(importCostCenters.statusCode).to.equal(200);

        const allCostCenters2 = await callAPI(
          api,
          "GET",
          "/v3.0",
          {
            queryParams: { orgID: ctx.user.orgID },
          },
          ctx,
        );

        expect(allCostCenters2).to.exist;
        // CCs were deactivated
        for (const cc of allCostCenters2.body) {
          expect(cc.archived).to.be.false;
        }
        expect(allCostCenters2.body.length).to.equal(5);
      });

      it("Import: Check updated CCs", async () => {
        const allCostCenters = await callAPI(
          api,
          "GET",
          "/v3.0",
          {
            queryParams: { orgID: ctx.user.orgID },
          },
          ctx,
        );

        expect(allCostCenters).to.exist;

        const root = _.find(allCostCenters.body, (cc) => cc.name === rootName);

        const updatedRecords = allCostCenters.body.filter(
          (cc) => cc.name === "first child" || cc.name === "second child",
        );

        // check deactivated records without parent in CSV receive root as a parent
        for (const cc of updatedRecords) {
          expect(cc.parentID).to.equal(root.ID);
        }
      });
    });

    describe("Import: Check an error file which creating during import", () => {
      beforeAll(async () => {
        await clearCollections();
      });

      it("Import: Import cost centers with duplicate root cost center name", async () => {
        const parentCC = "parent_1";
        let response = await callAPI(
          api,
          "POST",
          "/v3.0",
          {
            body: { name: rootName },
          },
          ctx,
        );
        expect(response.statusCode).to.equal(200);
        expect(response.body).to.exist;
        expect(response.body.ID).to.exist;

        response = await callAPI(
          api,
          "POST",
          "/v3.0",
          {
            body: { name: parentCC, parentID: response.body.ID },
          },
          ctx,
        );
        expect(response.statusCode).to.equal(200);
        expect(response.body).to.exist;
        expect(response.body.ID).to.exist;

        const fileName = "ImportWithIncorrectParent.csv";
        const fileToUploadOnS3 = `cost-centers-${Utils.newID()}.csv`;
        const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
        const fileKey = `cost-centers/${fileToUploadOnS3}`;
        await S3.putObject({ Bucket: bucket, Key: fileKey, Body: buffer });
        // check
        const importCostCenters = await callAPI(
          api,
          "PUT",
          "/v3.0/import",
          {
            body: {
              fileName: fileToUploadOnS3,
              deactivateExistingItems: false,
            },
          },
          ctx,
        );
        expect(importCostCenters).to.exist;
        expect(importCostCenters.statusCode).to.equal(400);
        expect(importCostCenters.body.costCentersCount).to.equal(1);

        const file = (await S3.getObject({
          Bucket: bucket,
          Key: fileKey.replace(".csv", ".errored-rows.csv"),
        })) as any;
        const fileBodyArray = String.fromCodePoint(...file.Body)
          .split("\n")
          .filter((row) => row.length);
        expect(fileBodyArray[1]).to.include("Parent with name parent_2 doesn't exist.");
      });
    });

    describe("Import: Check correctness import", () => {
      beforeEach(async () => {
        await clearCollections();
      });

      it("Import: Import cost centers with duplicate root cost center name, have to add in root cost center", async () => {
        let response = await callAPI(
          api,
          "POST",
          "/v3.0",
          {
            body: { name: rootName },
          },
          ctx,
        );
        expect(response.statusCode).to.equal(200);
        expect(response.body).to.exist;
        expect(response.body.ID).to.exist;
        const rootCostCenterID = response.body.ID;

        for (const ccName of ["parent_1", "parent_2"]) {
          response = await callAPI(
            api,
            "POST",
            "/v3.0",
            {
              body: { name: ccName, parentID: response.body.ID },
            },
            ctx,
          );
          expect(response.statusCode).to.equal(200);
          expect(response.body).to.exist;
          expect(response.body.ID).to.exist;
        }

        response = await callAPI(
          api,
          "POST",
          "/v3.0",
          {
            body: { name: "new ROOT", parentID: response.body.ID },
          },
          ctx,
        );
        expect(response.statusCode).to.equal(200);
        expect(response.body).to.exist;
        expect(response.body.ID).to.exist;

        const fileName = "costCenters2.csv";
        const fileToUploadOnS3 = `cost-centers-${Utils.newID()}.csv`;
        const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
        const fileKey = `cost-centers/${fileToUploadOnS3}`;
        await S3.putObject({ Bucket: bucket, Key: fileKey, Body: buffer });
        // check
        const importCostCenters = await callAPI(
          api,
          "PUT",
          "/v3.0/import",
          {
            body: {
              fileName: fileToUploadOnS3,
              deactivateExistingItems: false,
            },
          },
          ctx,
        );
        expect(importCostCenters).to.exist;
        expect(importCostCenters.statusCode).to.equal(200);
        expect(importCostCenters.body.costCentersCount).to.equal(3);

        response = await callAPI(
          api,
          "GET",
          "/v3.0",
          {
            queryParams: { orgID: ctx.user.orgID },
          },
          ctx,
        );
        const newCostCenter = response.body.find((cc) => cc.name === "Cost Center 3");
        expect(newCostCenter?.parentID).to.equal(rootCostCenterID);
      });

      it("Import: Import cost centers with deactivateExistingItems flag equals true", async () => {
        //	Import file contains all active cost centers. Cost center tree has some cost centers with root name. In this case we expect: Import wont return error file and ALL cost center will be active
        let response = await callAPI(
          api,
          "POST",
          "/v3.0",
          {
            body: { name: rootName },
          },
          ctx,
        );
        expect(response.statusCode).to.equal(200);
        expect(response.body).to.exist;
        expect(response.body.ID).to.exist;

        const rootCostCenterID = response.body.ID;

        for (const ccName of ["parent_1", "parent_2"]) {
          response = await callAPI(
            api,
            "POST",
            "/v3.0",
            {
              body: { name: ccName, parentID: rootCostCenterID },
            },
            ctx,
          );
          expect(response.statusCode).to.equal(200);
          expect(response.body).to.exist;
          expect(response.body.ID).to.exist;
        }

        response = await callAPI(
          api,
          "POST",
          "/v3.0",
          {
            body: { name: "new ROOT", parentID: response.body.ID },
          },
          ctx,
        );
        expect(response.statusCode).to.equal(200);
        expect(response.body).to.exist;
        expect(response.body.ID).to.exist;

        const fileName = "costCenters3.csv";
        const fileToUploadOnS3 = `cost-centers-${Utils.newID()}.csv`;
        const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
        const fileKey = `cost-centers/${fileToUploadOnS3}`;
        await S3.putObject({ Bucket: bucket, Key: fileKey, Body: buffer });
        // check
        const importCostCenters = await callAPI(
          api,
          "PUT",
          "/v3.0/import",
          {
            body: { fileName: fileToUploadOnS3, deactivateExistingItems: true },
          },
          ctx,
        );
        expect(importCostCenters).to.exist;
        expect(importCostCenters.statusCode).to.equal(200);
        expect(importCostCenters.body.costCentersCount).to.equal(3);

        response = await callAPI(api, "GET", "/v3.0", { orgID: ctx.user.orgID }, ctx);
        expect(response).to.exist;
        expect(response.statusCode).to.equal(200);
        expect(response.body.length).to.equal(4);
        response.body.forEach((cc) => {
          expect(cc.archived).to.equal(false);
        });
      });

      // CV3-13707: more details.
      it("Import: Import exist cost center and there are duplicate name parent", async () => {
        let prevCcID;
        let savingCCID;
        let response = await callAPI(
          api,
          "POST",
          "/v3.0",
          {
            body: { name: rootName },
          },
          ctx,
        );
        expect(response.statusCode).to.equal(200);
        expect(response.body).to.exist;
        expect(response.body.ID).to.exist;

        const rootCostCenterID = response.body.ID;

        for (const cc of [
          { name: "parent_1", parentRoot: true },
          { name: "parent_2", parentRoot: false, saveID: true },
          { name: "parent_3", parentRoot: true },
          { name: "parent_1", parentRoot: false },
        ]) {
          response = await callAPI(
            api,
            "POST",
            "/v3.0",
            {
              body: {
                name: cc.name,
                parentID: cc.parentRoot ? rootCostCenterID : prevCcID,
              },
            },
            ctx,
          );
          expect(response.statusCode).to.equal(200);
          expect(response.body).to.exist;
          expect(response.body.ID).to.exist;
          prevCcID = response.body.ID;
          if (cc.saveID) {
            savingCCID = response.body.ID;
          }
        }

        await callAPI(
          api,
          "DELETE",
          "/v3.0/{costCenterID}",
          { pathParams: { costCenterID: savingCCID } },
          ctx,
        );

        const fileName = "costCenters4.csv";
        const fileToUploadOnS3 = `cost-centers-${Utils.newID()}.csv`;
        const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
        const fileKey = `cost-centers/${fileToUploadOnS3}`;
        await S3.putObject({ Bucket: bucket, Key: fileKey, Body: buffer });
        // check
        const importCostCenters = await callAPI(
          api,
          "PUT",
          "/v3.0/import",
          {
            body: {
              fileName: fileToUploadOnS3,
              deactivateExistingItems: false,
            },
          },
          ctx,
        );
        expect(importCostCenters).to.exist;
        expect(importCostCenters.statusCode).to.equal(200);
        expect(importCostCenters.body.costCentersCount).to.equal(1);

        response = await callAPI(api, "GET", "/v3.0", { orgID: ctx.user.orgID }, ctx);
        expect(response).to.exist;
        expect(response.statusCode).to.equal(200);
        expect(response.body.length).to.equal(5);
        response.body.forEach((cc) => {
          expect(cc.archived).to.equal(false);
        });
      });
      it("Import: Import with deactivated parent", async () => {
        let response = await callAPI(
          api,
          "POST",
          "/v3.0",
          {
            body: { name: rootName },
          },
          ctx,
        );
        expect(response.statusCode).to.equal(200);
        expect(response.body).to.exist;
        expect(response.body.ID).to.exist;

        const rootCostCenterID = response.body.ID;

        for (const cc of [{ name: "Grand_1", parentID: rootCostCenterID, archived: true }]) {
          response = await callAPI(
            api,
            "POST",
            "/v3.0",
            {
              body: cc,
            },
            ctx,
          );
          expect(response.statusCode).to.equal(200);
          expect(response.body).to.exist;
          expect(response.body.ID).to.exist;
        }

        let getCostCenters = await callAPI(
          api,
          "GET",
          "/v3.0",
          {
            queryParams: { orgID: ctx.user.orgID },
          },
          ctx,
        );
        const grand1 = getCostCenters.body.find((cc) => cc.name === "Grand_1");
        await callAPI(
          api,
          "POST",
          "/v3.0",
          {
            body: { name: "Parent_1", parentID: grand1.ID, archived: false },
          },
          ctx,
        );

        getCostCenters = await callAPI(
          api,
          "GET",
          "/v3.0",
          {
            queryParams: { orgID: ctx.user.orgID },
          },
          ctx,
        );
        const parent1 = getCostCenters.body.find((cc) => cc.name === "Parent_1");

        await callAPI(
          api,
          "POST",
          "/v3.0",
          {
            body: { name: "Child_1", parentID: parent1.ID },
          },
          ctx,
        );
        getCostCenters = await callAPI(
          api,
          "GET",
          "/v3.0",
          {
            queryParams: { orgID: ctx.user.orgID },
          },
          ctx,
        );

        const deactivateFileName = "ImportWithDeactivatingParentDefault.csv";
        const deactivateFileToUploadOnS3 = `cost-centers-${Utils.newID()}.csv`;
        const deactivateBuffer = fs.readFileSync(
          `${__dirname}/filesForTests/${deactivateFileName}`,
        );
        const deactivateFileKey = `cost-centers/${deactivateFileToUploadOnS3}`;

        await S3.putObject({
          Bucket: bucket,
          Key: deactivateFileKey,
          Body: deactivateBuffer,
        });

        // check
        const deactivateImportCostCenters = await callAPI(
          api,
          "PUT",
          "/v3.0/import",
          {
            body: {
              fileName: deactivateFileToUploadOnS3,
              deactivateExistingItems: true,
            },
          },
          ctx,
        );
        expect(deactivateImportCostCenters).to.exist;

        getCostCenters = await callAPI(
          api,
          "GET",
          "/v3.0",
          {
            queryParams: { orgID: ctx.user.orgID },
          },
          ctx,
        );

        const fileName = "ImportWithDeactivatingParent.csv";
        const fileToUploadOnS3 = `cost-centers-${Utils.newID()}.csv`;
        const buffer = fs.readFileSync(`${__dirname}/filesForTests/${fileName}`);
        const fileKey = `cost-centers/${fileToUploadOnS3}`;

        await S3.putObject({ Bucket: bucket, Key: fileKey, Body: buffer });

        // check
        const importCostCenters = await callAPI(
          api,
          "PUT",
          "/v3.0/import",
          {
            body: { fileName: fileToUploadOnS3, deactivateExistingItems: true },
          },
          ctx,
        );
        expect(importCostCenters).to.exist;

        const allCostCenters = await callAPI(
          api,
          "GET",
          "/v3.0",
          {
            queryParams: { orgID: ctx.user.orgID },
          },
          ctx,
        );
        expect(allCostCenters.body.length).to.equal(4);
      });
    });
  });
});
