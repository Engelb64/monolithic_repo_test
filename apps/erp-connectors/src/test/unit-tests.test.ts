import { URL } from "url";
import _ from "lodash";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import {
  Utils as CIDUtils,
  isValidDateTime,
  RoleCode,
  Time,
  type IContext,
  type IEventContext,
  type IRequest,
} from "@core/common";
import { getDBClient } from "@core/dynamodb";
import { Expect, LocalDynamoDBHelper, Mocks } from "@core/test-utils";

import {
  API,
  buildGetAllConnectorsResponse,
  createAPIBaseURL,
  extractErrorsFromChangeSet,
  getOrgID,
  setChangedValues,
} from "../lib/api";
import { Expenses } from "../lib/clients/Expenses";
import { GeneralLedger } from "../lib/clients/GeneralLedger";
import type { IDimensionValues } from "../lib/connectors/base/CenterDataFormat";
import { Connector } from "../lib/connectors/base/Connector";
import { Connectors } from "../lib/connectors/base/Connectors";
import { ERR_TYPE } from "../lib/connectors/base/ERR_TYPE";
import { ExportSettings } from "../lib/connectors/base/ExportSettings";
import type {
  IConnectorInfo,
  IConnectorInstanceConfig,
} from "../lib/connectors/base/IConnectorInfo";
import type { ISourceType } from "../lib/connectors/base/ISourceType";
import type { OAuthConnector } from "../lib/connectors/base/OAuthConnector";
import { State } from "../lib/connectors/base/State";
import Utils from "../lib/Utils";
import MockAPI from "./helpers/MockAPI";
import MockSecretsManager from "./helpers/MockSecretsManager";
import { LambdaServices, MockServiceRequest } from "./helpers/MockServiceRequest";
import { connectorInfo as IntacctConncectorInfo } from "./mocks/intacct-connector-info";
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

const spender = _.cloneDeep(ctx.user);
spender.ID = "MOCK_USER_ID";
spender.loginID = "test@unit-test.domain";
spender.firstName = "Unit";
spender.lastName = "Test";
ctx.user = spender;

/**
 * GenericConnector is suitable for testing the non abstract functions implemented by Connector.
 */
class GenericConnector extends Connector {
  executeChange() {
    throw new Error("Not Implemented");
  }

  getAccounts(): Promise<any> {
    throw new Error("Not Implemented");
  }

  getCostCenters(): Promise<any> {
    throw new Error("Not Implemented");
  }

  getDimensionValuesFromERP(): Promise<IDimensionValues> {
    return Promise.resolve({
      lastPage: true,
      paginationMeta: {},
      values: [{ externalID: "1", name: "item 1", isDeleted: false }],
    });
  }

  isDimensionSyncSupported(): boolean {
    throw new Error("Not Implemented");
  }
}

//Inject dependencies into the Lambda and API classes.
const api = new API(ctx.params);

const allAccounts = [
  { ID: CIDUtils.newID(), name: "Airfare", externalID: "airfare" },
  { ID: CIDUtils.newID(), name: "Business Meals", externalID: "businessMeals" },
  { ID: CIDUtils.newID(), name: "Lodging", externalID: "lodging" },
  { ID: CIDUtils.newID(), name: "Business Expenses", externalID: "business" },
  { ID: CIDUtils.newID(), name: "Personal Expenses", externalID: "personal" },
  { ID: CIDUtils.newID(), name: "Reimbursable Expenses", externalID: "reimbursable" },
];

const allExpenseTypes = [
  // @ts-expect-error TS2532
  { ID: "airfare", name: "Airfare", glCodeID: allAccounts[0].ID },
  // @ts-expect-error TS2532
  { ID: "businessMeals", name: "Business Meals", glCodeID: allAccounts[1].ID },
  // @ts-expect-error TS2532
  { ID: "lodging", name: "Lodging", glCodeID: allAccounts[2].ID },
  { ID: "unmapped", name: "Unmapped Expense Type" },
];

const activeConnectorInstance: IConnectorInstanceConfig = {
  ID: NetSuiteConnectorInfo.ID,
  config: {
    advancedSettings: {
      exportReadyToPost: false,
      exportReviewed: true,
      exportSubmitted: false,
      exportUnsubmitted: false,
    },
    companyID: "12345",
    exportSettings: {
      archiveExpenses: true,
      businessExpenses: {
        accountToCredit: {
          externalID: "1",
          name: "Checking",
          code: "business-code",
        },
        accountTypeFilter: ["Bank", "Credit Card", "Other Current Asset"],
        exportType: "expense",
      },
      personalExpenses: {
        accountToCredit: {
          externalID: "2",
          name: "Uncategorized Asset",
          code: "personal-code",
        },
        accountTypeFilter: ["Other Current Asset", "Accounts Receivable"],
        exportType: "expense",
      },
      reimbursableExpenses: {
        accountToCredit: {
          externalID: "3",
          name: "Accounts Payable (A/P)",
          code: "reimbursable-code",
        },
        exportType: "vendorBill",
      },
    },
    importSettings: {
      costCenters: {
        source: "class",
      },
    },
  },
  configured: true,
  connected: true,
  connectorID: NetSuiteConnectorInfo.ID,
  orgID: ctx.user.orgID,
  sourceTypes: [
    {
      dateTime: "2021-02-09T18:54:53.226Z",
      description: "Import Vendor from Netsuite.",
      label: "Vendor",
      sourceType: "vendors",
      synced: true,
      syncEnabled: true,
    },
    {
      // @ts-expect-error TS2322
      dateTime: null,
      description: "Import Project from Netsuite.",
      label: "Project",
      sourceType: "projects",
      synced: false,
      syncEnabled: false,
    },
  ],
  type: NetSuiteConnectorInfo.type,
};

const addConnector = async (thisCtx: IContext, connector: IConnectorInfo) => {
  await getDBClient(thisCtx).write({
    tableName: "Connectors",
    itemToPut: connector,
  });
};

const addConnectorInstance = async (thisCtx: IContext, instance: IConnectorInstanceConfig) => {
  await getDBClient(thisCtx).write({
    tableName: "ConnectorInstances",
    itemToPut: instance,
  });
};

const getConnectorInstance = async (thisCtx: IContext, instanceID: string) => {
  const result = await getDBClient(thisCtx).read<IConnectorInstanceConfig>("ConnectorInstances", {
    indexName: "orgID-index",
    key: { orgID: thisCtx.user.orgID },
    filter: { ID: instanceID },
  });

  return result[0];
};

const deleteConnectorInstance = async (thisCtx: IContext, instanceID: string) => {
  const params = {
    tableName: "ConnectorInstances",
    keyToDelete: { ID: instanceID },
  };

  await getDBClient(thisCtx).write(params);
};

function getExpenseType(ID) {
  const expenseType = _.find(allExpenseTypes, (et) => {
    return et.ID === ID;
  });
  expect(expenseType).to.exist;
  return expenseType;
}

const setup = async () => {
  await dynamoHelper.TearDownThenSetup(ctx, ...tableSchemas);

  MockAPI.clear();

  await Promise.all([
    addConnector(ctx, QuickBooksConnectorInfo as IConnectorInfo),
    addConnector(ctx, NetSuiteConnectorInfo as any),
    addConnector(ctx, IntacctConncectorInfo as any),
  ]);
};

describe("Base Connector Unit Tests", { timeout: 10000 }, () => {
  beforeAll(setup);
  afterAll(async () => {
    await dynamoHelper.Cleanup();
  });

  describe("Connector", () => {
    describe("getAuthorizationURL()", () => {
      it("scope should be set correctly", async () => {
        const connector = (await Connectors.getByType("quickbooks", ctx)) as OAuthConnector;
        const authURL = connector.getAuthorizationURL("http://localhost", ctx);
        const urlObj = new URL(authURL);
        const parts = urlObj.searchParams.get("scope")?.split(" ");

        expect(parts?.length).to.equal(2);
        expect(parts).to.include("com.intuit.quickbooks.accounting");
        expect(parts).to.include("com.intuit.quickbooks.payment");
      });

      it("state should include org ID, quickbooks, anti forgery token, and landing page URL", async () => {
        const landingPageURL = "http://localhost";
        const connector = (await Connectors.getByType("quickbooks", ctx)) as OAuthConnector;
        const authURL = connector.getAuthorizationURL(landingPageURL, ctx);
        const urlObj = new URL(authURL);
        const state = urlObj.searchParams.get("state");

        // @ts-expect-error this needs to be looked at
        const stateValues = State.parse(state);

        expect(stateValues.orgID).to.equal(ctx.user.orgID);
        expect(stateValues.connectorType).to.equal("quickbooks");
        expect(stateValues.antiForgeryToken).to.exist;
        expect(stateValues.landingPageURL).to.equal(landingPageURL);
      });
    });

    describe("wrapSingleItem()", () => {
      it("should wrap a single object in an array", () => {
        const single = { name: "Single Item" };
        const wrapped = Connector.wrapSingleItem(single);

        expect(wrapped).to.deep.equal([single]);
      });

      it("should wrap a null value as an empty array", () => {
        const empty = null;
        const wrapped = Connector.wrapSingleItem(empty);

        expect(wrapped).to.deep.equal([]);
      });

      it("should not wrap a value which is already an array", () => {
        const array = [{ name: "I'm already wrapped!" }];
        const wrapped = Connector.wrapSingleItem(array);

        expect(wrapped).to.deep.equal(array);
      });
    });

    describe("getUserCreatableSourceTypeProperties", () => {
      const connector = new GenericConnector(NetSuiteConnectorInfo as any);

      it("should return name, sourceType syncEnabled and syncIntervalInMinutes if present on the given object", () => {
        const expectedNewSourceTypeProperties = {
          sourceType: "newSourceTypeName",
          name: "New Source Type Name",
          syncIntervalInMinutes: 3000,
          syncEnabled: true,
          synced: false,
        };

        const body: Partial<ISourceType> = {
          name: expectedNewSourceTypeProperties.name,
          sourceType: expectedNewSourceTypeProperties.sourceType,
          syncIntervalInMinutes: expectedNewSourceTypeProperties.syncIntervalInMinutes,
          syncEnabled: expectedNewSourceTypeProperties.syncEnabled,
          synced: true,
          description: "Something the user wants to describe this as",
        };

        const newSourceTypeProperties = connector.getUserCreatableSourceTypeProperties(body);

        expect(newSourceTypeProperties).to.deep.equal(expectedNewSourceTypeProperties);
      });

      it("should throw a descriptive error if required properties are missing", () => {
        const expectedNewSourceTypeProperties = {
          sourceType: "newSourceTypeName",
          name: "New Source Type Name",
          syncIntervalInMinutes: 3000,
          syncEnabled: true,
          synced: false,
        };

        const body: Partial<ISourceType> = {
          name: expectedNewSourceTypeProperties.name,
          syncIntervalInMinutes: expectedNewSourceTypeProperties.syncIntervalInMinutes,
          syncEnabled: expectedNewSourceTypeProperties.syncEnabled,
          synced: true,
          description: "Something the user wants to describe this as",
        };

        expect(connector.getUserCreatableSourceTypeProperties.bind(this, body)).to.throw(
          /sourceType/,
        );
      });
    });

    describe("getUserEditableSourceTypeChanges", () => {
      const connector = new GenericConnector(NetSuiteConnectorInfo as unknown as IConnectorInfo);

      it("should return an object with error, syncEnabled and sync properties if present on the given object", () => {
        const expectedUpdate = {
          error: "Uh oh, there was an issue!",
          synced: false,
          syncEnabled: true,
        };
        const body: ISourceType = {
          name: "not-important-property",
          dateTime: "2022-12-02T23:18:45Z",
          description: "A bunch of properties, some of which aren't important",
          label: "Some Source Type",
          sourceType: "someSourceType",
          synced: expectedUpdate.synced,
          syncEnabled: true,
          error: expectedUpdate.error,
        };

        const update = connector.getUserEditableSourceTypeChanges(body);

        expect(update).to.deep.equal(expectedUpdate);
      });

      it("should return an object with null or default values for any properties that are missing", () => {
        const expectedUpdate = { error: null, synced: true };
        const body: ISourceType = {
          name: "not-important-property",
          dateTime: "2022-12-02T23:18:45Z",
          description: "A bunch of properties, some of which aren't important",
          label: "Some Source Type",
          sourceType: "someSourceType",
          synced: expectedUpdate.synced,
        };

        const update = connector.getUserEditableSourceTypeChanges(body);

        expect(update).to.deep.equal(expectedUpdate);
      });
    });

    describe("syncERPDimension()", () => {
      let connector = null;
      beforeAll(async () => {
        const connectorInfo = JSON.parse(JSON.stringify(NetSuiteConnectorInfo));
        connectorInfo.sourceTypes.push(
          {
            dateTime: "2021-02-09T18:54:53.226Z",
            description: "Import Vendor from Netsuite.",
            label: "Vendor",
            sourceType: "vendors",
            synced: true,
            syncEnabled: true,
          },
          {
            dateTime: null,
            description: "Import Project from Netsuite.",
            label: "Project",
            sourceType: "projects",
            synced: false,
            syncEnabled: false,
          },
        );
        // @ts-expect-error TS2322
        connector = new GenericConnector(connectorInfo);

        await addConnectorInstance(ctx, activeConnectorInstance);
      });

      afterAll(async () => {
        await deleteConnectorInstance(ctx, NetSuiteConnectorInfo.ID);
      });

      it("Should not reactivate a field on sync if it was deactivated in Center", async () => {
        // @ts-expect-error TS18047
        const result = await connector.syncERPDimension({ dimension: "vendors", ctx });
        expect(result).to.not.exist;

        const instance = await getConnectorInstance(ctx, NetSuiteConnectorInfo.ID);
        // @ts-expect-error TS18048
        const sourceType = instance.sourceTypes.find((st) => st.sourceType === "vendors");
        expect(sourceType).to.exist;
        // @ts-expect-error TS18048
        expect(sourceType.synced).to.equal(true);
        // @ts-expect-error TS18048
        const lastSyncDate = Time.normalizeDate(sourceType.lastSyncCheck);
        const now = Time.normalizeDate(Time.now());
        expect(lastSyncDate).to.equal(now);
      });

      it("Should not sync field if auto-sync toggle is disabled", async () => {
        // @ts-expect-error TS18047
        const result = await connector.syncERPDimension({ dimension: "projects", ctx });
        expect(result).to.not.exist;

        const instance = await getConnectorInstance(ctx, NetSuiteConnectorInfo.ID);
        // @ts-expect-error TS18048
        const sourceType = instance.sourceTypes.find((st) => st.sourceType === "projects");
        expect(sourceType).to.exist;
        // @ts-expect-error TS18048
        expect(sourceType.synced).to.equal(false);
        // @ts-expect-error TS18048
        expect(sourceType.lastSyncCheck).to.not.exist;
      });

      it("Should sync the field if forced sync was enabled (sync now button)", async () => {
        // @ts-expect-error TS18047
        await connector.updateDimension("projects", { forceSync: true }, ctx);
        // @ts-expect-error TS18047
        const result = await connector.syncERPDimension({ dimension: "projects", ctx });
        expect(result).to.be.true;

        const instance = await getConnectorInstance(ctx, NetSuiteConnectorInfo.ID);
        // @ts-expect-error TS18048
        const sourceType = instance.sourceTypes.find((st) => st.sourceType === "projects");
        expect(sourceType).to.exist;
        // @ts-expect-error TS18048
        expect(sourceType.synced).to.equal(true);
        // @ts-expect-error TS18048
        const lastSyncDate = Time.normalizeDate(sourceType.lastSyncCheck);
        const now = Time.normalizeDate(Time.now());
        expect(lastSyncDate).to.equal(now);
        // @ts-expect-error TS18048
        expect(sourceType.forceSync).to.equal(false);
      });
    });

    describe("areCredentialsValid()", () => {
      it("should return false if any sourceType has a credential error", () => {
        const sourceTypes = [
          {
            dateTime: Date.now().toString(),
            description: "some mock sample source type",
            label: "Projects",
            sourceType: "projects",
            errorType: ERR_TYPE.CredentialError,
            synced: false,
            syncEnabled: true,
          },
          {
            dateTime: Date.now().toString(),
            description: "some mock sample source type",
            label: "Locations",
            sourceType: "locations",
            synced: false,
            syncEnabled: true,
          },
        ];
        const areCredentialsValid = GenericConnector.areCredentialsValid(sourceTypes);
        expect(areCredentialsValid).to.equal(false);
      });
      it("should return true if all sourceTypes do not have a credential error", () => {
        const sourceTypes = [
          {
            dateTime: Date.now().toString(),
            description: "some mock sample source type",
            label: "Projects",
            sourceType: "projects",
            errorType: ERR_TYPE.PermissionError,
            synced: false,
            syncEnabled: false,
          },
          {
            dateTime: Date.now().toString(),
            description: "some mock sample source type",
            label: "Locations",
            sourceType: "locations",
            synced: false,
            syncEnabled: true,
          },
        ];
        const areCredentialsValid = GenericConnector.areCredentialsValid(sourceTypes);
        expect(areCredentialsValid).to.equal(true);
      });
    });

    describe("resetAuthErrorForAllDimensions()", () => {
      let connector = null;
      beforeAll(async () => {
        const connectorInfo = JSON.parse(JSON.stringify(NetSuiteConnectorInfo));
        connectorInfo.sourceTypes.push(
          {
            dateTime: "2021-02-09T18:54:53.226Z",
            description: "Import Vendor from Netsuite.",
            label: "Vendor",
            sourceType: "vendors",
            errorType: ERR_TYPE.CredentialError,
            synced: true,
            syncEnabled: true,
          },
          {
            dateTime: null,
            description: "Import Project from Netsuite.",
            label: "Project",
            sourceType: "projects",
            errorType: ERR_TYPE.PermissionError,
            synced: false,
            syncEnabled: false,
          },
        );
        // @ts-expect-error TS2322
        connector = new GenericConnector(connectorInfo);

        await addConnectorInstance(ctx, activeConnectorInstance);
      });

      afterAll(async () => {
        await deleteConnectorInstance(ctx, NetSuiteConnectorInfo.ID);
      });
      it("should remove a credential error from sourceTypes", async () => {
        // @ts-expect-error TS18047
        await connector.resetAuthErrorForAllDimensions(ctx);
        const instance = await getConnectorInstance(ctx, NetSuiteConnectorInfo.ID);
        // @ts-expect-error TS18048
        const isAuthErrorExist = instance.sourceTypes.some(
          (st) => st.errorType === ERR_TYPE.CredentialError,
        );
        // @ts-expect-error TS18048
        const isPermissionErrorExist = instance.sourceTypes.some(
          (st) => st.errorType === ERR_TYPE.PermissionError,
        );
        expect(isAuthErrorExist).to.equal(false);
        expect(isPermissionErrorExist).to.equal(true);
      });
    });
  });

  describe("Connectors", () => {
    describe("mergeConfigs()", () => {
      it("should merge the instance config with the master config", () => {
        const sharedConfig = [QuickBooksConnectorInfo];
        const instanceConfig: IConnectorInstanceConfig[] = [
          {
            ID: "1",
            configured: false,
            connectorID: QuickBooksConnectorInfo.ID,
            connected: false,
            config: {
              // Had to addChange this so that our base connector config and connector instance config merge logic doesn't crash. Once we finalize the structure we should update this
              exportSettings: {
                businessExpenses: {
                  accountToCredit: { externalID: "", name: "", code: "" },
                  exportType: "journalEntry",
                },
                personalExpenses: {
                  accountToCredit: { externalID: "", name: "", code: "" },
                  exportType: "journalEntry",
                },
                reimbursableExpenses: {
                  accountToCredit: { externalID: "", name: "", code: "" },
                  exportType: "journalEntry",
                },
              },
              importSettings: {
                costCenters: {
                  source: "class",
                },
              },
            },
            orgID: ctx.user.orgID,
            sourceTypes: [
              {
                dateTime: "2020-05-12T22:09:37.000Z",
                description: "Import expense accounts from {0}.",
                label: "Expense Types",
                sourceType: "expensetypes",
                synced: true,
              },
              {
                dateTime: "2020-05-12T22:09:38.000Z",
                description: "Import departments from {0}.",
                label: "Cost Centers",
                sourceType: "costcenters",
                synced: true,
              },
            ],
            type: QuickBooksConnectorInfo.type,
          },
        ];

        let results = Connectors.mergeConfigs(sharedConfig as any, instanceConfig);

        expect(results.length).to.equal(1);
        // @ts-expect-error TS2532
        expect(results[0].connected).to.equal(instanceConfig[0].connected);

        // @ts-expect-error TS2532
        instanceConfig[0].connected = true;
        results = Connectors.mergeConfigs(sharedConfig as any, instanceConfig);

        expect(results.length).to.equal(1);
        // @ts-expect-error TS2532
        expect(results[0].connected).to.equal(instanceConfig[0].connected);
      });

      describe("filterOutAlreadyAddedDimensions()", () => {
        it("should filter out dimensions present in sourceTypes array", () => {
          const dimensions = [
            // "Cust Ref File Format" and "Project _TL" have not yet been imported and are not
            // in the source type list
            {
              name: "Cust Ref File Format",
              key: "2330",
              scriptID: "custcol_9572_custref_file_format",
              internalID: "2330",
              type: "transactionColumnCustomField",
            },
            {
              name: "Project _TL",
              key: "2377",
              scriptID: "custcolproject_tl",
              internalID: "2377",
              type: "transactionColumnCustomField",
            },

            // Project Code is already imported and is present in the source types array
            {
              name: "Project Code",
              key: "2072",
              scriptID: "cseg_cus_seg_proj",
              internalID: "2072",
              type: "transactionColumnCustomField",
            },
          ];

          const sourceTypes = [
            {
              dateTime: null,
              description: "Import Cost Centers from Oracle NetSuite",
              label: "Cost Centers",
              synced: false,
              sourceType: "costcenters",
            },
            {
              dateTime: "2022-02-16T22:55:38.281Z",
              synced: true,
              sourceType: "expensetypes",
              syncDateTime: "2022-02-16T22:55:38.281Z",
              description: "Import Expense Types from Oracle NetSuite",
              label: "Expense Types",
              error: null,
            },
            {
              dateTime: null,
              syncEnabled: false,
              internalID: "2072",
              scriptID: "cseg_cus_seg_proj",
              synced: true,
              sourceType: "projectCode",
              description: "Import Project Code from Oracle NetSuite",
              label: "Project Code",
              error: null,
              type: "transactionColumnCustomField",
            },
          ];

          const filteredDimensions = Connector.filterOutAlreadyAddedDimensions(
            dimensions,
            // @ts-expect-error TS2345
            sourceTypes,
          );

          expect(filteredDimensions).to.deep.equal(dimensions.slice(0, -1));
        });
      });

      describe("hasSourceType", () => {
        it("should return true if the source type is in the list", () => {
          const sourceTypes = [
            {
              dateTime: null,
              description: "Import Cost Centers from Oracle NetSuite",
              label: "Cost Centers",
              synced: false,
              sourceType: "costcenters",
            },
            {
              dateTime: "2022-02-16T22:55:38.281Z",
              synced: true,
              sourceType: "expensetypes",
              syncDateTime: "2022-02-16T22:55:38.281Z",
              description: "Import Expense Types from Oracle NetSuite",
              label: "Expense Types",
              error: null,
            },
            {
              dateTime: null,
              syncEnabled: false,
              internalID: "2072",
              scriptID: "cseg_cus_seg_proj",
              synced: true,
              sourceType: "projectCode",
              description: "Import Project Code from Oracle NetSuite",
              label: "Project Code",
              error: null,
              type: "transactionColumnCustomField",
            },
          ];

          // @ts-expect-error TS2345
          expect(Connector.hasSourceType(sourceTypes, "projectCode")).to.be.true;
        });

        it("should return false if the source type is not in the list", () => {
          const sourceTypes = [
            {
              dateTime: null,
              description: "Import Cost Centers from Oracle NetSuite",
              label: "Cost Centers",
              synced: false,
              sourceType: "costcenters",
            },
            {
              dateTime: "2022-02-16T22:55:38.281Z",
              synced: true,
              sourceType: "expensetypes",
              syncDateTime: "2022-02-16T22:55:38.281Z",
              description: "Import Expense Types from Oracle NetSuite",
              label: "Expense Types",
              error: null,
            },
          ];

          // @ts-expect-error TS2345
          expect(Connector.hasSourceType(sourceTypes, "projectCode")).to.be.false;
        });
      });
    });

    describe("getDimensionTypes", () => {
      it("should return an empty array if there is no such property on the connector instance", async () => {
        const connector = await Connectors.getByType("quickbooks", ctx);
        const { connectorInfo } = connector;

        expect(connectorInfo.importSettings?.dimensionTypes).to.not.exist;
        expect(connector.getDimensionTypes()).to.deep.equal([]);
      });

      it("should return the available dimension types on the connector record if they are present", async () => {
        const connector = await Connectors.getByType("netsuite", ctx);
        const { dimensionTypes } = connector.connectorInfo.importSettings;

        // @ts-expect-error TS18048
        expect(dimensionTypes.length).to.be.greaterThan(0);
        expect(connector.getDimensionTypes()).to.deep.equal(dimensionTypes);
      });
    });

    describe("setChangedValues()", () => {
      it("should throw an error for null inputs", async () => {
        const configChanges = null;
        let connector = null;

        try {
          setChangedValues(configChanges, connector);
        } catch (err) {
          expect(err).to.exist;
        }

        // @ts-expect-error TS2322
        connector = (await Connectors.getByType("netsuite", ctx)) as OAuthConnector;
        try {
          setChangedValues(configChanges, connector);
        } catch (err) {
          expect(err).to.exist;
        }
      });
      it("should update the config with new changes", async () => {
        const configChanges = {
          advancedSettings: {
            exportSubmitted: "true",
          },
          importSettings: {
            costCenters: {
              source: "new",
            },
          },
          exportSettings: {
            archiveExpenses: "false",
          },
        };

        const connector: any = (await Connectors.getByType("netsuite", ctx)) as OAuthConnector;

        setChangedValues(configChanges, connector);
        expect(connector.advancedSettings.exportSubmitted).to.equal(
          configChanges.advancedSettings.exportSubmitted,
        );
        expect(connector.importSettings.costCenters.source).to.equal(
          configChanges.importSettings.costCenters.source,
        );
        expect(connector.exportSettings.archiveExpenses).to.equal(
          configChanges.exportSettings.archiveExpenses,
        );
      });
    });

    describe("copyPropertyAsBool", () => {
      it("should copy a boolean from one object to another", () => {
        const target: any = { one: 1, two: "two", three: "c" };
        const source: any = { isProperty: true };

        Connector.copyPropertyAsBool(target, source, "isProperty");

        expect(target).to.deep.equal(_.merge(target, source));
      });

      it("should copy a that is either a 't' or the word 'true' as true", () => {
        const target: any = {};
        const isLowercase: any = { isLowercase: "true" };
        const isCaps: any = { isCaps: "TRUE" };
        const isT: any = { isT: "T" };

        Connector.copyPropertyAsBool(target, isLowercase, "isLowercase");
        Connector.copyPropertyAsBool(target, isCaps, "isCaps");
        Connector.copyPropertyAsBool(target, isT, "isT");

        expect(target.isLowercase).to.equal(true);
        expect(target.isCaps).to.equal(true);
        expect(target.isT).to.equal(true);
      });

      it("should copy anything that isn't true, or a string starting with a 't' as false", () => {
        const target: any = {};
        const isFalseString: any = { isFalseString: "false" };
        const isTruthy: any = { isTruthy: "truthy" };
        const isFalse: any = { isFalse: false };
        const isRabbit: any = { isRabbit: "rabbit" };

        Connector.copyPropertyAsBool(target, isFalseString, "isFalseString");
        Connector.copyPropertyAsBool(target, isTruthy, "isTruthy");
        Connector.copyPropertyAsBool(target, isFalse, "isFalse");
        Connector.copyPropertyAsBool(target, isRabbit, "isRabbit");

        expect(target.isFalseString).to.equal(false);
        expect(target.isTruthy).to.equal(false);
        expect(target.isFalse).to.equal(false);
        expect(target.isRabbit).to.equal(false);
      });

      it("should set property to null if source property is nullish", () => {
        const target: any = {};
        const isUndefined: any = {};
        const isNull: any = { isNull: null };

        Connector.copyPropertyAsBool(target, isUndefined, "isUndefined");
        Connector.copyPropertyAsBool(target, isNull, "isNull");

        expect(target.isUndefined).to.be.null;
        expect(target.isNull).to.be.null;
      });
    });
  });

  describe("ExportSettings", () => {
    describe("constructor()", () => {
      it("should throw an exception when the inputs are invalid", () => {
        let exportSettings = null;
        try {
          // @ts-expect-error TS2322
          exportSettings = new ExportSettings({
            businessExpenses: {
              accountToCredit: {
                externalID: "business",
                name: "Business Expenses",
                code: "business-code",
              },
              possibleExportTypes: ["expense", "journalEntry"],
              exportType: "journalEntry",
            },
            personalExpenses: {
              accountToCredit: {
                externalID: "personal",
                name: "Personal Expenses",
                code: "personal-code",
              },
              possibleExportTypes: ["vendorBill", "journalEntry"],
              exportType: "vendorBill",
            },
            reimbursableExpenses: {
              accountToCredit: {
                externalID: "reimbursable",
                name: "Reimbursable Expenses",
                code: "reimbursable-code",
              },
              possibleExportTypes: ["expense", "journalEntry"],
              exportType: "vendorBill",
            },
          });
        } catch (err) {
          expect(err).to.exist;
        }

        expect(exportSettings).to.not.exist;
      });

      it("should validate the inputs", () => {
        const exportSettings = new ExportSettings({
          businessExpenses: {
            accountToCredit: {
              externalID: "business",
              name: "Business Expenses",
              code: "business-code",
            },
            possibleExportTypes: ["expense", "journalEntry"],
            exportType: "journalEntry",
          },
          personalExpenses: {
            accountToCredit: {
              externalID: "personal",
              name: "Personal Expenses",
              code: "personal-code",
            },
            possibleExportTypes: ["vendorBill", "journalEntry"],
            exportType: "vendorBill",
          },
          reimbursableExpenses: {
            accountToCredit: {
              externalID: "reimbursable",
              name: "Reimbursable Expenses",
              code: "reimbursable-code",
            },
            possibleExportTypes: ["expense", "journalEntry"],
            exportType: "journalEntry",
          },
        });
        expect(exportSettings).to.exist;
      });
    });
  });

  describe("GeneralLedger", () => {
    describe("getAccountFromExpense()", () => {
      it("should throw an error when the expense type isn't mapped to an account", () => {
        try {
          const expenseType = getExpenseType("unmapped");
          const account = GeneralLedger.getAccountFromExpense(allAccounts, allExpenseTypes, {
            // @ts-expect-error TS18048
            expenseTypeID: expenseType.ID,
          });
          expect(account).to.not.exist;
        } catch (err) {
          expect(err).to.exist;
        }
      });

      it("should return an account when it is mapped to an expense type", () => {
        const expenseType = getExpenseType("airfare");

        const expectedAccount = _.find(allAccounts, (account) => {
          return account.name === "Airfare";
        });
        expect(expectedAccount).to.exist;

        const account = GeneralLedger.getAccountFromExpense(allAccounts, allExpenseTypes, {
          // @ts-expect-error TS18048
          expenseTypeID: expenseType.ID,
        });
        expect(account).to.exist;
        // @ts-expect-error TS18048
        expect(account.ID).to.equal(expectedAccount.ID);
        // @ts-expect-error TS18048
        expect(account.name).to.equal(expectedAccount.name);
      });
    });
  });

  describe("Utils", () => {
    describe("isValidEnvironment()", () => {
      it("should throw an error when environment isn't passed", () => {
        try {
          // @ts-expect-error TS2345
          const isValid = Utils.isValidEnvironment(null);
          expect(isValid).to.not.exist;
        } catch (err) {
          expect(err).to.exist;
        }
      });

      it("should return false when specified environment is invalid", () => {
        expect(Utils.isValidEnvironment("foo")).to.be.false;
      });

      it("should return a valid key when a valid environment value is passed", () => {
        try {
          const envs = ["dev", "stage", "prod"];
          envs.forEach((env) => {
            const isValid = Utils.isValidEnvironment(env);
            expect(isValid).to.be.true;
          });
        } catch (err) {
          expect(err).to.not.exist;
        }
      });
    });

    describe("maskInput()", () => {
      it("should not modify input payload parameter, only return value", () => {
        const payload = {
          headers: {
            Authorization: "Bearer foobarbaz...",
          },
        };
        const expectedPayload = structuredClone(payload);
        const formattedPayload = Utils.maskInput(payload, ["headers.Authorization"]);
        expect(payload).to.deep.equal(expectedPayload);
        expect(formattedPayload).to.not.deep.equal(expectedPayload);
      });

      it("should return the original payload when no properties are passed", () => {
        const payload = {
          headers: {
            Authorization: "Bearer foobarbaz...",
          },
        };
        const formattedPayload = Utils.maskInput(payload, []);
        const headers = formattedPayload.headers as Record<string, unknown>;
        expect(headers.Authorization).to.equal(payload.headers.Authorization);
      });

      it("should return the original payload when provided properties are not found in payload", () => {
        const payload = {
          headers: {
            Authorization: "Bearer foobarbaz...",
          },
        };

        const formattedPayload = Utils.maskInput(payload, [
          "headers.Authorized",
          "headers.Authorizing",
        ]);

        const headers = formattedPayload.headers as Record<string, unknown>;
        expect(headers.Authorization).to.equal(payload.headers.Authorization);
      });

      it("should return the payload with specified properties formatted", () => {
        const payload = {
          headers: {
            Authorization: "EWQ123456789ABC",
          },
        };

        const formattedPayload = Utils.maskInput(payload, ["headers.Authorization"]);
        const headers = formattedPayload.headers as Record<string, unknown>;
        expect(headers.Authorization).to.equal("EWQ*********ABC");
      });

      it("should also return the payload with specified properties formatted", () => {
        const payload = {
          headers: {
            Authorization: "123456789",
          },
        };

        const formattedPayload = Utils.maskInput(payload, ["headers.Authorization"]);
        const headers = formattedPayload.headers as Record<string, unknown>;
        expect(headers.Authorization).to.equal("123***789");
      });

      it("should return first and last masked when size is 6", () => {
        const payload = {
          headers: {
            Authorization: "123456",
          },
        };

        const formattedPayload = Utils.maskInput(payload, ["headers.Authorization"]);
        const headers = formattedPayload.headers as Record<string, unknown>;
        expect(headers.Authorization).to.equal("1****6");
      });

      it("should return first and last masked when size is less than 6", () => {
        const payload = {
          headers: {
            Authorization: "12345",
          },
        };

        const formattedPayload = Utils.maskInput(payload, ["headers.Authorization"]);
        const headers = formattedPayload.headers as Record<string, unknown>;
        expect(headers.Authorization).to.equal("1***5");
      });

      it("should return first and last masked when string is small", () => {
        const payload = {
          headers: {
            Authorization: "Be...",
          },
        };

        const formattedPayload = Utils.maskInput(payload, ["headers.Authorization"]);
        const headers = formattedPayload.headers as Record<string, unknown>;
        expect(headers.Authorization).to.equal("B***.");
      });

      it("should return refresh_token masked", () => {
        const payload = {
          headers: {
            Accept: "application/json",
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: {
            grant_type: "refresh_token",
            refresh_token: "AB34545814994F9QM9KiWJ4KvDnV3OV8OVa2djZO5hq0HNfxaQ",
          },
        };

        const formattedPayload = Utils.maskInput(payload, ["body.refresh_token"]);
        const body = formattedPayload.body as Record<string, unknown>;
        expect(body.refresh_token).to.equal("AB3********************************************xaQ");
      });

      it("should return Authorization and refresh_token masked", () => {
        const payload = {
          headers: {
            Authorization: "eyJlbmMiOiJBMTI4Q0JDy5tOOoK0CnBkOBl3b4tVAVNsU6RNHTg",
            Accept: "application/json",
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: {
            grant_type: "refresh_token",
            refresh_token: "AB11638814994F9QM9KiWJ4KvDnV3OV8OVa2djZO5hq0HNfxaQ",
            access_token: "eyJlbmMiOiJBMTI4Q0JDy5tOOoK0CnBkOBl3b4tVAVNsU6RNHTg",
          },
        };

        const formattedPayload = Utils.maskInput(payload, [
          "headers.authorization",
          "headers.Authorization",
          "body.refresh_token",
          "body.access_token",
        ]);
        const headers = formattedPayload.headers as Record<string, unknown>;
        const body = formattedPayload.body as Record<string, unknown>;

        expect(headers.Authorization).to.equal(
          "eyJ*********************************************HTg",
        );
        expect(body.refresh_token).to.equal("AB1********************************************xaQ");
      });

      it("should return form refresh_token masked", () => {
        const payload = {
          headers: {
            Authorization: "eyJlbmMiOiDFGSDFGSDFGRERTTX43534FDVAVNsU6RNHTg",
            Accept: "application/json",
            "Content-Type": "application/x-www-form-urlencoded",
          },
          form: {
            grant_type: "refresh_token",
            refresh_token: "CD11638814994F9QM9KiWJ4KvDnV3OV8OVa2djZO5hq0HNfxaQ",
            access_token: "eyJlbmMiOiJBMTI4Q0JDy5tOOoK0CnBkOBl3b4tVAVNsU6RNHTg",
          },
        };

        const formattedPayload = Utils.maskInput(payload, [
          "headers.authorization",
          "headers.Authorization",
          "body.refresh_token",
          "body.access_token",
          "form.refresh_token",
          "form.access_token",
        ]);

        const form = formattedPayload.form as Record<string, unknown>;

        expect(form.refresh_token).to.equal("CD1********************************************xaQ");
      });
    });

    describe("isValidISODateTime()", () => {
      it("should return false for an invalid date inputs. ", () => {
        expect(isValidDateTime(null)).to.equal(false);
        expect(isValidDateTime("2021-02-16T23:59:59.TTT")).to.equal(false);
        expect(isValidDateTime("2021-02-16T23:59:SS.999Z")).to.equal(false);
        expect(isValidDateTime("2021-02-16THH:MM:SS.999Z")).to.equal(false);
        expect(isValidDateTime("YYYY:MM:DDT23:59:59.999Z")).to.equal(false);
        expect(isValidDateTime("YYYY:MM:DDTHH:MM:SS.TTTZ")).to.equal(false);
        expect(isValidDateTime("21:2:5T23:59:59.99Z")).to.equal(false);
        expect(isValidDateTime("2021-2-16T23:59:59.999Z")).to.equal(false);
        expect(isValidDateTime("2021-02-16T23:59:9.999Z")).to.equal(false);
        expect(isValidDateTime("2021-02-16T23:5:59.999Z")).to.equal(false);
        expect(isValidDateTime("2021-02-16T23:59.999Z")).to.equal(false);
        expect(isValidDateTime("2021-02-16T999Z")).to.equal(false);
        expect(isValidDateTime("2021-02-16T23.999Z")).to.equal(false);
      });

      it("should return true for a valid date inputs. ", () => {
        expect(isValidDateTime("2021-01-01T00:00:00.000Z")).to.equal(true);
        expect(isValidDateTime("2021-01-01")).to.equal(true);
        expect(isValidDateTime("2021-01-01T00:00")).to.equal(true);
      });
    });

    describe("getFormattedISODate()", () => {
      it("should return null for an invalid date inputs.", () => {
        // @ts-expect-error TS2345
        expect(Utils.getFormattedISODate(null, false)).to.equal(null);
        expect(Utils.getFormattedISODate("2022-02-15T00", false)).to.equal(null);
        expect(Utils.getFormattedISODate("2022-02-15T", false)).to.equal(null);
        expect(Utils.getFormattedISODate("2022-02-15T00Z", false)).to.equal(null);
      });

      it("should return formatted ISO date for a valid date input.", () => {
        expect(Utils.getFormattedISODate("2022-02-15", false)).to.equal(
          new Date("2022-02-15").toISOString(),
        );
        expect(Utils.getFormattedISODate("2022-02-15T01:00Z", false)).to.equal(
          new Date("2022-02-15T01:00Z").toISOString(),
        );
        expect(Utils.getFormattedISODate("2022-02-15T11:11:00Z", false)).to.equal(
          new Date("2022-02-15T11:11:00Z").toISOString(),
        );
      });

      it("should return formatted ISO date for a valid todate(end date on the date range) input.", () => {
        expect(Utils.getFormattedISODate("2022-02-15T01:00Z", true)).to.equal(
          "2022-02-15T01:00:59.000Z",
        );
        expect(Utils.getFormattedISODate("2022-02-15T11:11:00Z", true)).to.equal(
          "2022-02-15T11:11:00.000Z",
        );
        expect(Utils.getFormattedISODate("2022-02-15", true)).to.equal("2022-02-15T23:59:59.000Z");
      });
    });
  });

  describe("GET /v3.0", () => {
    it("should return 200 with a list of connectors", async () => {
      const response = await UnitTestRequest.callAPI(
        api,
        {
          httpMethod: "GET",
          url: "/v3.0",
        },
        ctx,
      );
      expect(response.statusCode).to.equal(200);
      expect(response.body.length).to.not.equal(0);
    });

    describe("buildGetAllConnectorsResponse()", () => {
      it("Should handle null input", () => {
        // @ts-expect-error TS2345
        const response = buildGetAllConnectorsResponse(null);

        expect(response).to.exist;
        expect(response.length).to.equals(0);
      });
      it("Should return properly formated getAllConnectors response", async () => {
        const connectors: Connector[] = await Promise.all([
          Connectors.getByType("netsuite", ctx),
          Connectors.getByType("intacct", ctx),
        ]);

        const response = buildGetAllConnectorsResponse(connectors);

        expect(response).to.exist;
        expect(response[0]).to.exist;
        expect(response[0]?.class).to.equal(NetSuiteConnectorInfo.class);
        expect(response[0]?.configured).to.exist; // This gets computed based on connector info
        expect(response[0]?.connected).to.equal(NetSuiteConnectorInfo.connected);
        expect(response[0]?.imageURL).to.equal(NetSuiteConnectorInfo.imageURI);
        expect(response[0]?.name).to.equal(NetSuiteConnectorInfo.name);
        expect(response[0]?.type).to.equal(NetSuiteConnectorInfo.type);
        expect(response[1]).to.exist;
        expect(response[1]?.class).to.equal(IntacctConncectorInfo.class);
        expect(response[1]?.configured).to.exist; // This gets computed based on connector info
        expect(response[1]?.connected).to.equal(IntacctConncectorInfo.connected);
        expect(response[1]?.imageURL).to.equal(IntacctConncectorInfo.imageURI);
        expect(response[1]?.name).to.equal(IntacctConncectorInfo.name);
        expect(response[1]?.type).to.equal(IntacctConncectorInfo.type);
      });
    });
  });

  describe("PATCH /v3.0/sourcetypes/{sourceType}", () => {
    beforeAll(async () => {
      await addConnectorInstance(ctx, activeConnectorInstance);
    });

    afterAll(async () => {
      await deleteConnectorInstance(ctx, NetSuiteConnectorInfo.ID);
    });

    it("Should disable auto-sync for source type", async () => {
      const response = await UnitTestRequest.callAPI(
        api,
        {
          httpMethod: "PATCH",
          url: "/v3.0/sourcetypes/{sourceType}",
          pathParams: { sourceType: "vendors" },
          body: { syncEnabled: false },
        },
        ctx,
      );

      expect(response.statusCode).to.equal(200);
      const sourceType = response.body;
      expect(sourceType).to.exist;
      expect(sourceType.syncEnabled).to.equal(false);
      expect(sourceType.syncEnabledOn).to.equal(null);
    });

    it("Should enable auto-sync for source type", async () => {
      const response = await UnitTestRequest.callAPI(
        api,
        {
          httpMethod: "PATCH",
          url: "/v3.0/sourcetypes/{sourceType}",
          pathParams: { sourceType: "vendors" },
          body: { syncEnabled: true },
        },
        ctx,
      );

      expect(response.statusCode).to.equal(200);
      const sourceType = response.body;

      expect(sourceType).to.exist;
      expect(sourceType.syncEnabled).to.equal(true);
      expect(sourceType.syncEnabledOn).to.exist;
      const syncEnabledOn = Time.normalizeDate(sourceType.syncEnabledOn);
      const now = Time.normalizeDate(Time.now());
      expect(syncEnabledOn).to.equal(now);
    });
  });

  describe("GET /v3.0/dimensions", () => {
    beforeAll(async () => {
      await addConnectorInstance(ctx, activeConnectorInstance);
    });

    afterAll(async () => {
      await deleteConnectorInstance(ctx, NetSuiteConnectorInfo.ID);
    });

    it("Should not return dimentions with disabled auto-sync", async () => {
      const response = await UnitTestRequest.callAPI(
        api,
        {
          httpMethod: "GET",
          url: "/v3.0/dimensions",
        },
        ctx,
      );

      expect(response.statusCode).to.equal(200);
      expect(response.body.length).to.equal(1);
      expect(response.body.includes("projects")).to.equal(false);
    });
  });

  describe("GET /v3.0/authorizationurl", () => {
    it("should return 400 when connectortype is not provided", async () => {
      const response = await UnitTestRequest.callAPI(
        api,
        {
          httpMethod: "GET",
          url: "/v3.0/authorizationurl",
          queryParams: { url: "http://localhost" },
        },
        ctx,
      );
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        "Invalid request. Missing connectortype query parameter.",
      );
    });

    it("should return 400 when connectortype is provided but invalid", async () => {
      const response = await UnitTestRequest.callAPI(
        api,
        {
          httpMethod: "GET",
          url: "/v3.0/authorizationurl",
          queryParams: { connectortype: "invalid connector type", url: "http://localhost" },
        },
        ctx,
      );
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal(
        "Invalid request. Invalid value for connectortype.",
      );
    });

    it("should return 400 when url is not provided", async () => {
      const response = await UnitTestRequest.callAPI(
        api,
        {
          httpMethod: "GET",
          url: "/v3.0/authorizationurl",
          queryParams: { connectortype: "quickbooks" },
        },
        ctx,
      );
      expect(response.statusCode).to.equal(400);
      expect(response.body.errorMessage).to.equal("Invalid request. Missing url query parameter.");
    });
  });

  describe("ERP connectors GetAll Pagination Unit Tests", () => {
    describe("getAll() method check", () => {
      afterEach(() => {
        MockServiceRequest.clear();
      });

      const mockResponse: any = {
        items: [
          {
            receiptAffidavit: {
              receiptAffidavitAvailable: false,
            },
            dateTime: "2021-09-20T22:19:39.000Z",
            status: "readyToPost",
            stCenterID: "8934234FGSDFG",
            userID: "5f234SDF",
            ID: "1",
            userFullName: "TEST",
            amount: 123,
          },
          {
            receiptAffidavit: {
              receiptAffidavitAvailable: false,
            },
            dateTime: "2021-09-22T22:19:39.000Z",
            status: "readyToPost",
            stCenterID: "8934234sdfSDFG",
            userID: "5f454SDF",
            userFullName: "TEST",
            ID: "2",
            amount: 12334,
          },
          {
            receiptAffidavit: {
              receiptAffidavitAvailable: false,
            },
            dateTime: "2021-09-24T22:19:39.000Z",
            status: "readyToPost",
            stCenterID: "8934234FGSDFG",
            userID: "5f234SDF",
            userFullName: "TEST",
            ID: "3",
            amount: 123343,
          },
          {
            receiptAffidavit: {
              receiptAffidavitAvailable: false,
            },
            dateTime: "2021-09-25T22:19:39.000Z",
            status: "readyToPost",
            stCenterID: "89321334sdfSDFG",
            userID: "5f45324DF",
            userFullName: "TEST",
            ID: "4",
            amount: 1234,
          },
        ],
        pagination: {
          first: "null",
          next: "null",
          offset: "4",
          pages: 1,
          previous: null,
          previousOffset: null,
          limit: 3,
          totalItems: 32,
        },
      };

      it("getPage() should return all the items", async () => {
        const create = MockServiceRequest.register(
          LambdaServices.Expenses,
          "GET",
          "/v3.0",
          mockResponse,
        );
        expect(create).to.exist;
        const limit = 4;
        const response = await Expenses.getPage(ctx, {
          fromDateTime: "2021-08-25T22:19:39.000Z",
          toDateTime: "2021-09-29T22:19:39.000Z",
          expenseStatusCodes: ["readyToPost"],
          offset: "1",
          limit,
        });
        expect(response.items.length).to.equal(limit);
      });

      it("getPage() should return 15 items", async () => {
        const mockResponse = {
          items: [],
          pagination: {
            pagination: {
              first: "null",
              next: "null",
              offset: "9162",
              pages: 1,
              previous: null,
              previousOffset: null,
              limit: 3,
              totalItems: 32,
            },
          },
        };
        const mockResponseLength = 15;
        for (let i = 0; i < mockResponseLength; i++) {
          // @ts-expect-error TS2345
          mockResponse.items.push({
            receiptAffidavit: {
              receiptAffidavitAvailable: false,
            },
            dateTime: "2021-09-25T22:19:39.000Z",
            status: "readyToPost",
            stCenterID: "89321334sdfSDFG",
            userID: "5f45324DF",
            userFullName: "TEST",
            ID: i.toString(),
            amount: 1234,
          });
        }
        const create = MockServiceRequest.register(
          LambdaServices.Expenses,
          "GET",
          "/v3.0",
          mockResponse,
        );
        expect(create).to.exist;

        const response = await Expenses.getPage(ctx, {
          fromDateTime: "2021-08-25T22:19:39.000Z",
          toDateTime: "2021-09-29T22:19:39.000Z",
          expenseStatusCodes: ["readyToPost"],
          offset: "1",
          limit: mockResponseLength,
        });
        expect(response.items.length).to.equal(mockResponseLength);
      });

      it("getAll() calls getPage() to return all 4 items", async () => {
        const create = MockServiceRequest.register(
          LambdaServices.Expenses,
          "GET",
          "/v3.0",
          mockResponse,
        );
        expect(create).to.exist;
        const response = await Expenses.getAll(ctx, {
          fromDateTime: "2021-08-25T22:19:39.000Z",
          toDateTime: "2021-09-29T22:19:39.000Z",
          expenseStatusCodes: ["readyToPost"],
        });
        expect(response.length).to.equal(mockResponse.items.length);
      });

      it("getAll() calls getPage() to return all 8 items 2 total items per page", async () => {
        //updating the paginations pages
        mockResponse.pagination.pages = 2;
        const create = MockServiceRequest.register(
          LambdaServices.Expenses,
          "GET",
          "/v3.0",
          mockResponse,
        );
        expect(create).to.exist;

        const response = await Expenses.getAll(ctx, {
          fromDateTime: "2021-08-25T22:19:39.000Z",
          toDateTime: "2021-09-29T22:19:39.000Z",
          expenseStatusCodes: ["readyToPost"],
        });
        expect(response.length).to.equal(mockResponse.items.length * 2);
      });
    });
  });

  describe("getOrgID()", () => {
    it("should return MOCK_ORG the ctx user's org ID", () => {
      // @ts-expect-error TS2345
      const orgId = getOrgID(null, ctx);
      expect(orgId).to.equal("MOCK_ORG");
    });

    it("should throw error when null orgID is passed", () => {
      const ctxCoppy = _.cloneDeep(ctx);
      const newRoles = [RoleCode.CR];
      ctxCoppy.user.roles = newRoles;

      const orgIDFunction = () => {
        const orgId = getOrgID("", ctxCoppy);
      };
      expect(orgIDFunction).to.throw();
    });

    it("should return the passed orgID", () => {
      const ctxCoppy = _.cloneDeep(ctx);
      const newRoles = [RoleCode.CR];
      ctxCoppy.user.roles = newRoles;

      const ctxOrgUpdated = getOrgID("NEW_MOCK_ORG", ctxCoppy);
      expect(ctxOrgUpdated).to.equal("NEW_MOCK_ORG");
    });
  });

  describe("extractedErrorsFromChangeSet()", () => {
    it("Should handle null input", () => {
      // @ts-expect-error TS2345
      const errors = extractErrorsFromChangeSet(null);
      expect(errors.errors.length).to.equal(0);
    });

    const changeSet: any = {
      changes: [
        {
          target: "ERP",
          entityType: "journalEntry",
          data: {
            amount: 12345,
            postingDate: "2021-10-01",
            spender: {
              ID: CIDUtils.newID(),
              name: "Emilia Clarke",
              firstName: "Emilia",
              lastName: "Clarke",
            },
            transactionDate: Time.now(),
          },
        },
      ],
      errors: ["Missing subsidiaryExternalID.", "Missing subsidiaryExternalID.", "Split 32"],
    };
    it("Should return error list with error", () => {
      const errors = extractErrorsFromChangeSet(changeSet);
      expect(errors.errors.length).to.equal(2);
      // @ts-expect-error TS2532
      expect(errors.splitsErrors[32].length).to.equal(1);
    });
  });

  describe("createAPIBaseURL()", () => {
    it("Should throw an exeption with a null request", () => {
      const createBaseURL = () => {
        // @ts-expect-error TS2345
        const errors = createAPIBaseURL(null, null);
        expect(errors).to.exist;
      };
      expect(createBaseURL).to.throw();
    });

    const eventContext: IEventContext = {
      principalID: "CT123",
      requestID: "CT1234342",
      user: "CT123343",
    };
    const expense: IRequest = {
      headers: {
        Authorization: "Bearer foobarbaz...",
      },
      httpMethod: "GET",
      resourcePath: "example.com/",
      resourceURI: "example.com/",
      requestURI: "example/page1.com/",
      context: eventContext,
    };
    it("Should return the base URL from requestURI", () => {
      const APIBaseURL = createAPIBaseURL(expense, ctx);
      expect(APIBaseURL).to.exist;
      expect(APIBaseURL).to.equal("example/page1.com");
    });
  });

  describe("getNextSyncTime()", () => {
    it("should return a Date() object 24 hours after lastSyncCheck when no syncInterval is specified on the source type", () => {
      const expectedSyncIntervalInMinutes = 24 * 60;
      const actualSyncIntervalInMinutes = undefined;

      const sourceType: any = {
        label: "Test Source Type",
        description: "Test Source Type",
        lastSyncCheck: new Date().toISOString(),
        syncIntervalInMinutes: actualSyncIntervalInMinutes,
      };

      const expectedSyncDateMillis =
        Date.parse(sourceType.lastSyncCheck) + expectedSyncIntervalInMinutes * 60 * 1000;
      const expectedSyncDateTime = new Date(expectedSyncDateMillis);

      const actualSyncDateTime = Connector.getNextSyncTime(sourceType);
      expect(actualSyncDateTime.toISOString()).to.equal(expectedSyncDateTime.toISOString());
    });

    it("should return a Date() object with a value of 15 minutes after the lastSyncCheck when syncInterval is less than 15 minutes", () => {
      const expectedSyncIntervalInMinutes = 15;
      const actualSyncIntervalInMinutes = 5;

      const sourceType: any = {
        label: "Test Source Type",
        description: "Test Source Type",
        lastSyncCheck: new Date().toISOString(),
        syncIntervalInMinutes: actualSyncIntervalInMinutes,
      };

      const expectedSyncDateMillis =
        Date.parse(sourceType.lastSyncCheck) + expectedSyncIntervalInMinutes * 60 * 1000;
      const expectedSyncDateTime = new Date(expectedSyncDateMillis);

      const actualSyncDateTime = Connector.getNextSyncTime(sourceType);
      expect(actualSyncDateTime.toISOString()).to.equal(expectedSyncDateTime.toISOString());
    });

    it("should return a Date() with a value of lastSyncCheck + the syncInterval specified on the source type", () => {
      const expectedSyncIntervalInMinutes = 60;
      const actualSyncIntervalInMinutes = 60;

      const sourceType: any = {
        label: "Test Source Type",
        description: "Test Source Type",
        lastSyncCheck: new Date().toISOString(),
        syncIntervalInMinutes: actualSyncIntervalInMinutes,
      };

      const expectedSyncDateMillis =
        Date.parse(sourceType.lastSyncCheck) + expectedSyncIntervalInMinutes * 60 * 1000;
      const expectedSyncDateTime = new Date(expectedSyncDateMillis);

      const actualSyncDateTime = Connector.getNextSyncTime(sourceType);
      expect(actualSyncDateTime.toISOString()).to.equal(expectedSyncDateTime.toISOString());
    });
  });

  describe("shouldPrependID", () => {
    it("should return false if prependID is not present on the source type", () => {
      const sourceType: ISourceType = {
        // @ts-expect-error TS2322
        dateTime: null,
        description: "Import Project from Sage Intacct",
        label: "Project",
        synced: false,
        sourceType: "projects",
      };

      const prependID = Connector.shouldPrependID(sourceType);

      expect(prependID).to.be.false;
    });

    it("should return the value of prependID if it is set on the given source type", () => {
      const sourceTypePrepend: ISourceType = {
        prependID: true, // relevant property

        // @ts-expect-error TS2322
        dateTime: null,
        description: "Import Vendor from Sage Intacct",
        label: "Vendor",
        synced: false,
        sourceType: "vendors",
      };

      const sourceTypeNoPrepend: ISourceType = {
        prependID: false, // relevant property

        // @ts-expect-error TS2322
        dateTime: null,
        description: "Import Project from Sage Intacct",
        label: "Project",
        synced: false,
        sourceType: "projects",
      };

      const prepend = Connector.shouldPrependID(sourceTypePrepend);
      const noPrepend = Connector.shouldPrependID(sourceTypeNoPrepend);

      expect(prepend).to.be.true;
      expect(noPrepend).to.be.false;
    });
  });

  describe("prependID", () => {
    it("should join the ID and the name together with a dash", () => {
      const ID = "some-id";
      const name = "Some Name";
      const expected = `${ID} - ${name}`;
      const actual = Connector.prependID(ID, name);

      expect(actual).to.equal(expected);
    });
  });
});
