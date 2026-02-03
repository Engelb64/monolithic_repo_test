import fs from "fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createAxios, retry, Time, type AxiosRequestConfig } from "@core/common";
import * as Test from "@core/test-utils";
import { Expect, Expenses, getAuthToken, Mocks, TestCredentials } from "@core/test-utils";

type JsonFileT = {
  contentType: string;
  data: { description: string };
};

type TestFileT = {
  ID: string;
  contentType: string;
  data: { description: string };
};

const ctx = Mocks.getMockContext({
  service: "receipts-tests",
  useLogger: true,
  params: { IsIntegrationTest: true },
  overrideEnv: "stage",
  mockConfigs: {
    // Make sure we mock the mongodb config even if this test doesn't claim to use mongo
    mongodb: {
      privateEndpoint: "mongodb://localhost:27017",
    },
  },
});

const environment = ctx.env;

let token: string;

const image = {
  contentType: "image/jpeg",
  path: `${process.cwd()}/Aldrin_Apollo_11.jpg`,
};

const jsonFile: JsonFileT = {
  contentType: "application/json",
  data: { description: "This is a new file." },
};

const testFile: TestFileT = {
  ID: "",
  contentType: jsonFile.contentType,
  data: jsonFile.data,
};

describe(
  "Receipts Service Integration Tests",
  {
    sequential: true,
    retry: 1, // retry for cold lambda start and potential interaction with other tests
    timeout: 90_000,
    // Blocks deployments.
    // TODO: investigate why it started constantly failing
    skip: true,
  },
  () => {
    beforeAll(async () => {
      await retry(
        async () => {
          token = await getAuthToken(ctx, TestCredentials.v3test.SP3);
        },
        () => true,
        3,
      );
    }, 15_000);

    describe("Unattached Receipt Management", () => {
      it("should be able to upload", async () => {
        testFile.ID = await uploadFile(testFile);
        Expect.exists(testFile.ID);
        expect(testFile.ID).to.not.equal("");
      });

      it("should be able to download", async () => {
        const file = await downloadFile(testFile.ID);
        Expect.exists(file);
        expect(file.description).to.equal("This is a new file.");
      });

      it("should be able to delete", async () => {
        await deleteFile(testFile.ID);
      });
    });

    describe("Attached Receipt Management", () => {
      let expenseID: string;

      beforeAll(async () => {
        const expenseAPI = new Expenses(environment, "v3.0", token);
        const response = await expenseAPI.create({
          amount: 1337,
          dateTime: Time.now(),
          //expenseTypeID: transportation.ID,
          isPersonal: false,
          isOOP: true, // we can only change amount for OOP expenses
          merchantName: "Receipts Integration Test Merchant",
        });
        Expect.exists(response);
        if (response?.status != 200) console.log(JSON.stringify(response, null, 2));
        expect(response.status).to.equal(200); // yes, not 201
        Expect.exists(response.data?.ID);
        expenseID = response.data.ID;
      }, 30_000);

      afterAll(() => {
        if (expenseID) {
          // FIXME: this needs a new version of the expense "cleanup" endpoint that accepts a single expenseID
        }
      });

      it("should be able to upload", async () => {
        testFile.data.description = "This is a new file.";
        testFile.ID = await uploadFile(testFile, expenseID);
      });

      it("should be able to download", async () => {
        const file = await downloadFile(testFile.ID, expenseID);
        Expect.exists(file);
        expect(file.description).to.equal("This is a new file.");
      });

      it("should be able to delete", async () => {
        await deleteFile(testFile.ID, expenseID);
      });
    });
  },
);

async function makeRequest(options: AxiosRequestConfig) {
  try {
    const response = await createAxios().request(options);

    console.log(`${response.request.method} HTTP/1.1`);
    console.log(JSON.stringify(response.request.headers, null, 4));
    if (response.request.data) console.log(response.request.data);

    console.log(`HTTP/1.1 ${response.status}`);
    console.log(JSON.stringify(response.headers, null, 4));
    if (response.data) console.log(response.data);

    return response;
  } catch (err) {
    console.error(err);
    throw err;
  }
}

function expectFileIDAndURL(
  response,
): asserts response is NonNullable<{ data: { URI: unknown; fileID: unknown }; status: 200 }> {
  expect(response?.status).to.equal(200);
  expect(response.data.fileID).to.exist;
  expect(response.data.URI).to.exist;
}

function expectListOfFilesAndURLs(response) {
  expect(response.status).to.equal(200);
  expect(Array.isArray(response.data)).to.be.true;
}

async function uploadFile(file, expenseID?: string): Promise<string> {
  //Request the upload URI.
  const testRequest = {
    method: "GET",
    url: `/receipts/v3.0/uploaduri?contenttype=${testFile.contentType}`,
  };
  if (expenseID) testRequest.url += `&expenseid=${expenseID}`;
  const response = await Test.callAPI(environment, token, testRequest);
  expectFileIDAndURL(response);

  const { fileID, URI } = response.data;

  const options: AxiosRequestConfig = { method: "PUT", url: URI as string };
  if (file.contentType === "application/json") {
    options.data = file.data;
  } else {
    options.headers = { "content-type": image.contentType };
    options.data = { image: fs.createReadStream(file.path) };
  }

  const response2 = await makeRequest(options);
  expect(response2?.status).to.equal(200);

  return fileID as string;
}

async function downloadFile(
  fileID?: string,
  expenseID?: string,
): Promise<Record<string, unknown> | null> {
  const testRequest = { method: "GET", url: "/receipts/v3.0/imageuris" };
  if (expenseID) testRequest.url += `?expenseid=${expenseID}`;
  let response = await Test.callAPI(environment, token, testRequest);
  expectListOfFilesAndURLs(response);

  if (!fileID) return null;

  const match = response?.data.find((item: any) => item.fileID === fileID);
  if (!match) return null;

  response = await makeRequest({ method: "GET", url: match.URI });
  expect(response.status).to.equal(200);

  return response.data;
}

async function deleteFile(fileID: string, expenseID?: string): Promise<void> {
  const testRequest = {
    method: "GET",
    url: `/receipts/v3.0/deletionuri?fileid=${testFile.ID}`,
  };
  if (expenseID) testRequest.url += `&expenseid=${expenseID}`;
  let response = await Test.callAPI(environment, token, testRequest);
  expectFileIDAndURL(response);

  response = await makeRequest({ method: "DELETE", url: response.data.URI as string });
  expect(response.status).to.equal(204);

  //Now get the list of download URIs and make sure the file doesn't exit.
  const file = await downloadFile(fileID, expenseID);
  expect(file).to.not.exist;
}
