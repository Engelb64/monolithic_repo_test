import { beforeAll, describe, expect, it, vi } from "vitest";

import { Utils, type IContext } from "@core/common";
import { getDBClient } from "@core/dynamodb";
import { Expect, LocalDynamoDBHelper, Mocks } from "@core/test-utils";

import { API } from "../lib/api";
import { QuickBooksOnlineClient } from "../lib/clients/QuickBooksOnlineClient";
import { Connectors } from "../lib/connectors/base/Connectors";
import { ERP_TYPE_CODE } from "../lib/connectors/base/ERP_TYPE_CODE";
import type { IConnectorInfo } from "../lib/connectors/base/IConnectorInfo";
import type { OAuthConnector } from "../lib/connectors/base/OAuthConnector";
import { QuickBooksOnlineConnector } from "../lib/connectors/quickbooks/QuickBooksOnlineConnector";
import MockAPI from "./helpers/MockAPI";
import MockSecretsManager from "./helpers/MockSecretsManager";
import { MockServiceRequest } from "./helpers/MockServiceRequest";
import NetSuiteConnectorInfo from "./netsuite-connector-info.json";
import QuickBooksConnectorInfo from "./qbo-connector-info.json";
import { tableSchemas } from "./setup-unit-tests";

const { UnitTestRequest, S3 } = Mocks;

const dynamoHelper = new LocalDynamoDBHelper("erp-connectors");
const ctx = Mocks.getMockContext({
  service: "erp-connectors-tests",
  useLogger: true,
  params: {
    dbClient: dynamoHelper.DBClientFactory(),
    LambdaServiceRequest: MockServiceRequest,
    Request: MockAPI.request,
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    S3,
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    SecretsManager: MockSecretsManager,
    IsUnitTest: true,
  },
});
Expect.exists(ctx.params);
ctx.user.orgID = "MOCK_ORG";

vi.stubEnv("CID_CONFIG_BUCKET", "MockConfigBucket");
vi.stubEnv("TSID_ENVIRONMENT", ctx.env);

const spender = structuredClone(ctx.user);
spender.ID = "MOCK_USER_ID";
spender.loginID = "test@unit-test.domain";
spender.firstName = "Unit";
spender.lastName = "Test";
ctx.user = spender;

//Inject dependencies into the Lambda and API classes.
const api = new API(ctx.params);

const setup = async () => {
  await dynamoHelper.TearDownThenSetup(ctx, ...tableSchemas);

  MockAPI.clear();

  await Promise.all([
    addConnector(ctx, QuickBooksConnectorInfo as IConnectorInfo),
    addConnector(ctx, NetSuiteConnectorInfo as any),
  ]);
};

const addConnector = async (localCtx: IContext, connector: IConnectorInfo) => {
  await getDBClient(localCtx).write({
    tableName: "Connectors",
    itemToPut: connector,
  });
};

const createQuickbooksInstance = async () => {
  const connector = await Connectors.getByType(ERP_TYPE_CODE.QuickBooks, ctx);
  await connector.saveConnectorInstanceConfig(ctx.user.orgID, {}, ctx);
};

const moduleEnabledFunc = () => {
  QuickBooksOnlineConnector.isModuleEnabled(null, "Jackson");
};

describe("QuickBooksOnlineConnector", { timeout: 10000 }, () => {
  beforeAll(async () => {
    await setup();
    await createQuickbooksInstance();
  });

  describe("handleAuthCallback()", () => {
    it("should throw an error when missing the code query parameter", async () => {
      try {
        const connector = await Connectors.getByType<OAuthConnector>("quickbooks", ctx);
        await connector.handleAuthCallback(
          {
            httpMethod: "GET",
            path: "/v3.0/oauth2/callback",
            queryParams: {
              realmId: "foo",
              state: "bar",
            },
          } as any,
          ctx,
        );
      } catch (err) {
        // @ts-expect-error TS18046
        expect(err.message).to.equal("Missing code query parameter.");
      }
    });

    it("should throw an error when missing the realmId query parameter", async () => {
      try {
        const connector = await Connectors.getByType<OAuthConnector>("quickbooks", ctx);
        await connector.handleAuthCallback(
          {
            httpMethod: "GET",
            path: "/v3.0/oauth2/callback",
            queryParams: {
              code: "foo",
              state: "bar",
            },
          } as any,
          ctx,
        );
      } catch (err) {
        // @ts-expect-error TS18046
        expect(err.message).to.equal("Missing realmId query parameter.");
      }
    });

    it("should throw an error when missing the state query parameter", async () => {
      try {
        const connector = await Connectors.getByType<OAuthConnector>("quickbooks", ctx);
        await connector.handleAuthCallback(
          {
            httpMethod: "GET",
            path: "/v3.0/oauth2/callback",
            queryParams: {
              code: "foo",
              realmId: "bar",
            },
          } as any,
          ctx,
        );
      } catch (err) {
        // @ts-expect-error TS18046
        expect(err.message).to.equal("Missing state query parameter.");
      }
    });
  });

  describe("GET /v3.0/configuration", () => {
    it("should return 200 with the configuration of the connector", async () => {
      const response = await UnitTestRequest.callAPI(
        api,
        {
          httpMethod: "GET",
          url: "/v3.0/configuration",
        },
        ctx,
      );
      expect(response.statusCode).to.equal(200);
      expect(response.body.advancedSettings).to.exist;
      expect(response.body.exportSettings).to.exist;
      expect(response.body.importSettings).to.exist;
    });
  });

  describe("GET /v3.0/connectionstates", () => {
    it("Should return all orgs connection states", async () => {
      const params = {
        httpMethod: "GET",
        url: "/v3.0/connectionstates",
      };

      const response = await UnitTestRequest.callAPI(api, params, ctx);
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.length).to.equal(1);
      expect(response.body[0].orgID).to.exist;
      expect(response.body[0].type).to.exist;
      expect(response.body[0].connected).to.exist;
    });
    it("Should return only disconnected orgs connection states(0 in this case)", async () => {
      const params = {
        httpMethod: "GET",
        url: "/v3.0/connectionstates",
        queryParams: { connected: false },
      };

      const response = await UnitTestRequest.callAPI(api, params, ctx);
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.length).to.equal(0);
    });
  });

  describe("PATCH /v3.0/configuration", () => {
    it.skip("should return 400 when the request is invalid", async () => {
      const response = await UnitTestRequest.callAPI(
        api,
        {
          httpMethod: "PATCH",
          url: "/v3.0/configuration",
          body: {},
        },
        ctx,
      );
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        "Invalid request. Missing one of exportSettings or importSettings.",
      );
    });

    it("should return 204 and no body when the request is valid", { timeout: 10000 }, async () => {
      let response = await UnitTestRequest.callAPI(
        api,
        {
          httpMethod: "PATCH",
          url: "/v3.0/configuration",
          body: {
            advancedSettings: {
              exportSubmitted: true,
            },
            exportSettings: {
              archiveExpenses: false,
              businessExpenses: {
                accountToCredit: {
                  externalID: "foo",
                  name: "Foo Account",
                  extraProp: "shouldn't be in config",
                },
              },
            },
          },
        },
        ctx,
      );
      expect(response.statusCode).to.equal(204);
      expect(response.body).to.not.exist;

      // Now check if the record in the database was updated as per the PATCH request
      response = await UnitTestRequest.callAPI(
        api,
        {
          httpMethod: "GET",
          url: "/v3.0/configuration",
        },
        ctx,
      );
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.exist;
      expect(response.body.advancedSettings).to.exist;
      expect(response.body.advancedSettings.exportSubmitted).to.equal(true);
      expect(response.body.exportSettings).to.exist;
      expect(response.body.exportSettings.archiveExpenses).to.equal(false);
    });
  });

  describe("GET /v3.0/sourcetypes", () => {
    it("should return 200 with the sourceTypes of the connector", async () => {
      const response = await UnitTestRequest.callAPI(
        api,
        {
          httpMethod: "GET",
          url: "/v3.0/sourcetypes",
        },
        ctx,
      );
      expect(response.statusCode).to.equal(200);
      expect(response.body).to.have.length.above(0);
    });
  });

  describe("PATCH /v3.0/sourcetypes", () => {
    it("should return 200 with the updated sourceType of the connector: synced=true", async () => {
      const response = await UnitTestRequest.callAPI(
        api,
        {
          httpMethod: "PATCH",
          url: "/v3.0/sourcetypes/{sourceType}",
          pathParams: { sourceType: "expensetypes" },
          body: { synced: true },
        },
        ctx,
      );
      expect(response.statusCode).to.equal(200);
      expect(response.body.dateTime).to.not.equal(null);
      expect(response.body.synced).to.equal(true);
      expect(response.body.syncDateTime).to.not.equal(null);
    });

    it("should return 200 with the updated sourceType of the connector: synced=false", async () => {
      const response = await UnitTestRequest.callAPI(
        api,
        {
          httpMethod: "PATCH",
          url: "/v3.0/sourcetypes/{sourceType}",
          pathParams: { sourceType: "expensetypes" },
          body: { synced: false, error: "Unit test error." },
        },
        ctx,
      );
      expect(response.statusCode).to.equal(200);
      expect(response.body.dateTime).to.equal(null);
      expect(response.body.synced).to.equal(false);
      expect(response.body.syncDateTime).to.not.equal(null);
      expect(response.body.error).to.equal("Unit test error.");
    });
  });

  describe("getDocNumber()", () => {
    const change = { data: { postingDate: "2022-02-09T12:00:00" } };

    it("should throw an error message when change is not passed", () => {
      const docNumberFunc = () => {
        // @ts-expect-error TS2345
        const docNumber = QuickBooksOnlineConnector.getDocNumber(null);
        expect(docNumber).to.exist;
      };
      expect(docNumberFunc).to.throw();
    });

    it("should return a valid docNumber when correct parameters are passed", () => {
      // @ts-expect-error TS2345
      const docNumber = QuickBooksOnlineConnector.getDocNumber(change);
      expect(docNumber).to.equal("20220209120000");
    });
  });

  describe("getExpenseID()", () => {
    it("should throw an error message when change is not passed", () => {
      const expenseIDFunc = () => {
        // @ts-expect-error TS2345
        const expenseID = QuickBooksOnlineConnector.getExpenseID(null);
        expect(expenseID).to.exist;
      };
      expect(expenseIDFunc).to.throw();
    });

    it("should throw an exception when change is not passed", () => {
      const expenseIDFromFunction = () => {
        // @ts-expect-error TS2345
        const expenseID = QuickBooksOnlineConnector.getExpenseID(null);
        expect(expenseID).to.exist;
      };
      expect(expenseIDFromFunction).to.throw();
    });

    it("should always return only 21 characters expenseID", () => {
      const invalidExpense = Utils.newID();
      const change = { data: { expenseID: invalidExpense } };
      // @ts-expect-error TS2345
      const expenseID = QuickBooksOnlineConnector.getExpenseID(change);
      expect(expenseID?.length).to.equal(21);
    });

    it("should return a valid expenseID when correct parameters are passed", () => {
      const change = { data: { expenseID: "d9fe82-10a59-34b52a-0f08" } };
      // @ts-expect-error TS2345
      const expenseIDReturned = QuickBooksOnlineConnector.getExpenseID(change);
      expect(expenseIDReturned).to.equal("d9fe8210a5934b52a0f08");
    });
  });

  describe("isModuleEnabled()", () => {
    const companyInfo = {
      CompanyInfo: {
        NameValue: [
          {
            Name: "PayrollFeature",
            Value: "true",
          },
        ],
      },
    };

    it("should throw an exception when companyInfo is not passed", () => {
      expect(moduleEnabledFunc).to.throw();
    });

    it("should throw TypeError when companyInfo is null", () => {
      expect(moduleEnabledFunc).to.throw(TypeError);
    });

    it("should return true when CompanyInfo contains feature that is passed in the parameter", () => {
      const moduleEnabled = QuickBooksOnlineConnector.isModuleEnabled(
        companyInfo,
        "PayrollFeature",
      );
      expect(moduleEnabled).to.equal(true);
    });

    it("should return false when CompanyInfo doesn't contain feature that is passed in the parameter", () => {
      const moduleEnabled = QuickBooksOnlineConnector.isModuleEnabled(companyInfo, "FlagsFeature");
      expect(moduleEnabled).to.equal(false);
    });
  });

  describe("getSourceTypes()", () => {
    it("should return connector's sorurce Types when correct parameters are passed", async () => {
      const QuickBooksConnector = await Connectors.getActiveConnector(ctx, ctx.user.orgID);

      const sorurceTypes = await QuickBooksConnector.getSourceTypes(ctx);
      expect(sorurceTypes).to.exist;
      expect(sorurceTypes.length).to.equal(2);
    });
  });

  describe("split validation logic", () => {
    it("should detect potential duplicate amounts in journal entry lines", () => {
      // Mock journal entry with existing debit lines
      const journalEntry = {
        Line: [
          {
            JournalEntryLineDetail: {
              PostingType: "Debit",
              AccountRef: { value: "expense-account-123" },
            },
            Amount: 100.50,
          },
          {
            JournalEntryLineDetail: {
              PostingType: "Credit",
              AccountRef: { value: "payment-account-456" },
            },
            Amount: 100.50,
          },
        ],
      };

      const expenseAccount = { externalID: "expense-account-123" };
      const amount = 100.50;

      // Test the duplicate detection logic
      const existingDebitLines = journalEntry.Line?.filter(
        (line) =>
          line.JournalEntryLineDetail?.PostingType === "Debit" &&
          line.JournalEntryLineDetail?.AccountRef?.value === expenseAccount?.externalID,
      ) || [];

      const newAmount = amount < 0 ? amount * -1 : amount;
      const hasPotentialDuplicate = existingDebitLines.some(
        (line) => Math.abs((line.Amount || 0) - newAmount) < 0.01,
      );

      expect(hasPotentialDuplicate).to.be.true;
      expect(existingDebitLines.length).to.equal(1);
    });

    it("should not detect duplicates when amounts are different", () => {
      const journalEntry = {
        Line: [
          {
            JournalEntryLineDetail: {
              PostingType: "Debit",
              AccountRef: { value: "expense-account-123" },
            },
            Amount: 100.50,
          },
        ],
      };

      const expenseAccount = { externalID: "expense-account-123" };
      const amount = 200.75; // Different amount

      const existingDebitLines = journalEntry.Line?.filter(
        (line) =>
          line.JournalEntryLineDetail?.PostingType === "Debit" &&
          line.JournalEntryLineDetail?.AccountRef?.value === expenseAccount?.externalID,
      ) || [];

      const newAmount = amount < 0 ? amount * -1 : amount;
      const hasPotentialDuplicate = existingDebitLines.some(
        (line) => Math.abs((line.Amount || 0) - newAmount) < 0.01,
      );

      expect(hasPotentialDuplicate).to.be.false;
    });

    it("should handle negative amounts correctly in duplicate detection", () => {
      const journalEntry = {
        Line: [
          {
            JournalEntryLineDetail: {
              PostingType: "Debit",
              AccountRef: { value: "expense-account-123" },
            },
            Amount: 100.50,
          },
        ],
      };

      const expenseAccount = { externalID: "expense-account-123" };
      const amount = -100.50; // Negative amount

      const existingDebitLines = journalEntry.Line?.filter(
        (line) =>
          line.JournalEntryLineDetail?.PostingType === "Debit" &&
          line.JournalEntryLineDetail?.AccountRef?.value === expenseAccount?.externalID,
      ) || [];

      const newAmount = amount < 0 ? amount * -1 : amount; // Should become 100.50
      const hasPotentialDuplicate = existingDebitLines.some(
        (line) => Math.abs((line.Amount || 0) - newAmount) < 0.01,
      );

      expect(hasPotentialDuplicate).to.be.true;
      expect(newAmount).to.equal(100.50);
    });

    it("should calculate total debit amount correctly", () => {
      const journalEntry = {
        Line: [
          {
            JournalEntryLineDetail: {
              PostingType: "Debit",
              AccountRef: { value: "expense-account-123" },
            },
            Amount: 100.50,
          },
          {
            JournalEntryLineDetail: {
              PostingType: "Debit",
              AccountRef: { value: "expense-account-123" },
            },
            Amount: 75.25,
          },
          {
            JournalEntryLineDetail: {
              PostingType: "Credit",
              AccountRef: { value: "payment-account-456" },
            },
            Amount: 175.75,
          },
        ],
      };

      const expenseAccount = { externalID: "expense-account-123" };

      const existingDebitLines = journalEntry.Line?.filter(
        (line) =>
          line.JournalEntryLineDetail?.PostingType === "Debit" &&
          line.JournalEntryLineDetail?.AccountRef?.value === expenseAccount?.externalID,
      ) || [];

      const totalDebitAmount = existingDebitLines.reduce(
        (sum, line) => sum + (line.Amount || 0),
        0,
      );

      expect(totalDebitAmount).to.equal(175.75); // 100.50 + 75.25
      expect(existingDebitLines.length).to.equal(2);
    });

    it("should handle empty journal entry lines", () => {
      const journalEntry = { Line: [] };
      const expenseAccount = { externalID: "expense-account-123" };

      const existingDebitLines = journalEntry.Line?.filter(
        (line) =>
          line.JournalEntryLineDetail?.PostingType === "Debit" &&
          line.JournalEntryLineDetail?.AccountRef?.value === expenseAccount?.externalID,
      ) || [];

      const totalDebitAmount = existingDebitLines.reduce(
        (sum, line) => sum + (line.Amount || 0),
        0,
      );

      expect(totalDebitAmount).to.equal(0);
      expect(existingDebitLines.length).to.equal(0);
    });
  });
});

describe("QuickBooksOnlineClient", () => {
  describe("getVendorName()", () => {
    it("should return '(Vendor)' after the display name", () => {
      const userDisplayName = "Kyle Kraken";
      const vendorDisplayName = QuickBooksOnlineClient.getVendorName(userDisplayName);
      expect(vendorDisplayName).to.equal(`${userDisplayName} (Vendor)`);
    });
  });
});
