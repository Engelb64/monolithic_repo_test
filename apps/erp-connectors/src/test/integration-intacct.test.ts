import AWS, { S3 } from "aws-sdk";
import axios from "axios";
import moment from "moment";
import { beforeAll, describe, expect, it } from "vitest";

import { Services, Time } from "@core/common";
import { Expect, getAuthToken, Mocks, TestCredentials } from "@core/test-utils";

import Secrets from "../lib/clients/Secrets";
import { ExportHelper } from "./helpers/ExportHelper";
import { IntacctTestClient } from "./helpers/IntacctTestClient";
import { SetupExpensesForERP } from "./helpers/SetupExpensesForERP";
import {
  checkAndChangeExportTypeIfNeeded,
  erpConnectorType,
  erpExpensesType,
  erpExportType,
} from "./helpers/updateExportConfiguration";
import type { TCredentialsConfig } from "./types/TCredentialsConfig";

const environment = "stage";
const ctx = Mocks.getMockContext({
  service: "erp-connectors-tests",
  useLogger: true,
  params: {
    S3,
    LambdaServiceRequest: Services.LambdaServiceRequest,
    SecretsManager: AWS.SecretsManager,
    IsIntegrationTest: true,
    axiosInstance: axios.create({ validateStatus: (status) => status < 500 }),
  },
  overrideEnv: environment,
});

const intacctCredentialsFile = "test/intacct-org-integration-creds";

let crToken,
  spToken,
  fmToken,
  orgID,
  spenderName,
  spenderCardToken,
  clientResponse,
  intacctTestClient,
  clientCredentials;

const connectorSettings = {
  connectorTypeCode: "intacct",
  expenseTypeCode: "60200",
  costCenterExternalID: "50",
  customFields: [
    {
      name: "projects",
      isRandom: false,
      externalID: "10023",
    },
    {
      name: "entity",
      isRandom: false,
      externalID: "200",
    },
    {
      name: "locations",
      isRandom: false,
      externalID: "200",
    },
  ],
};

const oopConnectorSettings = {
  connectorTypeCode: "intacct",
  expenseTypeCode: "60200",
  costCenterExternalID: "50",
  customFields: [
    {
      name: "projects",
      isRandom: false,
      externalID: "10149",
    },
    {
      name: "locations",
      isRandom: false,
      externalID: "100",
    },
  ],
};

describe(
  "Intacct Integration Tests",
  {
    timeout: 100_000,
    retry: 2,
    // @FIXME test/intacct-org-integration-creds config is missing in dev, and get permissions errors in stage
    skip: true,
  },
  () => {
    beforeAll(
      async () => {
        crToken = await getAuthToken(ctx, TestCredentials.CR.CR);

        const intacctCredentials =
          await ctx.queryConfig<TCredentialsConfig>(intacctCredentialsFile);

        Expect.exists(intacctCredentials.users.spender1);
        spenderName = intacctCredentials.users.spender1.name;
        Expect.exists(intacctCredentials.cardTokens);
        spenderCardToken = intacctCredentials.cardTokens.spenderToken;

        ({ orgID } = intacctCredentials);
        fmToken = await getAuthToken(ctx, TestCredentials.erpconnectors.intacctFM);
        spToken = await getAuthToken(ctx, TestCredentials.erpconnectors.intacctSP);

        const secretsKey = `connector.stage.${orgID}.intacct`;
        clientCredentials = await Secrets.get(secretsKey, ctx);
        const { senderID, senderPassword, companyID, userID, userPassword } = clientCredentials;
        clientResponse = await IntacctTestClient.getClient(ctx, {
          senderID,
          senderPassword,
          companyID,
          entityID: "",
          userID,
          userPassword,
        });
        intacctTestClient = new IntacctTestClient(clientResponse.client);
      },
      100_000, // long timeout to set up this test
    );

    it("should get token", () => {
      expect(crToken).not.undefined;
      expect(fmToken).not.undefined;
    });
    it("should get Intacct Client", () => {
      expect(clientResponse.client.config.sessionId)
        .to.be.a("string")
        .and.to.not.be.oneOf(["", null, undefined]);
      expect(clientResponse.client.config.endpointUrl).to.equal(
        "https://api.intacct.com/ia/xml/xmlgw.phtml",
      );
    });
    it("should get Expense from Intacct JournalEntry Expense by Merchant name", async () => {
      const expense = await intacctTestClient.getJournalEntryExpenseByMerchantName(
        "New Custom Merchant For Integration Tests Journal",
        ctx,
      );
      expect(expense).to.be.a("object").and.to.not.empty;
    });
    it("should get Expense from Intacct VendorBill Expense by Merchant name", async () => {
      const expense = await intacctTestClient.getVendorBillExpenseByMerchantName(
        "New Custom Merchant For Integration Tests Bill",
        ctx,
      );
      expect(expense).to.be.a("object").and.to.not.empty;
    });

    it("Should check Business expense options and change to JournalEntry if needed", async () => {
      const exportType = await checkAndChangeExportTypeIfNeeded(
        environment,
        fmToken,
        erpExportType.journalEntry,
        erpExpensesType.businessExpenses,
        erpConnectorType.intacct,
      );
      expect(exportType).to.equal(erpExportType.journalEntry);
    });

    it("should export JournalEntry Business expense and check that all fields match", async () => {
      const selectedAmount = 6;
      const setupExpense = await new SetupExpensesForERP(
        environment,
        orgID,
        ctx,
      ).setupBusinessExpense(
        crToken,
        fmToken,
        spenderCardToken,
        selectedAmount.toFixed(2),
        connectorSettings,
      );

      const { selectedData } = setupExpense;
      const { expenseID } = setupExpense;
      const postingDate = new Date();

      await ExportHelper.syncWithExpenseByIDWithERP({
        environment,
        fmToken,
        expenseID,
        postingDate,
      });

      const syncedExpenseData = await intacctTestClient.getJournalEntryExpenseByMerchantName(
        selectedData.merchantName,
        ctx,
      );
      const erpConfigResponse = await ExportHelper.getERPConfiguration(environment, fmToken);
      const { exportSettings } = erpConfigResponse?.data ?? {};

      // Confirm the date in Intacct matches the date sent from Center
      expect(
        Time.normalizeDate(
          moment.utc(syncedExpenseData.creditLine.BATCH_DATE, "MM/DD/YYYY").toISOString(),
        ),
      ).to.equal(Time.normalizeDate(postingDate.toISOString()));
      expect(
        Time.normalizeDate(
          moment.utc(syncedExpenseData.debitLine.BATCH_DATE, "MM/DD/YYYY").toISOString(),
        ),
      ).to.equal(Time.normalizeDate(postingDate.toISOString()));

      // Validate the Credit Account is the one selected for Business Expense in the Export Configuration
      const businessExpenseAccountExternalID =
        exportSettings.businessExpenses.accountToCredit.externalID;
      expect(syncedExpenseData.creditLine.ACCOUNTNO).to.equal(businessExpenseAccountExternalID);

      // Validate the Debit Account comes from the expense - expense type
      expect(syncedExpenseData.debitLine.ACCOUNTNO).to.equal(
        selectedData.selectedExpenseType.glCode.code,
      );
      expect(syncedExpenseData.debitLine.ACCOUNTTITLE).to.equal(
        selectedData.selectedExpenseType.name,
      );

      // Confirm Amounts and totals are correct
      expect(Number.parseInt(syncedExpenseData.debitLine.AMOUNT)).to.equal(selectedAmount);
      expect(Number.parseInt(syncedExpenseData.creditLine.AMOUNT)).to.equal(selectedAmount);

      // Confirm Memo field contains:
      // Merchant, Employee, Business Purpose
      expect(syncedExpenseData.debitLine.DESCRIPTION).to.contain(selectedData.merchantName);
      expect(syncedExpenseData.debitLine.DESCRIPTION).to.contain(spenderName);
      expect(syncedExpenseData.debitLine.DESCRIPTION).to.contain(selectedData.purpose);

      // Validate Department matches Cost Center
      expect(syncedExpenseData.creditLine.DEPARTMENT).to.equal(
        selectedData.selectedCostCenter.externalID,
      );
      expect(syncedExpenseData.debitLine.DEPARTMENT).to.equal(
        selectedData.selectedCostCenter.externalID,
      );

      // Validate Location and Entity is coming across correctly
      expect(syncedExpenseData.creditLine.LOCATIONNAME).to.equal(selectedData.selectedLocations);
      expect(syncedExpenseData.debitLine.LOCATIONNAME).to.equal(selectedData.selectedLocations);

      // Validate a Project is coming across correctly
      expect(syncedExpenseData.creditLine.PROJECTNAME).to.equal(selectedData.selectedProjects);
      expect(syncedExpenseData.debitLine.PROJECTNAME).to.equal(selectedData.selectedProjects);
    });

    it("should export Business expense with negative amount and confirm that accounts are reversed", async () => {
      const selectedAmount = -6;
      const setupExpense = await new SetupExpensesForERP(
        environment,
        orgID,
        ctx,
      ).setupBusinessExpense(
        crToken,
        fmToken,
        spenderCardToken,
        selectedAmount.toFixed(2),
        connectorSettings,
      );

      const { selectedData } = setupExpense;
      const { expenseID } = setupExpense;
      const postingDate = new Date();

      await ExportHelper.syncWithExpenseByIDWithERP({
        environment,
        fmToken,
        expenseID,
        postingDate,
      });

      const syncedExpenseData = await intacctTestClient.getJournalEntryExpenseByMerchantName(
        selectedData.merchantName,
        ctx,
      );

      // Confirm accounts are reversed
      const erpConfigResponse = await ExportHelper.getERPConfiguration(environment, fmToken);
      const { exportSettings } = erpConfigResponse?.data ?? {};
      const businessExpenseAccountExternalID =
        exportSettings.businessExpenses.accountToCredit.externalID;
      expect(syncedExpenseData.debitLine.ACCOUNTNO).to.equal(businessExpenseAccountExternalID);
      expect(syncedExpenseData.creditLine.ACCOUNTNO).to.equal(
        selectedData.selectedExpenseType.glCode.code,
      );
      expect(syncedExpenseData.creditLine.ACCOUNTTITLE).to.equal(
        selectedData.selectedExpenseType.name,
      );
    });

    it("Should check Personal expense options and change to JournalEntry if needed", async () => {
      const exportType = await checkAndChangeExportTypeIfNeeded(
        environment,
        fmToken,
        erpExportType.journalEntry,
        erpExpensesType.personalExpenses,
        erpConnectorType.intacct,
      );
      expect(exportType).to.equal(erpExportType.journalEntry);
    });

    it("should export personal expense and check that all fields match", async () => {
      const selectedAmount = 6;
      const setupExpense = await new SetupExpensesForERP(
        environment,
        orgID,
        ctx,
      ).setupPersonalExpense(
        crToken,
        fmToken,
        spenderCardToken,
        selectedAmount.toFixed(2),
        connectorSettings,
      );

      const { selectedData } = setupExpense;
      const { expenseID } = setupExpense;
      const postingDate = new Date();

      await ExportHelper.syncWithExpenseByIDWithERP({
        environment,
        fmToken,
        expenseID,
        postingDate,
      });

      const syncedExpenseData = await intacctTestClient.getJournalEntryExpenseByMerchantName(
        selectedData.merchantName,
        ctx,
      );
      const erpConfigResponse = await ExportHelper.getERPConfiguration(environment, fmToken);
      const { exportSettings } = erpConfigResponse?.data ?? {};

      // Confirm the date in Intacct matches the date sent from Center
      expect(
        Time.normalizeDate(
          moment.utc(syncedExpenseData.creditLine.BATCH_DATE, "MM/DD/YYYY").toISOString(),
        ),
      ).to.equal(Time.normalizeDate(postingDate.toISOString()));
      expect(
        Time.normalizeDate(
          moment.utc(syncedExpenseData.debitLine.BATCH_DATE, "MM/DD/YYYY").toISOString(),
        ),
      ).to.equal(Time.normalizeDate(postingDate.toISOString()));

      // Validate the Credit Account is the one selected for Business Expense in the Export Configuration
      const businessExpenseAccountExternalID =
        exportSettings.businessExpenses.accountToCredit.externalID;
      expect(syncedExpenseData.creditLine.ACCOUNTNO).to.equal(businessExpenseAccountExternalID);

      // Validate the Debit Account is the one selected for Personal Expenses in the Export Configuration
      const personalExpenseAccountExternalID =
        exportSettings.personalExpenses.accountToCredit.externalID;
      expect(syncedExpenseData.debitLine.ACCOUNTNO).to.equal(personalExpenseAccountExternalID);

      // Confirm Amounts and totals are correct
      expect(Number.parseInt(syncedExpenseData.debitLine.AMOUNT)).to.equal(selectedAmount);
      expect(Number.parseInt(syncedExpenseData.creditLine.AMOUNT)).to.equal(selectedAmount);

      // Confirm Memo field contains:
      // Merchant, Employee, Business Purpose
      expect(syncedExpenseData.debitLine.DESCRIPTION).to.contain(selectedData.merchantName);
      expect(syncedExpenseData.debitLine.DESCRIPTION).to.contain(spenderName);
      expect(syncedExpenseData.debitLine.DESCRIPTION).to.contain(selectedData.purpose);

      // Validate Department matches Cost Center
      expect(syncedExpenseData.creditLine.DEPARTMENT).to.equal(
        selectedData.selectedCostCenter.externalID,
      );
      expect(syncedExpenseData.debitLine.DEPARTMENT).to.equal(
        selectedData.selectedCostCenter.externalID,
      );

      // Validate Location and Entity is coming across correctly
      expect(syncedExpenseData.creditLine.LOCATIONNAME).to.equal(selectedData.selectedLocations);
      expect(syncedExpenseData.debitLine.LOCATIONNAME).to.equal(selectedData.selectedLocations);

      // Validate a Project is coming across correctly
      expect(syncedExpenseData.creditLine.PROJECTNAME).to.equal(selectedData.selectedProjects);
      expect(syncedExpenseData.debitLine.PROJECTNAME).to.equal(selectedData.selectedProjects);
    });

    it("should export personal expense with negative amount and confirm that accounts are reversed", async () => {
      const selectedAmount = -6;
      const setupExpense = await new SetupExpensesForERP(
        environment,
        orgID,
        ctx,
      ).setupPersonalExpense(
        crToken,
        fmToken,
        spenderCardToken,
        selectedAmount.toFixed(2),
        connectorSettings,
      );

      const { selectedData } = setupExpense;
      const { expenseID } = setupExpense;
      const postingDate = new Date();

      await ExportHelper.syncWithExpenseByIDWithERP({
        environment,
        fmToken,
        expenseID,
        postingDate,
      });

      const syncedExpenseData = await intacctTestClient.getJournalEntryExpenseByMerchantName(
        selectedData.merchantName,
        ctx,
      );

      // Confirm accounts are reversed
      const erpConfigResponse = await ExportHelper.getERPConfiguration(environment, fmToken);
      const { exportSettings } = erpConfigResponse?.data ?? {};
      const businessExpenseAccountExternalID =
        exportSettings.businessExpenses.accountToCredit.externalID;
      const personalExpenseAccountExternalID =
        exportSettings.personalExpenses.accountToCredit.externalID;
      expect(syncedExpenseData.creditLine.ACCOUNTNO).to.equal(personalExpenseAccountExternalID);
      expect(syncedExpenseData.debitLine.ACCOUNTNO).to.equal(businessExpenseAccountExternalID);
    });

    it("Should check OOP REIMBURSABLE expense options and change to JournalEntry if needed", async () => {
      const exportType = await checkAndChangeExportTypeIfNeeded(
        environment,
        fmToken,
        erpExportType.journalEntry,
        erpExpensesType.reimbursableExpenses,
        erpConnectorType.intacct,
      );
      expect(exportType).to.equal(erpExportType.journalEntry);
    });

    it("should create and export OOP REIMBURSABLE JournalEntry expense", async () => {
      const selectedAmount = 21;
      const setupExpense = await new SetupExpensesForERP(environment, orgID, ctx).setupOOPExpense(
        fmToken,
        spToken,
        selectedAmount.toFixed(2),
        oopConnectorSettings,
      );

      const { selectedData } = setupExpense;
      const { expenseID } = setupExpense;
      const postingDate = new Date();

      await ExportHelper.syncWithExpenseByIDWithERP({
        environment,
        fmToken,
        expenseID,
        postingDate,
      });

      const syncedExpenseData = await intacctTestClient.getJournalEntryExpenseByMerchantName(
        selectedData.merchantName,
        ctx,
      );
      const erpConfigResponse = await ExportHelper.getERPConfiguration(environment, fmToken);
      const { exportSettings } = erpConfigResponse?.data ?? {};

      // Confirm the date in Intacct matches the date sent from Center
      expect(
        Time.normalizeDate(
          moment.utc(syncedExpenseData.creditLine.BATCH_DATE, "MM/DD/YYYY").toISOString(),
        ),
      ).to.equal(Time.normalizeDate(postingDate.toISOString()));
      expect(
        Time.normalizeDate(
          moment.utc(syncedExpenseData.debitLine.BATCH_DATE, "MM/DD/YYYY").toISOString(),
        ),
      ).to.equal(Time.normalizeDate(postingDate.toISOString()));

      // Validate the Credit Account is the one selected for Reimbursable Expense in the Export Configuration
      const reimbursableExpenseAccountExternalID =
        exportSettings.reimbursableExpenses.accountToCredit.externalID;
      expect(syncedExpenseData.creditLine.ACCOUNTNO).to.equal(reimbursableExpenseAccountExternalID);

      // Validate the Debit Account comes from the expense - expense type
      expect(syncedExpenseData.debitLine.ACCOUNTNO).to.equal(
        selectedData.selectedExpenseType.glCode.code,
      );
      expect(syncedExpenseData.debitLine.ACCOUNTTITLE).to.equal(
        selectedData.selectedExpenseType.name,
      );

      // Confirm Amounts and totals are correct
      expect(Number.parseInt(syncedExpenseData.debitLine.AMOUNT)).to.equal(selectedAmount);
      expect(Number.parseInt(syncedExpenseData.creditLine.AMOUNT)).to.equal(selectedAmount);

      // Confirm Memo field contains:
      // Merchant, Employee, Business Purpose
      expect(syncedExpenseData.debitLine.DESCRIPTION).to.contain(selectedData.merchantName);
      expect(syncedExpenseData.debitLine.DESCRIPTION).to.contain(spenderName);
      expect(syncedExpenseData.debitLine.DESCRIPTION).to.contain(selectedData.purpose);

      // Validate Department matches Cost Center
      expect(syncedExpenseData.creditLine.DEPARTMENT).to.equal(
        selectedData.selectedCostCenter.externalID,
      );
      expect(syncedExpenseData.debitLine.DEPARTMENT).to.equal(
        selectedData.selectedCostCenter.externalID,
      );

      // Validate a Project is coming across correctly
      expect(syncedExpenseData.creditLine.PROJECTNAME).to.equal(selectedData.selectedProjects);
      expect(syncedExpenseData.debitLine.PROJECTNAME).to.equal(selectedData.selectedProjects);

      // Validate Location and Entity is coming across correctly
      expect(syncedExpenseData.creditLine.LOCATIONNAME).to.equal(selectedData.selectedLocations);
      expect(syncedExpenseData.debitLine.LOCATIONNAME).to.equal(selectedData.selectedLocations);
    });

    it("should create and export OOP REIMBURSABLE JournalEntry expense with negative amount and confirm that accounts are reversed", async () => {
      const selectedAmount = -21;
      const setupExpense = await new SetupExpensesForERP(environment, orgID, ctx).setupOOPExpense(
        fmToken,
        spToken,
        selectedAmount.toFixed(2),
        oopConnectorSettings,
      );

      const { selectedData } = setupExpense;
      const { expenseID } = setupExpense;
      const postingDate = new Date();

      await ExportHelper.syncWithExpenseByIDWithERP({
        environment,
        fmToken,
        expenseID,
        postingDate,
      });

      const syncedExpenseData = await intacctTestClient.getJournalEntryExpenseByMerchantName(
        selectedData.merchantName,
        ctx,
      );

      // Confirm accounts are reversed
      const erpConfigResponse = await ExportHelper.getERPConfiguration(environment, fmToken);
      const { exportSettings } = erpConfigResponse?.data ?? {};
      const reimbursableExpenseAccountExternalID =
        exportSettings.reimbursableExpenses.accountToCredit.externalID;
      expect(syncedExpenseData.debitLine.ACCOUNTNO).to.equal(reimbursableExpenseAccountExternalID);
      expect(syncedExpenseData.creditLine.ACCOUNTNO).to.equal(
        selectedData.selectedExpenseType.glCode.code,
      );
      expect(syncedExpenseData.creditLine.ACCOUNTTITLE).to.equal(
        selectedData.selectedExpenseType.name,
      );
    });

    it("Should check OOP REIMBURSABLE expense options and change to VendorBill if needed", async () => {
      const exportType = await checkAndChangeExportTypeIfNeeded(
        environment,
        fmToken,
        erpExportType.vendorBill,
        erpExpensesType.reimbursableExpenses,
        erpConnectorType.intacct,
      );
      expect(exportType).to.equal(erpExportType.vendorBill);
    });

    it("should create and export OOP REIMBURSABLE VendorBill expense", async () => {
      const selectedAmount = 13;
      const setupExpense = await new SetupExpensesForERP(environment, orgID, ctx).setupOOPExpense(
        fmToken,
        spToken,
        selectedAmount.toFixed(2),
        oopConnectorSettings,
      );
      const { selectedData } = setupExpense;
      const { expenseID } = setupExpense;
      const postingDate = new Date();

      await ExportHelper.syncWithExpenseByIDWithERP({
        environment,
        fmToken,
        expenseID,
        postingDate,
      });

      const syncedExpenseData = await intacctTestClient.getVendorBillExpenseByMerchantName(
        selectedData.merchantName,
        ctx,
      );

      // Confirm the date in Intacct matches the date sent from Center
      expect(
        Time.normalizeDate(moment.utc(syncedExpenseData.ENTRY_DATE, "MM/DD/YYYY").toISOString()),
      ).to.equal(Time.normalizeDate(postingDate.toISOString()));

      // Validate the Debit Account comes from the expense - expense type
      expect(syncedExpenseData.ACCOUNTNO).to.equal(selectedData.selectedExpenseType.glCode.code);
      expect(syncedExpenseData.ACCOUNTTITLE).to.equal(selectedData.selectedExpenseType.glCode.name);

      // Confirm Amounts and totals are correct
      expect(Number.parseInt(syncedExpenseData.AMOUNT)).to.equal(selectedAmount);

      // Confirm Memo field contains:
      // Merchant, Employee, Business Purpose
      expect(syncedExpenseData.ENTRYDESCRIPTION).to.contain(selectedData.merchantName);
      expect(syncedExpenseData.ENTRYDESCRIPTION).to.contain(spenderName);
      expect(syncedExpenseData.ENTRYDESCRIPTION).to.contain(selectedData.purpose);

      // Validate Department matches Cost Center
      expect(syncedExpenseData.DEPARTMENTNAME).to.equal(selectedData.selectedCostCenter.name);
      expect(syncedExpenseData.DEPARTMENTID).to.equal(selectedData.selectedCostCenter.externalID);

      // Validate Location and Entity is coming across correctly
      expect(syncedExpenseData.LOCATIONNAME).to.equal(selectedData.selectedLocations);

      // Validate a Project is coming across correctly
      expect(syncedExpenseData.PROJECTNAME).to.equal(selectedData.selectedProjects);
    });

    it("should export OOP REIMBURSABLE VendorBill are different from Journal Entries and accept negative bill amounts", async () => {
      const selectedAmount = -10;
      const setupExpense = await new SetupExpensesForERP(environment, orgID, ctx).setupOOPExpense(
        fmToken,
        spToken,
        selectedAmount.toFixed(2),
        oopConnectorSettings,
      );

      const { selectedData } = setupExpense;
      const { expenseID } = setupExpense;
      const postingDate = new Date();

      await ExportHelper.syncWithExpenseByIDWithERP({
        environment,
        fmToken,
        expenseID,
        postingDate,
      });

      const syncedExpenseData = await intacctTestClient.getVendorBillExpenseByMerchantName(
        selectedData.merchantName,
        ctx,
      );

      // Confirm the Amount are negative for negative transactions
      expect(Number.parseInt(syncedExpenseData.AMOUNT)).to.equal(selectedAmount);
    });
  },
);
