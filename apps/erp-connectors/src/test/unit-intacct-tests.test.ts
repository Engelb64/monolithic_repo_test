import { AssertionError } from "assert";
import _ from "lodash";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Mocks } from "@core/test-utils";

import type { IChange } from "../lib/changelist/ChangeList";
import IntacctClient from "../lib/clients/IntacctClient";
import { Connector } from "../lib/connectors/base/Connector";
import { ERR_TYPE } from "../lib/connectors/base/ERR_TYPE";
import type { ISourceType } from "../lib/connectors/base/ISourceType";
import { AuthError } from "../lib/connectors/errors/AuthError";
import { PermissionError } from "../lib/connectors/errors/PermissionError";
import type {
  ICustomer,
  IDimensionResponseFromIntacct,
} from "../lib/connectors/intacct/IDimensionResponseFromIntacct";
import { IntacctERPConnectorV2 } from "../lib/connectors/intacct/IntacctERPConnectorV2";
import changeList from "./change-data.json";
import { FakeIntacctClient } from "./helpers/FakeIntacctClient";
import { connectorInfo } from "./mocks/intacct-connector-info";
import { intacctResponses } from "./mocks/intacct-responses";

vi.stubEnv("CID_CONFIG_BUCKET", "MockConfigBucket");

Mocks.SecretsManager.map["connector.dev.intacct.credentials"] = JSON.stringify({
  senderID: "1234",
  senderPassword: "1234",
});
Mocks.SecretsManager.map["connector.dev.MOCK_ORG.intacct"] = JSON.stringify({
  companyID: "1234",
  userID: "1234",
  userPassword: "1234",
});

const ctx = Mocks.getMockContext({
  service: "erp-connectors-tests",
  useLogger: true,
  params: {
    IsUnitTest: true,
    // @ts-expect-error TS2322 (force the mock past IDependencies hard typing to AWS SDK v2)
    SecretsManager: Mocks.SecretsManager,
    TestInstructions: "PermissionError",
  },
});
ctx.user.orgID = "MOCK_ORG";

vi.stubEnv("TSID_ENVIRONMENT", ctx.env);

describe("IntacctERPConnectorV2", () => {
  describe("convertDimensionToCenterFormat()", () => {
    it("should convert Intacct dimensions into common Center format", () => {
      const connector = new IntacctERPConnectorV2(connectorInfo);
      // @ts-expect-error this needs to be looked at
      const customersFromIntacct: IDimensionResponseFromIntacct<ICustomer> =
        intacctResponses.dimensions.customer;
      const customerArray = customersFromIntacct.data;

      if (!Array.isArray(customerArray)) throw new Error("Test requires customers as an array.");

      const {
        lastPage,
        values,
        paginationMeta: { resultId },
      } = connector.convertDimensionToCenterFormat(customersFromIntacct, "CUSTOMERID");

      expect(lastPage).to.be.true;
      expect(resultId).to.not.exist;
      expect(values).to.have.lengthOf(customerArray.length);

      for (const [i, value] of values.entries()) {
        // @ts-expect-error TS2532
        expect(value.externalID).to.equal(customerArray[i].CUSTOMERID);
        // @ts-expect-error TS2532
        expect(value.isDeleted).to.equal(customerArray[i].STATUS !== "active");
        // @ts-expect-error TS2532
        expect(value.name).to.equal(customerArray[i].NAME);
      }
    });

    it("should indicate when there are more pages", () => {
      const { convertDimensionToCenterFormat } = new IntacctERPConnectorV2(connectorInfo as any);
      // @ts-expect-error this needs to be looked at
      const customersFromIntacct: IDimensionResponseFromIntacct<ICustomer> =
        intacctResponses.dimensions.customerPage;

      const {
        lastPage,
        paginationMeta: { resultId },
      } = convertDimensionToCenterFormat(customersFromIntacct, "CUSTOMERID");

      expect(lastPage).to.be.false;
      expect(resultId).to.equal("use-to-get-more");
    });

    it("should prepend the dimension ID to the name if prependID is passed as true", () => {
      const connector = new IntacctERPConnectorV2(connectorInfo as any);
      // @ts-expect-error this needs to be looked at
      const customersFromIntacct: IDimensionResponseFromIntacct<ICustomer> =
        intacctResponses.dimensions.customer;

      const customerMap = customersFromIntacct.data.reduce<Record<string, ICustomer>>(
        (map, customer) => {
          map[customer.CUSTOMERID] = customer;
          return map;
        },
        {},
      );

      const { values } = connector.convertDimensionToCenterFormat(
        customersFromIntacct,
        "CUSTOMERID",
        true,
      );

      // If, for some, the values here were ever an empty array this test would pass without hitting
      // any expects, making it a useless test. Make sure we always have values for this test.
      expect(
        values.length,
        "this test cannot proceed without a list of values to iterate over",
      ).to.be.greaterThan(0);

      for (const { name, externalID } of values) {
        // @ts-expect-error TS2339
        const { CUSTOMERID, NAME } = customerMap[externalID];

        expect(CUSTOMERID).to.exist;
        expect(NAME).to.exist;
        expect(name).to.equal(Connector.prependID(CUSTOMERID, NAME));
      }
    });

    it.skip("should throw an assertion error if it doesn't get a dimension list from Intacct.", () => {
      const connector = new IntacctERPConnectorV2(connectorInfo);
      const somethingAintRight = { data: ["eggs", "cheese", "bread"] };

      expect(
        // @ts-expect-error TS2345
        connector.convertDimensionToCenterFormat.bind(somethingAintRight, "CUSTOMERID"),
      ).to.throw(AssertionError);
    });
  });

  describe("getAuthForm()", () => {
    it("should always return a valid form", () => {
      const expectedFields = [
        { label: "Company ID", propertyName: "companyID" },
        { label: "User ID", propertyName: "userID" },
        { label: "Location ID", propertyName: "locationID" },
        { label: "Password", propertyName: "password" },
      ];

      const connector = new IntacctERPConnectorV2(connectorInfo);
      const form = connector.getAuthForm();
      expect(form).to.exist;

      expect(form.fields.length).to.equal(expectedFields.length);
      expectedFields.forEach((expectedField) => {
        const match = _.find(form.fields, (field: Record<string, unknown>) => {
          return field.propertyName === expectedField.propertyName;
        });
        expect(match).to.exist;
        expect(match?.label).to.equal(expectedField.label);
      });
    });
  });

  describe("createJournalEntryHeader()", () => {
    const externalID = "ABC123";
    const postingDate = new Date().toISOString();

    it("should fail when externalID is not provided", () => {
      try {
        const journalEntry = IntacctERPConnectorV2.createJournalEntryHeader({
          // @ts-expect-error TS2345
          externalID: null,
          postingDate,
        });
        expect(journalEntry).to.not.exist;
      } catch (err) {
        expect(err).to.exist;
        // @ts-expect-error TS18046
        expect(err.message).to.equal("Missing externalID.");
      }
    });

    it("should fail when postingDate is not provided", () => {
      try {
        const journalEntry = IntacctERPConnectorV2.createJournalEntryHeader({
          externalID,
          // @ts-expect-error TS2345
          postingDate: null,
        });
        expect(journalEntry).to.not.exist;
      } catch (err) {
        expect(err).to.exist;
        // @ts-expect-error TS18046
        expect(err.message).to.equal("Missing postingDate.");
      }
    });

    it("should return a JournalEntryCreate object when all params are provided", () => {
      const postingDateInCentralTime = "2023-02-28T17:43:00";

      const journalEntry = IntacctERPConnectorV2.createJournalEntryHeader({
        externalID,
        postingDate: postingDateInCentralTime,
      });
      expect(journalEntry).to.exist;
      expect(journalEntry.journalSymbol).to.equal("GJ", "Incorrect journal symbol");
      expect(journalEntry.referenceNumber).to.equal(externalID, "Incorrect reference number");
      expect(journalEntry.postingDate.toISOString()).to.equal(
        new Date(postingDateInCentralTime).toISOString(),
        "Incorrect posting date",
      );
      expect(journalEntry.description).to.equal("Centercard Expenses");
      expect(journalEntry.action).to.equal("Draft");
    });

    it("should return a JournalEntryCreate object with state Posted", function () {
      const postingDateInCentralTime = "2023-02-28T17:43:00";

      const journalEntry = IntacctERPConnectorV2.createJournalEntryHeader({
        externalID,
        postingDate: postingDateInCentralTime,
        approved: true,
      });

      expect(journalEntry).to.exist;
      expect(journalEntry.journalSymbol).to.equal("GJ", "Incorrect journal symbol");
      expect(journalEntry.referenceNumber).to.equal(externalID, "Incorrect reference number");
      expect(journalEntry.postingDate.toISOString()).to.equal(
        new Date(postingDateInCentralTime).toISOString(),
        "Incorrect posting date",
      );
      expect(journalEntry.description).to.equal("Centercard Expenses");
      expect(journalEntry.action).to.equal("Posted");
    });
  });

  describe("translateIntacctDimensionType()", () => {
    it("should return the correct value", () => {
      const valuesMap = {
        CUSTOMERS: "CUSTOMER",
        PROJECTS: "PROJECT",
        VENDORS: "VENDOR",
        CLASSES: "CLASS",
        LOCATIONS: "LOCATION",
        ENTITY: "LOCATIONENTITY",
      };

      const keys = Object.keys(valuesMap);
      keys.forEach((key) => {
        const dimension = IntacctERPConnectorV2.translateIntacctDimensionType(key);
        expect(dimension.name).to.equal(valuesMap[key]);
      });

      const dimension =
        IntacctERPConnectorV2.translateIntacctDimensionType("Custom_Dimension_Name");
      expect(dimension.name).to.equal("CUSTOM_DIMENSION_NAME");
    });
  });

  describe("updateJournalEntryForBusinessExpense()", () => {
    const change = { data: changeList[0] };
    const externalID = "ABC123";
    const postingDate = new Date().toISOString();

    it("should fail when journalEntry is not provided", () => {
      try {
        const journalEntry = IntacctERPConnectorV2.updateJournalEntryForBusinessExpense(
          // @ts-expect-error TS2345
          null,
          change,
          [],
        );
        expect(journalEntry).to.not.exist;
      } catch (err) {
        expect(err).to.exist;
        // @ts-expect-error TS18046
        expect(err.message).to.equal("Missing journalEntry.", "Incorrect error message");
      }
    });

    it("should fail when postingDate is not provided", () => {
      try {
        let journalEntry = IntacctERPConnectorV2.createJournalEntryHeader({
          externalID,
          postingDate,
        });
        journalEntry = IntacctERPConnectorV2.updateJournalEntryForBusinessExpense(
          journalEntry,
          // @ts-expect-error TS2345
          null,
          [],
        );
        expect(journalEntry).to.not.exist;
      } catch (err) {
        expect(err).to.exist;
        // @ts-expect-error TS18046
        expect(err.message).to.equal("Missing change.", "Incorrect error message");
      }
    });

    it("should return a journal entry with a debit and credit line", () => {
      let journalEntry = IntacctERPConnectorV2.createJournalEntryHeader({
        externalID,
        postingDate,
      });
      expect(journalEntry.lines.length).to.equal(0, "Incorrect number of lines");

      journalEntry = IntacctERPConnectorV2.updateJournalEntryForBusinessExpense(
        journalEntry,
        change as unknown as IChange,
        [],
      );
      expect(journalEntry).to.exist;
      expect(journalEntry.lines.length).to.equal(
        2,
        "Incorrect number of lines after change applied",
      );

      //TODO: Add logic to ensure the debits and credits are correct.
    });
  });

  describe("updateJournalEntryForPersonalExpense()", () => {
    const change = { data: changeList[0] };
    const externalID = "ABC123";
    const postingDate = new Date().toISOString();

    it("should fail when journalEntry is not provided", () => {
      try {
        const journalEntry = IntacctERPConnectorV2.updateJournalEntryForPersonalExpense(
          // @ts-expect-error TS2345
          null,
          change,
          [],
        );
        expect(journalEntry).to.not.exist;
      } catch (err) {
        expect(err).to.exist;
        // @ts-expect-error TS18046
        expect(err.message).to.equal("Missing journalEntry.", "Incorrect error message");
      }
    });

    it("should fail when postingDate is not provided", () => {
      try {
        let journalEntry = IntacctERPConnectorV2.createJournalEntryHeader({
          externalID,
          postingDate,
        });
        journalEntry = IntacctERPConnectorV2.updateJournalEntryForPersonalExpense(
          journalEntry,
          // @ts-expect-error TS2345
          null,
          [],
        );
        expect(journalEntry).to.not.exist;
      } catch (err) {
        expect(err).to.exist;
        // @ts-expect-error TS18046
        expect(err.message).to.equal("Missing change.", "Incorrect error message");
      }
    });

    it("should return a journal entry with a debit and credit line", () => {
      let journalEntry = IntacctERPConnectorV2.createJournalEntryHeader({
        externalID,
        postingDate,
      });
      expect(journalEntry.lines.length).to.equal(0, "Incorrect number of lines");

      journalEntry = IntacctERPConnectorV2.updateJournalEntryForPersonalExpense(
        journalEntry,
        change as unknown as IChange,
        [],
      );
      expect(journalEntry).to.exist;
      expect(journalEntry.lines.length).to.equal(
        2,
        "Incorrect number of lines after change applied",
      );

      //TODO: Add logic to ensure the debits and credits are correct.
    });
  });

  describe("updateJournalEntryForReimbursibleExpense()", () => {
    const change = { data: changeList[0] };
    const externalID = "ABC123";
    const postingDate = new Date().toISOString();

    it("should fail when journalEntry is not provided", () => {
      try {
        const journalEntry = IntacctERPConnectorV2.updateJournalEntryForReimbursibleExpense(
          // @ts-expect-error TS2345
          null,
          change,
          [],
        );
        expect(journalEntry).to.not.exist;
      } catch (err) {
        expect(err).to.exist;
        // @ts-expect-error TS18046
        expect(err.message).to.equal("Missing journalEntry.", "Incorrect error message");
      }
    });

    it("should fail when postingDate is not provided", () => {
      try {
        let journalEntry = IntacctERPConnectorV2.createJournalEntryHeader({
          externalID,
          postingDate,
        });
        journalEntry = IntacctERPConnectorV2.updateJournalEntryForReimbursibleExpense(
          journalEntry,
          // @ts-expect-error TS2345
          null,
          [],
        );
        expect(journalEntry).to.not.exist;
      } catch (err) {
        expect(err).to.exist;
        // @ts-expect-error TS18046
        expect(err.message).to.equal("Missing change.", "Incorrect error message");
      }
    });

    it("should return a journal entry with a debit and credit line", () => {
      let journalEntry = IntacctERPConnectorV2.createJournalEntryHeader({
        externalID,
        postingDate,
      });
      expect(journalEntry.lines.length).to.equal(0, "Incorrect number of lines");

      journalEntry = IntacctERPConnectorV2.updateJournalEntryForReimbursibleExpense(
        journalEntry,
        change as unknown as IChange,
        [],
      );
      expect(journalEntry).to.exist;
      expect(journalEntry.lines.length).to.equal(
        2,
        "Incorrect number of lines after change applied",
      );

      //TODO: Add logic to ensure the debits and credits are correct.
    });
  });

  describe("syncERPDimension()", () => {
    let connector: IntacctERPConnectorV2,
      projectSourceType: ISourceType,
      locationSourceType: ISourceType;

    let syncedSourceTypes: ISourceType[] = [];

    let syncedOrgId = "";

    // @ts-expect-error TS2322
    let areCredentialsValid: boolean = null;

    beforeEach(() => {
      // reset value before each test
      syncedSourceTypes = [];
      syncedOrgId = "";
      // @ts-expect-error TS2322
      areCredentialsValid = null;

      projectSourceType = {
        dateTime: Date.now().toString(),
        description: "some mock sample source type",
        label: "Projects",
        sourceType: "projects",
        synced: false,
        syncEnabled: true,
      };
      locationSourceType = {
        dateTime: Date.now().toString(),
        description: "some mock sample source type",
        label: "Locations",
        sourceType: "locations",
        synced: false,
        syncEnabled: true,
      };

      connector = new IntacctERPConnectorV2(connectorInfo);

      vi.spyOn(connector, "getSourceTypes").mockImplementation(() => {
        return Promise.resolve([_.cloneDeep(projectSourceType), _.cloneDeep(locationSourceType)]);
      });

      vi.spyOn(connector, "saveConnectorInstanceSourceTypes").mockImplementation(
        (orgID, sourceTypes) => {
          syncedOrgId = orgID;
          syncedSourceTypes = sourceTypes;
          areCredentialsValid = Connector.areCredentialsValid(sourceTypes);

          return Promise.resolve();
        },
      );

      return () => {
        vi.restoreAllMocks();
      };
    });

    it("should save a correct auth error", async () => {
      vi.spyOn(IntacctClient, "getClient").mockImplementation(() => {
        throw new AuthError();
      });

      try {
        await connector.syncERPDimension({ dimension: projectSourceType.sourceType, ctx });
      } catch (err) {
        expect(err).to.exist;
        // @ts-expect-error TS18046
        expect(err.status).to.equal(401);
        // @ts-expect-error TS18046
        expect(err.message).to.equal("Unauthorized. Invalid ERP credentials.");
      }

      expect(syncedOrgId).to.equal("MOCK_ORG");
      expect(syncedSourceTypes.length).to.equal(2);
      // @ts-expect-error TS2532
      expect(syncedSourceTypes[0].syncEnabled).to.equal(true);
      // @ts-expect-error TS2532
      expect(syncedSourceTypes[0].errorType).to.equal(ERR_TYPE.CredentialError);
      // @ts-expect-error TS2532
      expect(syncedSourceTypes[0].error).to.equal(
        "We have encountered an issue connecting to Sage Intacct. Please check that the credentials configured are still valid. Contact your Account Manager for additional informations on how to resolve this issue.",
      );
      // @ts-expect-error TS2532
      expect(syncedSourceTypes[1].syncEnabled).to.equal(true);
      // @ts-expect-error TS2532
      expect(syncedSourceTypes[1].errorType).to.equal(ERR_TYPE.CredentialError);
      // @ts-expect-error TS2532
      expect(syncedSourceTypes[1].error).to.equal(
        "We have encountered an issue connecting to Sage Intacct. Please check that the credentials configured are still valid. Contact your Account Manager for additional informations on how to resolve this issue.",
      );
      expect(areCredentialsValid).to.equal(false);
    });

    it("should save a correct permission error", async () => {
      vi.spyOn(IntacctClient, "getClient").mockImplementation(() => {
        const client = new FakeIntacctClient();
        // @ts-expect-error TS2345
        vi.spyOn(client, "callAPI").mockImplementation(() => {
          throw new PermissionError();
        });
        return Promise.resolve(client);
      });

      try {
        await connector.syncERPDimension({ dimension: projectSourceType.sourceType, ctx });
      } catch (err) {
        expect(err).to.exist;
        // @ts-expect-error TS18046
        expect(err.status).to.equal(403);
        // @ts-expect-error TS18046
        expect(err.message).to.equal("ERP Dimension Permission Exception.");
      }

      expect(syncedOrgId).to.equal("MOCK_ORG");
      expect(syncedSourceTypes.length).to.equal(2);
      // @ts-expect-error TS2532
      expect(syncedSourceTypes[0].syncEnabled).to.equal(false);
      // @ts-expect-error TS2532
      expect(syncedSourceTypes[0].errorType).to.equal(ERR_TYPE.PermissionError);
      // @ts-expect-error TS2532
      expect(syncedSourceTypes[0].error).to.equal(
        "We have encountered an issue connecting to Sage Intacct. Please check that the credentials configured have permissions to sync this data. Contact your Account Manager for additional informations on how to resolve this issue.",
      );
      // @ts-expect-error TS2532
      expect(syncedSourceTypes[1].syncEnabled).to.equal(true);
      // @ts-expect-error TS2532
      expect(!!syncedSourceTypes[1].errorType).to.equal(false);
      // @ts-expect-error TS2532
      expect(!!syncedSourceTypes[1].error).to.equal(false);
      expect(areCredentialsValid).to.equal(true);
    });

    it("should save a correct server error", async () => {
      vi.spyOn(IntacctClient, "getClient").mockImplementation(() => {
        const client = new FakeIntacctClient();
        // @ts-expect-error TS2345
        vi.spyOn(client, "callAPI").mockImplementation(() => {
          throw new Error("Some server error");
        });
        return Promise.resolve(client);
      });

      try {
        await connector.syncERPDimension({ dimension: projectSourceType.sourceType, ctx });
      } catch (err) {
        expect(err).to.exist;
        // @ts-expect-error TS18046
        expect(err.message).to.equal("Some server error");
      }

      expect(syncedOrgId).to.equal("MOCK_ORG");
      expect(syncedSourceTypes.length).to.equal(2);
      // @ts-expect-error TS2532
      expect(syncedSourceTypes[0].syncEnabled).to.equal(true);
      // @ts-expect-error TS2532
      expect(syncedSourceTypes[0].errorType).to.equal(ERR_TYPE.ServerError);
      // @ts-expect-error TS2532
      expect(syncedSourceTypes[0].error).to.equal(
        "We have encountered a technical issue in our backend systems. This error has been reported to our development teams and will be resolved as soon as possible.",
      );
      // @ts-expect-error TS2532
      expect(syncedSourceTypes[1].syncEnabled).to.equal(true);
      // @ts-expect-error TS2532
      expect(!!syncedSourceTypes[1].errorType).to.equal(false);
      // @ts-expect-error TS2532
      expect(!!syncedSourceTypes[1].error).to.equal(false);
      expect(areCredentialsValid).to.equal(true);
    });
  });

  describe("getDebitMemo()", () => {
    it("should return custom value", () => {
      const change = {
        target: "ERP",
        entityType: "vendorBill",
        data: {
          debitMemo: "custom memo value",
          merchantName: "Bob's Burgers",
          spender: {
            name: "Emilia Clarke",
            firstName: "Emilia",
            lastName: "Clarke",
          },
          businessPurpose: "Making stuff work",
        },
      } as IChange;
      const debitMemo = IntacctERPConnectorV2.getDebitMemo(change);
      expect(debitMemo).to.equal(change.data.debitMemo);
    });
    it("should return default value", () => {
      const change = {
        target: "ERP",
        entityType: "vendorBill",
        data: {
          merchantName: "Bob's Burgers",
          spender: {
            name: "Emilia Clarke",
            firstName: "Emilia",
            lastName: "Clarke",
          },
          businessPurpose: "Making stuff work",
        },
      } as IChange;
      const debitMemo = IntacctERPConnectorV2.getDebitMemo(change);
      const { firstName, lastName } = change.data.spender;
      const { businessPurpose, merchantName } = change.data;
      const defaultValue = `${firstName} ${lastName} - ${merchantName} - ${businessPurpose}`;
      expect(debitMemo).to.equal(defaultValue);
    });
  });

  describe("getCreditMemo()", () => {
    it("should return custom value", () => {
      const change = {
        target: "ERP",
        entityType: "vendorBill",
        data: {
          creditMemo: "custom memo value",
          merchantName: "Bob's Burgers",
          spender: {
            name: "Emilia Clarke",
            firstName: "Emilia",
            lastName: "Clarke",
          },
          businessPurpose: "Making stuff work",
        },
      } as IChange;
      const creditMemo = IntacctERPConnectorV2.getCreditMemo(change);
      expect(creditMemo).to.equal(change.data.creditMemo);
    });
    it("should return default value", () => {
      const change = {
        target: "ERP",
        entityType: "vendorBill",
        data: {
          merchantName: "Bob's Burgers",
          spender: {
            name: "Emilia Clarke",
            firstName: "Emilia",
            lastName: "Clarke",
          },
          businessPurpose: "Making stuff work",
        },
      } as IChange;
      const creditMemo = IntacctERPConnectorV2.getCreditMemo(change);
      const defaultValue = "CenterCard Expenses";
      expect(creditMemo).to.equal(defaultValue);
    });
  });

  describe(
    "getAccounts()",
    {
      // @TODO activate test after completing CV3-17521
      todo: true,
    },
    () => {
      let connector: IntacctERPConnectorV2;

      let syncedOrgId;

      let syncedSourceTypes;

      const sourceType = {
        dateTime: Date.now().toString(),
        description: "some mock sample source type",
        label: "Expense Types",
        sourceType: "expensetypes",
        synced: false,
        syncEnabled: true,
      };

      beforeEach(() => {
        connector = new IntacctERPConnectorV2(connectorInfo);

        vi.spyOn(connector, "getSourceTypes").mockImplementation(() => {
          return Promise.resolve([_.cloneDeep(sourceType)]);
        });

        vi.spyOn(connector, "saveConnectorInstanceSourceTypes").mockImplementation(
          (orgID, sourceTypes) => {
            syncedOrgId = orgID;
            syncedSourceTypes = sourceTypes;

            return Promise.resolve();
          },
        );

        return () => {
          vi.restoreAllMocks();
        };
      });

      it("should save a correct auth error for expense types fetcher", async () => {
        vi.spyOn(IntacctClient, "getClient").mockImplementation(() => {
          throw new AuthError();
        });

        try {
          await connector.getAccounts(ctx);
        } catch (err) {
          expect(err).to.exist;
          // @ts-expect-error TS18046
          expect(err.status).to.equal(401);
          // @ts-expect-error TS18046
          expect(err.message).to.equal("Unauthorized. Invalid ERP credentials.");
        }

        expect(syncedOrgId).to.equal("MOCK_ORG");
        expect(syncedSourceTypes.length).to.equal(1);
        expect(syncedSourceTypes[0].syncEnabled).to.equal(true);
        expect(syncedSourceTypes[0].errorType).to.equal(ERR_TYPE.CredentialError);
        expect(syncedSourceTypes[0].error).to.equal(
          "We have encountered an issue connecting to Sage Intacct. Please check that the credentials configured are still valid. Contact your Account Manager for additional informations on how to resolve this issue.",
        );
      });

      it("should save a correct permission error for expense types fetcher", async () => {
        vi.spyOn(IntacctClient, "getClient").mockImplementation(() => {
          const client = new FakeIntacctClient();
          // @ts-expect-error TS2345
          vi.spyOn(client, "callAPI", () => {
            throw new PermissionError();
          });
          return Promise.resolve(client);
        });

        try {
          await connector.getAccounts(ctx);
        } catch (err) {
          expect(err).to.exist;
          // @ts-expect-error TS18046
          expect(err.status).to.equal(403);
          // @ts-expect-error TS18046
          expect(err.message).to.equal("ERP Dimension Permission Exception.");
        }

        expect(syncedOrgId).to.equal("MOCK_ORG");
        expect(syncedSourceTypes.length).to.equal(1);
        expect(syncedSourceTypes[0].syncEnabled).to.equal(false);
        expect(syncedSourceTypes[0].errorType).to.equal(ERR_TYPE.PermissionError);
        expect(syncedSourceTypes[0].error).to.equal(
          "We have encountered an issue connecting to Sage Intacct. Please check that the credentials configured have permissions to sync this data. Contact your Account Manager for additional informations on how to resolve this issue.",
        );
      });

      it("should save a correct server error for expense types fetcher", async () => {
        vi.spyOn(IntacctClient, "getClient").mockImplementation(() => {
          const client = new FakeIntacctClient();
          // @ts-expect-error TS2345
          vi.spyOn(client, "callAPI").mockImplementation(() => {
            throw new Error("Some server error");
          });
          return Promise.resolve(client);
        });

        try {
          await connector.getAccounts(ctx);
        } catch (err) {
          expect(err).to.exist;
          // @ts-expect-error TS18046
          expect(err.message).to.equal("Some server error");
        }

        expect(syncedOrgId).to.equal("MOCK_ORG");
        expect(syncedSourceTypes.length).to.equal(1);
        expect(syncedSourceTypes[0].syncEnabled).to.equal(true);
        expect(syncedSourceTypes[0].errorType).to.equal(ERR_TYPE.ServerError);
        expect(syncedSourceTypes[0].error).to.equal(
          "We have encountered a technical issue in our backend systems. This error has been reported to our development teams and will be resolved as soon as possible.",
        );
      });
    },
  );

  describe(
    "getCostCenters()",
    {
      // @TODO activate test after completing CV3-17521
      todo: true,
    },
    () => {
      let connector: IntacctERPConnectorV2;

      let syncedOrgId;

      let syncedSourceTypes;

      const sourceType = {
        dateTime: Date.now().toString(),
        description: "some mock sample source type",
        label: "Cost Centers",
        sourceType: "costcenters",
        synced: false,
        syncEnabled: true,
      };

      beforeEach(() => {
        connector = new IntacctERPConnectorV2(connectorInfo);

        vi.spyOn(connector, "getSourceTypes").mockImplementation(() => {
          return Promise.resolve([_.cloneDeep(sourceType)]);
        });

        vi.spyOn(connector, "saveConnectorInstanceSourceTypes").mockImplementation(
          (orgID, sourceTypes) => {
            syncedOrgId = orgID;
            syncedSourceTypes = sourceTypes;

            return Promise.resolve();
          },
        );

        return () => {
          vi.restoreAllMocks();
        };
      });

      it("should save a correct auth error for cost centers fetcher", async () => {
        vi.spyOn(IntacctClient, "getClient").mockImplementation(() => {
          throw new AuthError();
        });

        try {
          await connector.getCostCenters(ctx);
        } catch (err) {
          expect(err).to.exist;
          // @ts-expect-error TS18046
          expect(err.status).to.equal(401);
          // @ts-expect-error TS18046
          expect(err.message).to.equal("Unauthorized. Invalid ERP credentials.");
        }

        expect(syncedOrgId).to.equal("MOCK_ORG");
        expect(syncedSourceTypes.length).to.equal(1);
        expect(syncedSourceTypes[0].syncEnabled).to.equal(true);
        expect(syncedSourceTypes[0].errorType).to.equal(ERR_TYPE.CredentialError);
        expect(syncedSourceTypes[0].error).to.equal(
          "We have encountered an issue connecting to Sage Intacct. Please check that the credentials configured are still valid. Contact your Account Manager for additional informations on how to resolve this issue.",
        );
      });

      it("should save a correct permission error for cost centers fetcher", async () => {
        vi.spyOn(IntacctClient, "getClient").mockImplementation(() => {
          const client = new FakeIntacctClient();
          // @ts-expect-error TS2345
          vi.spyOn(client, "callAPI").mockImplementation(() => {
            throw new PermissionError();
          });
          return Promise.resolve(client);
        });

        try {
          await connector.getCostCenters(ctx);
        } catch (err) {
          expect(err).to.exist;
          // @ts-expect-error TS18046
          expect(err.status).to.equal(403);
          // @ts-expect-error TS18046
          expect(err.message).to.equal("ERP Dimension Permission Exception.");
        }

        expect(syncedOrgId).to.equal("MOCK_ORG");
        expect(syncedSourceTypes.length).to.equal(1);
        expect(syncedSourceTypes[0].syncEnabled).to.equal(false);
        expect(syncedSourceTypes[0].errorType).to.equal(ERR_TYPE.PermissionError);
        expect(syncedSourceTypes[0].error).to.equal(
          "We have encountered an issue connecting to Sage Intacct. Please check that the credentials configured have permissions to sync this data. Contact your Account Manager for additional informations on how to resolve this issue.",
        );
      });

      it("should save a correct server error for cost centers fetcher", async () => {
        vi.spyOn(IntacctClient, "getClient").mockImplementation(() => {
          const client = new FakeIntacctClient();
          // @ts-expect-error TS2345
          vi.spyOn(client, "callAPI").mockImplementation(() => {
            throw new Error("Some server error");
          });
          return Promise.resolve(client);
        });

        try {
          await connector.getCostCenters(ctx);
        } catch (err) {
          expect(err).to.exist;
          // @ts-expect-error TS18046
          expect(err.message).to.equal("Some server error");
        }

        expect(syncedOrgId).to.equal("MOCK_ORG");
        expect(syncedSourceTypes.length).to.equal(1);
        expect(syncedSourceTypes[0].syncEnabled).to.equal(true);
        expect(syncedSourceTypes[0].errorType).to.equal(ERR_TYPE.ServerError);
        expect(syncedSourceTypes[0].error).to.equal(
          "We have encountered a technical issue in our backend systems. This error has been reported to our development teams and will be resolved as soon as possible.",
        );
      });
    },
  );
});
