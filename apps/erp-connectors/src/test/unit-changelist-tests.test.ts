import _ from "lodash";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { IExpenseForExport } from "@core/center-sdk";
import { Time, Utils } from "@core/common";
import { getDBClient } from "@core/dynamodb";
import { Expect, LocalDynamoDBHelper, Mocks } from "@core/test-utils";

import { API } from "../lib/api";
import { ChangeList, type IChange, type IChangeSet } from "../lib/changelist/ChangeList";
import { ExportSettings } from "../lib/connectors/base/ExportSettings";
import type { IConnectorInfo } from "../lib/connectors/base/IConnectorInfo";
import type {
  IAllExportSettings,
  IExportSettings,
} from "../lib/connectors/base/IImportExportSettings";
import type { ISourceType } from "../lib/connectors/base/ISourceType";
import MockAPI from "./helpers/MockAPI";
import MockSecretsManager from "./helpers/MockSecretsManager";
import { LambdaServices, MockServiceRequest } from "./helpers/MockServiceRequest";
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
ctx.user.hasToggle = (/* toggle: string */): boolean => true;

vi.stubEnv("CID_CONFIG_BUCKET", "MockConfigBucket");
vi.stubEnv("TSID_ENVIRONMENT", ctx.env);

const spender = _.cloneDeep(ctx.user);
spender.ID = "MOCK_USER_ID";
spender.loginID = "test@unit-test.domain";
spender.firstName = "Unit";
spender.lastName = "Test";
ctx.user = spender;

//Inject dependencies into the Lambda and API classes.
const api = new API(ctx.params);

const addConnector = async (localCtx, connector: IConnectorInfo) => {
  await getDBClient(localCtx).write({
    tableName: "Connectors",
    itemToPut: connector,
  });
};

const setup = async () => {
  await dynamoHelper.TearDownThenSetup(ctx, ...tableSchemas);

  MockAPI.clear();

  await Promise.all([
    addConnector(ctx, QuickBooksConnectorInfo as IConnectorInfo),
    addConnector(ctx, NetSuiteConnectorInfo as unknown as IConnectorInfo),
  ]);
};

type IExpenseType = {
  ID: string;
  externalID: string;
  glCode: {
    ID: string;
    code: string;
    name: string;
  };
  glCodeID: string;
  group: {
    ID: string;
    name: string;
  };
  isDeleted: boolean;
  name: string;
  parentID: string;
  children?: IExpenseType[];

  mccs?: string[];
};

type IGeneralLedgerAccount = {
  code: string;
  name: string;
  ID?: string;
  connectorID?: string;
  connectorTypeCode?: string;
  externalID?: string;
  isDeleted?: boolean;
  orgID?: string;
};

const expenseMock: Partial<IExpenseForExport> = {
  ID: "e8837eb0-f619-4d7c-b5c6-74544e5f7986",
  userID: "5fd3aa699adce7006add6252",
  isTransactionSettled: true,
  dateTime: "2022-05-10T22:11:22.000Z",
  postedDateTime: "2022-05-10T22:11:22.000Z",
  costCenterID: "e5b5fb06-c1f6-4de5-9aa5-f0ffeb6d9d02",
  expenseTypeID: "b7f88854-8178-456d-a650-906d9ed78464",
  amount: 2,
  status: "unsubmitted",
  currencyCode: "USD",
  isASplit: false,
  splits: [],
};

const journalEntryMock = {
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
      exportType: "journalEntry",
      form: {
        ID: 111,
        name: "test",
      },
    },
    personalExpenses: {
      accountToCredit: {
        externalID: "foo",
        name: "Foo Account",
        extraProp: "shouldn't be in config",
      },
      exportType: "journalEntry",
      form: {
        ID: 222,
        name: "test",
      },
    },
    reimbursableExpenses: {
      accountToCredit: {
        externalID: "foo",
        name: "Foo Account",
        extraProp: "shouldn't be in config",
      },
      exportType: "journalEntry",
      form: {
        ID: 333,
        name: "test",
      },
    },
  },
};

const vendorBillMock = {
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
      exportType: "journalEntry",
      form: {
        ID: 111,
        name: "test",
      },
    },
    personalExpenses: {
      accountToCredit: {
        externalID: "foo",
        name: "Foo Account",
        extraProp: "shouldn't be in config",
      },
      exportType: "journalEntry",
      form: {
        ID: 222,
        name: "test",
      },
    },
    reimbursableExpenses: {
      accountToCredit: {
        externalID: "foo",
        name: "Foo Account",
        extraProp: "shouldn't be in config",
      },
      exportType: "journalEntry",
      form: {
        ID: 333,
        name: "test",
      },
    },
  },
};

const allAccounts = [
  { ID: Utils.newID(), name: "Airfare", externalID: "airfare" },
  { ID: Utils.newID(), name: "Business Meals", externalID: "businessMeals" },
  { ID: Utils.newID(), name: "Lodging", externalID: "lodging" },
  { ID: Utils.newID(), name: "Business Expenses", externalID: "business" },
  { ID: Utils.newID(), name: "Personal Expenses", externalID: "personal" },
  { ID: Utils.newID(), name: "Reimbursable Expenses", externalID: "reimbursable" },
];

const allCostCenters = [];

const allExpenseTypes = [
  // @ts-expect-error TS2532
  { ID: "airfare", name: "Airfare", glCodeID: allAccounts[0].ID },
  // @ts-expect-error TS2532
  { ID: "businessMeals", name: "Business Meals", glCodeID: allAccounts[1].ID },
  // @ts-expect-error TS2532
  { ID: "lodging", name: "Lodging", glCodeID: allAccounts[2].ID },
  { ID: "unmapped", name: "Unmapped Expense Type" },
];

const netsuiteLocationID = "e8485c80-e338-4fcb-9a27-e7d6013bb82c";
const netsuiteProjectID = "5826d288-7266-4dae-9b70-ac4d10a5c08b";
const intacctLocationID = "e3b90968-ec26-4692-a20a-d5a6823eeae8";

const allFields = [
  {
    ID: netsuiteLocationID,
    name: "Locations",
    creatorID: "JOBS_SERVICE",
    description: "Locations from Oracle NetSuite",
    createdDateTime: "2021-12-16T22:10:59.509Z",
    updatedDateTime: "2021-12-16T22:10:59.509Z",
    importedDateTime: null,
    isDeleted: false,
    uiType: "input-dropdown-list-search",
    isUserDefined: true,
    property: `customFields.locations_${netsuiteLocationID}`,
    canBeUsedOn: [],
    useMultiSetMap: false,
    connectorTypeCode: "netsuite",
    connectorDimension: "locations",
  },
  {
    ID: intacctLocationID,
    name: "Locations",
    creatorID: "JOBS_SERVICE",
    description: "Locations from Sage Intacct",
    createdDateTime: "2021-12-16T22:10:59.509Z",
    updatedDateTime: "2021-12-16T22:10:59.509Z",
    importedDateTime: null,
    isDeleted: false,
    uiType: "input-dropdown-list-search",
    isUserDefined: true,
    property: `customFields.locations_${intacctLocationID}`,
    canBeUsedOn: [],
    useMultiSetMap: false,
    connectorTypeCode: "intacct",
    connectorDimension: "locations",
  },
  {
    ID: netsuiteProjectID,
    name: "Projects",
    creatorID: "JOBS_SERVICE",
    description: "Projects from Oracle NetSuite",
    createdDateTime: "2021-12-16T22:10:59.509Z",
    updatedDateTime: "2021-12-16T22:10:59.509Z",
    importedDateTime: null,
    isDeleted: false,
    uiType: "input-dropdown-list-search",
    isUserDefined: false,
    property: `customFields.projects_${netsuiteProjectID}`,
    canBeUsedOn: [],
    useMultiSetMap: false,
    connectorTypeCode: "netsuite",
    connectorDimension: "projects",
  },
];

const allFieldValues = [
  {
    ID: "527988fd-5de8-46b2-801d-875188c57d20",
    name: "Bellevue, WA",
    ruleIDs: [],
    isDeleted: false,
    externalID: "2",
    fieldID: netsuiteLocationID,
    fieldProperty: `customFields.locations_${netsuiteLocationID}`,
  },
  {
    ID: "527988fd-5de8-46b2-801d-875188c57d20",
    name: "Seattle, WA",
    ruleIDs: [],
    isDeleted: false,
    externalID: "1",
    fieldID: netsuiteLocationID,
    fieldProperty: `customFields.locations_${netsuiteLocationID}`,
  },
  {
    ID: "527988fd-5de8-46b2-801d-875188c57d20",
    name: "Kirkland, WA",
    ruleIDs: [],
    isDeleted: false,
    externalID: "3",
    fieldID: netsuiteLocationID,
    fieldProperty: `customFields.locations_${netsuiteLocationID}`,
  },
  {
    ID: "527988fd-5de8-46b2-801d-875188c57d20",
    name: "Redmond, WA",
    ruleIDs: [],
    isDeleted: false,
    externalID: "4",
    fieldID: netsuiteLocationID,
    fieldProperty: `customFields.locations_${netsuiteLocationID}`,
  },
  {
    ID: "42ca361c-9d82-4a14-9f62-fc3343e801e2",
    name: "Project Nine From Outer Space",
    ruleIDs: [],
    isDeleted: false,
    externalID: "9",
    fieldID: netsuiteProjectID,
    fieldProperty: `customFields.projects_${netsuiteProjectID}`,
  },
];

const allExportSettings: IAllExportSettings<IExportSettings> = {
  businessExpenses: {
    accountToCredit: { externalID: "business", name: "Business Expenses", code: "business-code" },
    possibleExportTypes: ["expense", "journalEntry"],
    exportType: "journalEntry",
  },
  personalExpenses: {
    accountToCredit: {
      externalID: "accountsReceivable",
      name: "Accounts Receivable",
      code: "personal-code",
    },
    possibleExportTypes: ["expense", "journalEntry"],
    exportType: "expense",
  },
  reimbursableExpenses: {
    accountToCredit: {
      externalID: "reimbursable",
      name: "Reimbursable Expenses",
      code: "reimbursable-code",
    },
    possibleExportTypes: ["journalEntry", "vendorBill"],
    exportType: "journalEntry",
  },
};

function createExpense(): IExpenseForExport {
  return {
    ID: "1",
    amount: 500,
    expenseTypeID: "businessMeals",
    expenseTypeName: "Business Meals",
    isOOP: false,
    isPersonal: false,
    merchant: {
      name: "Dunkin Doughnuts",
      rawName: "Dunkin Doughnuts",
      categoryCode: "0000",
    },
    customFields: {},
    splits: [],
    status: "approved",
    areSplitsInDraft: false,
  } as unknown as IExpenseForExport;
}

function createRandomChangeSet(): IChangeSet {
  return createChangeSet("1", [
    {
      target: "ERP",
      entityType: "expense",
      data: {
        amount: 123,
        costCenter: {
          externalID: "1",
          name: "Some cost center class",
        },
        expenseAccount: {
          externalID: "2",
          name: "Some expense account",
        },
        merchantName: "Bob's Burgers",
        paymentAccount: {
          externalID: "3",
          name: "Some payment account",
        },
        postingDate: Time.normalizeDate(Time.now()),
        spender: {
          ID: "4",
          name: "Spender",
        },
        transactionDate: Time.normalizeDate(Time.now()),
      },
    } as unknown as IChange,
  ]);
}

function createSplit(amount) {
  return {
    ID: "S1",
    amount,
    expenseTypeID: "businessMeals",
    expenseTypeName: "Business Meals",
    isOOP: false,
    isPersonal: false,
    merchant: {
      name: "Dunkin Doughnuts",
    },
  };
}

function getChangeSet(changeSets, expense) {
  return _.find(changeSets, (changeSet) => {
    return changeSet.expenseID === expense.ID;
  });
}

function getExpenseAccount(expense) {
  const expenseType = _.find(allExpenseTypes, (et) => {
    return et.ID === expense.expenseTypeID;
  });
  expect(expenseType).to.exist;
  return _.find(allAccounts, (account) => {
    // @ts-expect-error TS18048
    return account.ID === expenseType.glCodeID;
  });
}

function createChangeSet(expenseID: string, changes: IChange[]): IChangeSet {
  return {
    expenseID,
    changes,
    errors: [],
  };
}

function getTotal(expenses) {
  let totalAmountInPennies = 0;
  expenses.forEach((expense) => {
    totalAmountInPennies += expense.amount;
  });
  return totalAmountInPennies;
}

function buildChangeList(postingDate: string, expenses: IExpenseForExport[], exportSettings) {
  MockServiceRequest.register(LambdaServices.Forms, "POST", "/v3.0/values/search", allFieldValues);
  const changeList = new ChangeList({
    postingDate,
    allExpenseTypes,
    allAccounts,
    allCostCenters,
    allUsers: [],
    allFields,
    allCards: [],
    exportableFields: allFields,
    exportSettings: new ExportSettings(exportSettings),
  });
  return changeList.build(expenses, ctx);
}

describe("ChangeList class", () => {
  describe("build()", () => {
    describe("with Business Expense on CenterCard", () => {
      it("should return an expense change when export setting is 'expense'", async () => {
        const settings = _.cloneDeep(allExportSettings);
        _.set(settings, "businessExpenses.exportType", "expense");

        const expense = createExpense();
        const expectedExpenseAccount = getExpenseAccount(expense);
        const expectedPaymentAccount = _.get(settings, "businessExpenses.accountToCredit");
        const expectedTotalAmount = getTotal([expense]);

        const results = await buildChangeList(Time.now(), [expense], settings);
        expect(results).toBeAChangeList(expectedTotalAmount);
        Expect.exists(results);
        const changeSet = getChangeSet(results.changeSets, expense);
        expect(changeSet).toBeAChangeSet({
          expenseID: expense.ID,
          expectedChangeCount: 1,
          expectedErrorCount: 0,
        });
        expect(changeSet.changes[0]).toBeAnExpenseChange({
          expectedAmount: expense.amount,
          expectedExpenseAccount,
          expectedPaymentAccount,
        });
      });

      it("should return a parent expense change when export setting is 'expense' and splits are incomplete", async () => {
        const settings = _.cloneDeep(allExportSettings);
        _.set(settings, "businessExpenses.exportType", "expense");

        const expense = createExpense();
        expense.status = "readyToSubmit";
        const expectedExpenseAccount = getExpenseAccount(expense);
        const expectedPaymentAccount = _.get(settings, "businessExpenses.accountToCredit");
        const expectedTotalAmount = getTotal([expense]);
        expense.splits = [createExpense(), createExpense()];

        let results = await buildChangeList(Time.now(), [expense], settings);
        expect(results).toBeAChangeList(expectedTotalAmount);
        Expect.exists(results);
        let changeSet = getChangeSet(results.changeSets, expense);
        expect(changeSet).toBeAChangeSet({
          expenseID: expense.ID,
          expectedChangeCount: 1,
          expectedErrorCount: 0,
        });
        expect(changeSet.changes[0]).toBeAnExpenseChange({
          expectedAmount: expense.amount,
          expectedExpenseAccount,
          expectedPaymentAccount,
        });

        expense.status = "submitted";
        expense.areSplitsInDraft = true;
        results = await buildChangeList(Time.now(), [expense], settings);
        expect(results).toBeAChangeList(expectedTotalAmount);
        Expect.exists(results);
        changeSet = getChangeSet(results.changeSets, expense);
        expect(changeSet).toBeAChangeSet({
          expenseID: expense.ID,
          expectedChangeCount: 1,
          expectedErrorCount: 0,
        });
        expect(changeSet.changes[0]).toBeAnExpenseChange({
          expectedAmount: expense.amount,
          expectedExpenseAccount,
          expectedPaymentAccount,
        });

        _.set(expense, "splits[0].exportInfo.status", "error");
        expense.splits[0]!.amount = 250;
        expense.splits[1]!.amount = 250;
        expense.areSplitsInDraft = false;
        results = await buildChangeList(Time.now(), [expense], settings);
        expect(results).toBeAChangeList(expectedTotalAmount);
        Expect.exists(results);
        changeSet = getChangeSet(results.changeSets, expense);
        expect(changeSet).toBeAChangeSet({
          expenseID: expense.ID,
          expectedChangeCount: 2,
          expectedErrorCount: 0,
        });
        expect(changeSet.changes[0]).toBeAnExpenseChange({
          expectedAmount: expense.splits[0]?.amount,
          expectedExpenseAccount,
          expectedPaymentAccount,
        });

        _.set(expense, "splits[0].exportInfo.status", "success");
        // @ts-expect-error TS2532
        expense.splits[0].amount = 250;
        // @ts-expect-error TS2532
        expense.splits[1].amount = 250;
        expense.areSplitsInDraft = false;
        results = await buildChangeList(Time.now(), [expense], settings);
        expect(results).toBeAChangeList(expectedTotalAmount);
        Expect.exists(results);
        changeSet = getChangeSet(results.changeSets, expense);
        expect(changeSet).toBeAChangeSet({
          expenseID: expense.ID,
          expectedChangeCount: 1,
          expectedErrorCount: 0,
        });
        expect(changeSet.changes[0]).toBeAnExpenseChange({
          expectedAmount: expense.splits[0]?.amount,
          expectedExpenseAccount,
          expectedPaymentAccount,
        });
      });

      it("should return a journal entry change when export setting is 'journalEntry'", async () => {
        const settings = _.cloneDeep(allExportSettings);
        _.set(settings, "businessExpenses.exportType", "journalEntry");

        const expense = createExpense();
        const expectedExpenseAccount = getExpenseAccount(expense);
        const expectedPaymentAccount = _.get(settings, "businessExpenses.accountToCredit");
        const expectedTotalAmount = getTotal([expense]);

        const results = await buildChangeList(Time.now(), [expense], settings);
        expect(results).toBeAChangeList(expectedTotalAmount);
        Expect.exists(results);
        const changeSet = getChangeSet(results.changeSets, expense);
        expect(changeSet).toBeAChangeSet({
          expenseID: expense.ID,
          expectedChangeCount: 1,
          expectedErrorCount: 0,
        });
        expect(changeSet.changes[0]).toBeAJournalEntryChange({
          expectedAmount: expense.amount,
          expectedExpenseAccount,
          expectedPaymentAccount,
        });
      });

      it("should return 2 journal entry changes when expense has 2 splits", async () => {
        const settings = _.cloneDeep(allExportSettings);
        _.set(settings, "businessExpenses.exportType", "journalEntry");

        const expense = createExpense();
        // @ts-expect-error TS2322
        expense.splits = [createSplit(100), createSplit(400)];

        const expectedPaymentAccount = _.get(settings, "businessExpenses.accountToCredit");
        const expectedTotalAmount = getTotal([expense]);

        const results = await buildChangeList(Time.now(), [expense], settings);
        expect(results).toBeAChangeList(expectedTotalAmount);
        Expect.exists(results);
        const changeSet = getChangeSet(results.changeSets, expense);
        expect(changeSet).toBeAChangeSet({
          expenseID: expense.ID,
          expectedChangeCount: 2,
          expectedErrorCount: 0,
        });

        for (let i = 0; i < changeSet.changes.length; i++) {
          expect(changeSet.changes[i]).toBeAJournalEntryChange({
            expectedAmount: expense.splits[i]?.amount,
            expectedExpenseAccount: getExpenseAccount(expense.splits[i]),
            expectedPaymentAccount,
          });
        }
      });

      it("should return 1 journal entry and 1 expense bill when expense includes a personal split", async () => {
        const settings = _.cloneDeep(allExportSettings);
        _.set(settings, "businessExpenses.exportType", "journalEntry");
        _.set(settings, "personalExpenses.exportType", "expense");

        const expense = createExpense();
        expense.splits = [
          // @ts-expect-error TS2322
          createSplit(400), //Legit business expense
          // @ts-expect-error TS2322
          createSplit(100), //Personal portion that spender owes the company
        ];
        // @ts-expect-error TS2532
        expense.splits[1].isPersonal = true;

        const results = await buildChangeList(Time.now(), [expense], settings);

        const expectedTotalAmount = getTotal([expense]);
        expect(results).toBeAChangeList(expectedTotalAmount);
        Expect.exists(results);
        const changeSet = getChangeSet(results.changeSets, expense);
        expect(changeSet).toBeAChangeSet({
          expenseID: expense.ID,
          expectedChangeCount: 2,
          expectedErrorCount: 0,
        });

        expect(changeSet.changes[0]).toBeAJournalEntryChange({
          expectedAmount: expense.splits[0]!.amount,
          expectedExpenseAccount: getExpenseAccount(expense.splits[0]),
          expectedPaymentAccount: _.get(settings, "businessExpenses.accountToCredit"),
        });

        expect(changeSet.changes[1]).toBeAnExpenseChange({
          expectedAmount: expense.splits[1]!.amount,
          expectedExpenseAccount: _.get(settings, "personalExpenses.accountToCredit"),
          expectedPaymentAccount: _.get(settings, "businessExpenses.accountToCredit"),
        });
      });

      it("should debit and credit the opposite accounts when amount is negative", async () => {
        const settings = _.cloneDeep(allExportSettings);
        _.set(settings, "businessExpenses.exportType", "journalEntry");

        const expense = createExpense();
        expense.amount = -500;

        const expectedExpenseAccount = getExpenseAccount(expense);
        const expectedPaymentAccount = _.get(settings, "businessExpenses.accountToCredit");
        const expectedTotalAmount = getTotal([expense]);

        const results = await buildChangeList(Time.now(), [expense], settings);
        expect(results).toBeAChangeList(expectedTotalAmount);
        Expect.exists(results);
        const changeSet = getChangeSet(results.changeSets, expense);
        expect(changeSet).toBeAChangeSet({
          expenseID: expense.ID,
          expectedChangeCount: 1,
          expectedErrorCount: 0,
        });
        expect(changeSet.changes[0]).toBeAJournalEntryChange({
          expectedAmount: -expense.amount,
          expectedExpenseAccount: expectedPaymentAccount,
          expectedPaymentAccount: expectedExpenseAccount,
        });
      });

      it("should export an expense as an expense entry when amount is negative", async () => {
        const settings = _.cloneDeep(allExportSettings);
        _.set(settings, "businessExpenses.exportType", "expense");

        const expense = createExpense();
        expense.amount = -500;

        const expectedExpenseAccount = getExpenseAccount(expense);
        const expectedPaymentAccount = _.get(settings, "businessExpenses.accountToCredit");
        const expectedTotalAmount = getTotal([expense]);

        const results = await buildChangeList(Time.now(), [expense], settings);
        expect(results).toBeAChangeList(expectedTotalAmount);
        Expect.exists(results);
        const changeSet = getChangeSet(results.changeSets, expense);
        expect(changeSet).toBeAChangeSet({
          expenseID: expense.ID,
          expectedChangeCount: 1,
          expectedErrorCount: 0,
        });
        expect(changeSet.changes[0]).toBeAnExpenseChange({
          expectedAmount: expense.amount,
          expectedExpenseAccount,
          expectedPaymentAccount,
        });
      });
    });

    describe("with Personal Expense on CenterCard", () => {
      it("should return an expense change when export setting is 'expense'", async () => {
        const settings = _.cloneDeep(allExportSettings);
        _.set(settings, "personalExpenses.exportType", "expense");

        const expense = createExpense();
        expense.isPersonal = true;
        const expectedCreditAccount = _.get(settings, "businessExpenses.accountToCredit");
        const expectedDebitAccount = _.get(settings, "personalExpenses.accountToCredit");
        const expectedTotalAmount = getTotal([expense]);

        const results = await buildChangeList(Time.now(), [expense], settings);
        expect(results).toBeAChangeList(expectedTotalAmount);
        Expect.exists(results);
        const changeSet = getChangeSet(results.changeSets, expense);
        expect(changeSet).toBeAChangeSet({
          expenseID: expense.ID,
          expectedChangeCount: 1,
          expectedErrorCount: 0,
        });
        expect(changeSet.changes[0]).toBeAnExpenseChange({
          expectedAmount: expense.amount,
          expectedExpenseAccount: expectedDebitAccount,
          expectedPaymentAccount: expectedCreditAccount,
        });
      });

      it("should return a journal entry change when export setting is 'journalEntry'", async () => {
        const settings = _.cloneDeep(allExportSettings);
        _.set(settings, "personalExpenses.exportType", "journalEntry");

        const expense = createExpense();
        expense.isPersonal = true;
        const expectedCreditAccount = _.get(settings, "businessExpenses.accountToCredit");
        const expectedDebitAccount = _.get(settings, "personalExpenses.accountToCredit");
        const expectedTotalAmount = getTotal([expense]);

        const results = await buildChangeList(Time.now(), [expense], settings);
        expect(results).toBeAChangeList(expectedTotalAmount);
        Expect.exists(results);
        const changeSet = getChangeSet(results.changeSets, expense);
        expect(changeSet).toBeAChangeSet({
          expenseID: expense.ID,
          expectedChangeCount: 1,
          expectedErrorCount: 0,
        });
        expect(changeSet.changes[0]).toBeAJournalEntryChange({
          expectedAmount: expense.amount,
          expectedExpenseAccount: expectedDebitAccount,
          expectedPaymentAccount: expectedCreditAccount,
        });
      });

      it("should fail when export setting is 'journalEntry' but expense is not approved", async () => {
        const settings = _.cloneDeep(allExportSettings);
        _.set(settings, "personalExpenses.exportType", "journalEntry");

        const expense = createExpense();
        expense.isPersonal = true;
        const expectedCreditAccount = _.get(settings, "businessExpenses.accountToCredit");
        const expectedDebitAccount = _.get(settings, "personalExpenses.accountToCredit");
        const expectedTotalAmount = getTotal([expense]);

        const results = await buildChangeList(Time.now(), [expense], settings);
        expect(results).toBeAChangeList(expectedTotalAmount);
        Expect.exists(results);
        const changeSet = getChangeSet(results.changeSets, expense);
        expect(changeSet).toBeAChangeSet({
          expenseID: expense.ID,
          expectedChangeCount: 1,
          expectedErrorCount: 0,
        });
        expect(changeSet.changes[0]).toBeAJournalEntryChange({
          expectedAmount: expense.amount,
          expectedExpenseAccount: expectedDebitAccount,
          expectedPaymentAccount: expectedCreditAccount,
        });
      });
    });

    describe("with Reimbursable Expense on Personal Card", () => {
      it("should return a journal entry change  when export setting is 'journalEntry'", async () => {
        const settings = _.cloneDeep(allExportSettings);
        _.set(settings, "reimbursableExpenses.exportType", "journalEntry");

        const expense = createExpense();
        expense.isOOP = true;
        const expectedExpenseAccount = getExpenseAccount(expense);
        const expectedPaymentAccount = _.get(settings, "reimbursableExpenses.accountToCredit");
        const expectedTotalAmount = getTotal([expense]);

        const results = await buildChangeList(Time.now(), [expense], settings);
        expect(results).toBeAChangeList(expectedTotalAmount);
        Expect.exists(results);
        const changeSet = getChangeSet(results.changeSets, expense);
        expect(changeSet).toBeAChangeSet({
          expenseID: expense.ID,
          expectedChangeCount: 1,
          expectedErrorCount: 0,
        });
        expect(changeSet.changes[0]).toBeAJournalEntryChange({
          expectedAmount: expense.amount,
          expectedExpenseAccount,
          expectedPaymentAccount,
        });
      });

      it("should return a vendor bill change when export setting is 'vendorBill'", async () => {
        const settings = _.cloneDeep(allExportSettings);
        _.set(settings, "reimbursableExpenses.exportType", "vendorBill");

        const expense = createExpense();
        expense.isOOP = true;
        const expectedExpenseAccount = getExpenseAccount(expense);
        const expectedPaymentAccount = _.get(settings, "reimbursableExpenses.accountToCredit");
        const expectedTotalAmount = getTotal([expense]);

        const results = await buildChangeList(Time.now(), [expense], settings);
        expect(results).toBeAChangeList(expectedTotalAmount);
        Expect.exists(results);
        const changeSet = getChangeSet(results.changeSets, expense);
        expect(changeSet).toBeAChangeSet({
          expenseID: expense.ID,
          expectedChangeCount: 1,
          expectedErrorCount: 0,
        });
        expect(changeSet.changes[0]).toBeAVendorBillChange({
          expectedAmount: expense.amount,
          expectedExpenseAccount,
          expectedPaymentAccount,
        });
      });

      it("should return 1 journal entry and 1 vendor bill when expense includes a reimbursable split", async () => {
        const settings = _.cloneDeep(allExportSettings);
        _.set(settings, "businessExpenses.exportType", "journalEntry");
        _.set(settings, "reimbursableExpenses.exportType", "vendorBill");

        const expense = createExpense();
        expense.splits = [
          // @ts-expect-error TS2322
          createSplit(400), //Legit business expense
          // @ts-expect-error TS2322
          createSplit(100), //Reimbursable portion that the company owes the spender
        ];
        // @ts-expect-error TS2532
        expense.splits[1].isOOP = true;

        const results = await buildChangeList(Time.now(), [expense], settings);

        const expectedTotalAmount = getTotal([expense]);
        expect(results).toBeAChangeList(expectedTotalAmount);
        Expect.exists(results);
        const changeSet = getChangeSet(results.changeSets, expense);
        expect(changeSet).toBeAChangeSet({
          expenseID: expense.ID,
          expectedChangeCount: 2,
          expectedErrorCount: 0,
        });

        expect(changeSet.changes[0]).toBeAJournalEntryChange({
          expectedAmount: expense.splits[0]?.amount,
          expectedExpenseAccount: getExpenseAccount(expense.splits[0]),
          expectedPaymentAccount: _.get(settings, "businessExpenses.accountToCredit"),
        });

        expect(changeSet.changes[1]).toBeAVendorBillChange({
          expectedAmount: expense.splits[1]?.amount,
          expectedExpenseAccount: getExpenseAccount(expense.splits[1]),
          expectedPaymentAccount: _.get(settings, "reimbursableExpenses.accountToCredit"),
        });
      });
    });

    describe("with custom fields", () => {
      const arbitraryID = "c2697f51-4486-4d1c-b8a7-eabf2fa61b6f";

      it("should ignore custom fields which aren't imported", async () => {
        const expense = createExpense();

        expense.customFields = {
          // centerCreateField is unrelated to any export
          [`centerCreateField_${arbitraryID}`]: "Wild!",
        };

        const results = await buildChangeList(Time.now(), [expense], allExportSettings);
        Expect.exists(results);
        const changeSet = getChangeSet(results.changeSets, expense);

        expect(changeSet.changes[0].data.customFields).to.deep.equal({});
      });

      it("should ignore custom with matching name but mismatching field ID", async () => {
        const expense = createExpense();

        expense.customFields = {
          // locations is the name of an exportable field, but the field IDs don't match!
          [`locations_${arbitraryID}`]: "Houston, TX",
        };

        const results = await buildChangeList(Time.now(), [expense], allExportSettings);
        Expect.exists(results);
        const changeSet = getChangeSet(results.changeSets, expense);

        expect(changeSet.changes[0].data.customFields).to.deep.equal({});
      });

      it("should include fields that match an exportable field", async () => {
        const expense = createExpense();

        expense.customFields = {
          [`locations_${netsuiteLocationID}`]: "Seattle, WA",
        };

        const results = await buildChangeList(Time.now(), [expense], allExportSettings);
        Expect.exists(results);
        const changeSet = getChangeSet(results.changeSets, expense);

        expect(changeSet.changes[0].data.customFields).to.have.property("locations");
      });

      it("should replace field value with external ID", async () => {
        const expense = createExpense();

        expense.customFields = {
          [`locations_${netsuiteLocationID}`]: "Seattle, WA",
        };

        const results = await buildChangeList(Time.now(), [expense], allExportSettings);
        Expect.exists(results);
        const changeSet = getChangeSet(results.changeSets, expense);

        expect(changeSet.changes[0].data.customFields.locations).to.equal("1");
      });

      it("should not try to rename custom field to match exportable field's connector dimension", async () => {
        const expense = createExpense();
        const sillyPropertyName = "whateverSillyNameThisGotSetTo";

        expense.customFields = {
          // the property name is wild, but the field ID matches "locations"
          [`${sillyPropertyName}_${netsuiteLocationID}`]: "Seattle, WA",
        };

        const results = await buildChangeList(Time.now(), [expense], allExportSettings);
        Expect.exists(results);
        const changeSet = getChangeSet(results.changeSets, expense);

        expect(changeSet.changes[0].data.customFields).to.not.have.property("locations");
        expect(changeSet.changes[0].data.customFields).to.not.have.property(sillyPropertyName);
      });

      // This test is for work that was done in CV3-16996. It doesn't really make sense for entity to be the same as
      // project, but Deployed Services and Deployed Resources need this functionality immediately and can't wait for
      // us to come up with a general solution that works for other customers. This functionality is hidden behind a
      // feature toggle that will never really be turned on, and it should be replaced as soon as possible (we may be
      // able to replace it as soon as we import entity).
      //
      // TODO: remove this test when we have a general way to map a field like projects to another field like entities
      // and this duct tape solution is no longer needed.
      it("should write project in for entity", async () => {
        const expense = createExpense();
        expense.customFields = {
          [`locations_${netsuiteLocationID}`]: "Seattle, WA",
          [`projects_${netsuiteProjectID}`]: "Project Nine From Outer Space",
        };

        const results = await buildChangeList(Time.now(), [expense], allExportSettings);
        Expect.exists(results);
        const changeSet = getChangeSet(results.changeSets, expense);

        expect(changeSet.changes[0].data.customFields).to.deep.equal({
          projects: "9",
          locations: "1",
          entities: "9",
        });
      });
    });
  });

  describe("validateChangeSet()", () => {
    it("should return an error when expenseID property is missing", () => {
      let error: Record<string, unknown> | undefined;
      try {
        const changeSet = createRandomChangeSet();
        // @ts-expect-error TS2790
        delete changeSet.expenseID;
        ChangeList.validateChangeSet(changeSet);
      } catch (err) {
        error = err as Record<string, unknown>;
      }

      Expect.exists(error);
      expect(error.name).to.equal("ValidationError");
      expect(error.message).to.equal('instance requires property "expenseID"');
    });

    it("should return an error when changes property is missing", () => {
      let error: Record<string, unknown> | undefined;
      try {
        const invalidChangeSet = {
          expenseID: Utils.newID(),
        };
        ChangeList.validateChangeSet(invalidChangeSet as IChangeSet);
      } catch (err) {
        error = err as Record<string, unknown>;
      }

      Expect.exists(error);
      expect(error.name).to.equal("ValidationError");
      expect(error.message).to.equal('instance requires property "changes"');
    });

    it("should return an error when target is neither CENTER nor ERP", () => {
      let error: Record<string, unknown> | undefined;
      try {
        const changeSet = createRandomChangeSet();
        // @ts-expect-error TS2532
        changeSet.changes[0].target = "SYSTEM";
        ChangeList.validateChangeSet(changeSet);
      } catch (err) {
        error = err as Record<string, unknown>;
      }

      Expect.exists(error);
      expect(error.name).to.equal("ValidationError");
      expect(error.message).to.include(".target is not one of enum values: CENTER,ERP");
    });

    it("should return an error when entityType is invalid", () => {
      let error: Record<string, unknown> | undefined;
      try {
        const changeSet = createRandomChangeSet();
        // @ts-expect-error TS2532
        changeSet.changes[0].entityType = "gelatinousCube";
        ChangeList.validateChangeSet(changeSet);
      } catch (err) {
        error = err as Record<string, unknown>;
      }

      Expect.exists(error);
      expect(error.name).to.equal("ValidationError");
      expect(error.message).to.include(".entityType is not one of enum values:");
    });

    it("should fail when postingDate is missing", () => {
      let error: Record<string, unknown> | undefined;
      try {
        const changeSet = createRandomChangeSet();
        // @ts-expect-error TS2532
        delete changeSet.changes[0].data.postingDate;
        ChangeList.validateChangeSet(changeSet);
      } catch (err) {
        error = err as Record<string, unknown>;
      }

      Expect.exists(error);
      expect(error.name).to.equal("ValidationError");
      expect(error.message).to.include('requires property "postingDate"');
    });

    it("should pass succeed when change is valid", () => {
      let error: Record<string, unknown> | undefined;
      try {
        const changeSet = createRandomChangeSet();
        ChangeList.validateChangeSet(changeSet);
      } catch (err) {
        error = err as Record<string, unknown>;
      }

      expect(error).to.not.exist;
    });
  });
});

describe.skip("/changelist", { timeout: 10000 }, () => {
  beforeAll(setup);

  const ID = "b7f88854-8178-456d-a650-906d9ed78464";
  const partialExpenseTypes: Partial<IExpenseType> = {
    ID,
    glCodeID: ID,
    isDeleted: false,
    externalID: ID,
  };
  const partialGLAccounts: Partial<IGeneralLedgerAccount> = { ID };

  const businessExpense = expenseMock;
  const reimbursableExpense = { ...expenseMock, isOOP: true };
  const personalExpense = { ...expenseMock, isPersonal: true, status: "approved" }; // can export only approved & archived

  const getChangeList = {
    httpMethod: "GET",
    url: "/v3.0/changelist",
    queryParams: {
      fromdate: new Date("April 1, 2020").toISOString(),
      todate: new Date("May 22 , 2022").toISOString(),
    },
  };

  const getChangelistFor = async (expense, config) => {
    MockServiceRequest.register(LambdaServices.Expenses, "GET", "/v3.0/expensetypes", [
      partialExpenseTypes,
    ]);
    MockServiceRequest.register(LambdaServices.Expenses, "GET", "/v3.0", {
      items: [expense],
      pagination: {},
    });
    MockServiceRequest.register(LambdaServices.GeneralLedger, "GET", "/v3.0", {
      items: [partialGLAccounts],
      pagination: {},
    });
    MockServiceRequest.register(LambdaServices.Users, "GET", "/v3.0", {
      items: [],
      pagination: {},
    });
    MockServiceRequest.register(LambdaServices.Forms, "GET", "/v3.0", []);
    MockServiceRequest.register(
      LambdaServices.Forms,
      "POST",
      "/v3.0/values/search",
      allFieldValues,
    );

    await UnitTestRequest.callAPI(
      api,
      { httpMethod: "PATCH", url: "/v3.0/configuration", body: config },
      ctx,
    );
  };

  // clean up after each test, to avoid possible artifacts from prior test
  afterEach(() => {
    MockAPI.clear();
  });

  describe("Change List by expense type - Journal Entry", { timeout: 10000 }, () => {
    it("shall return personal expense formID", async () => {
      await getChangelistFor(personalExpense, journalEntryMock);
      const response = await UnitTestRequest.callAPI(api, getChangeList, ctx);
      const result = response.body.changeSets.find(Boolean).changes.find(Boolean).data.formID;
      const expected = journalEntryMock.exportSettings.personalExpenses.form.ID;

      expect(result).to.equal(expected);
    });
    it("shall return business expense formID", async () => {
      await getChangelistFor(businessExpense, journalEntryMock);
      const response = await UnitTestRequest.callAPI(api, getChangeList, ctx);
      const result = response.body.changeSets.find(Boolean).changes.find(Boolean).data.formID;
      const expected = journalEntryMock.exportSettings.businessExpenses.form.ID;

      expect(result).to.equal(expected);
    });
    it("shall return reimbursable expense formID", async () => {
      await getChangelistFor(reimbursableExpense, journalEntryMock);
      const response = await UnitTestRequest.callAPI(api, getChangeList, ctx);
      const result = response.body.changeSets.find(Boolean).changes.find(Boolean).data.formID;
      const expected = journalEntryMock.exportSettings.reimbursableExpenses.form.ID;

      expect(result).to.equal(expected);
    });
  });

  describe("Change List by expense type - Vendor Bill ", { timeout: 10000 }, () => {
    it("shall return personal expense formID", async () => {
      await getChangelistFor(personalExpense, vendorBillMock);
      const response = await UnitTestRequest.callAPI(api, getChangeList, ctx);
      const result = response.body.changeSets.find(Boolean).changes.find(Boolean).data.formID;
      const expected = vendorBillMock.exportSettings.personalExpenses.form.ID;

      expect(result).to.equal(expected);
    });
    it("shall return business expense formID", async () => {
      await getChangelistFor(businessExpense, vendorBillMock);
      const response = await UnitTestRequest.callAPI(api, getChangeList, ctx);
      const result = response.body.changeSets.find(Boolean).changes.find(Boolean).data.formID;
      const expected = vendorBillMock.exportSettings.businessExpenses.form.ID;

      expect(result).to.equal(expected);
    });
    it("shall return reimbursable expense formID", async () => {
      await getChangelistFor(reimbursableExpense, vendorBillMock);
      const response = await UnitTestRequest.callAPI(api, getChangeList, ctx);
      const result = response.body.changeSets.find(Boolean).changes.find(Boolean).data.formID;
      const expected = vendorBillMock.exportSettings.reimbursableExpenses.form.ID;

      expect(result).to.equal(expected);
    });
  });
  // Rewrite initialization to not use CloudSnap
  describe.skip("Changelist sourceType name field mapping", { timeout: 10000 }, () => {
    // setup
    beforeAll(setup);

    afterEach(() => {
      MockAPI.clear();
    });

    // beforeEach(async () => {
    //   // Rewrite initialization to not use CloudSnap
    // });

    const expense = createExpense();
    const mock = {
      pathParams: {
        sourceType: "projects",
      },
      body: {
        mappingName: "Approval Status",
        scriptID: "custcol_cwgp_polnapv_apvstatus",
      },
    };

    const updateSourceTypes = async (mock) =>
      await UnitTestRequest.callAPI(
        api,
        {
          httpMethod: "PATCH",
          url: "/v3.0/sourcetypes/{sourceType}",
          pathParams: mock.pathParams,
          body: mock.body,
        },
        ctx,
      );

    const getSourceType = async (types: string[]) => {
      const result = await UnitTestRequest.callAPI(
        api,
        { httpMethod: "GET", url: "/v3.0/sourcetypes" },
        ctx,
      );
      return result.body.find((x) => types.includes(x.sourceType));
    };

    it("projects mapping fields", async () => {
      mock.pathParams.sourceType = "projects";

      await updateSourceTypes(mock);
      await buildChangeList(Time.now(), [expense], allExportSettings);
      const result: ISourceType = await getSourceType([mock.pathParams.sourceType]);

      // const changeList = await UnitTestRequest.callAPI(api, getChangeList, ctx);
      // console.log(changeList);

      expect(result.label).to.be.eq("Project");
      expect(result.sourceType).to.be.eq(mock.pathParams.sourceType);
      expect(result.mappingName).to.be.eq(mock.body.mappingName);
    });
    it("customers mapping fields", async () => {
      mock.pathParams.sourceType = "customers";
      await updateSourceTypes(mock);
      await buildChangeList(Time.now(), [expense], allExportSettings);
      const result: ISourceType = await getSourceType([mock.pathParams.sourceType]);

      expect(result.label).to.be.eq("Customer");
      expect(result.sourceType).to.be.eq(mock.pathParams.sourceType);
      expect(result.mappingName).to.be.eq(mock.body.mappingName);
    });
    it("vendors mapping fields", async () => {
      mock.pathParams.sourceType = "vendors";
      await updateSourceTypes(mock);
      await buildChangeList(Time.now(), [expense], allExportSettings);
      const result: ISourceType = await getSourceType([mock.pathParams.sourceType]);

      expect(result.label).to.be.eq("Vendor");
      expect(result.sourceType).to.be.eq(mock.pathParams.sourceType);
      expect(result.mappingName).to.be.eq(mock.body.mappingName);
    });
  });
});
