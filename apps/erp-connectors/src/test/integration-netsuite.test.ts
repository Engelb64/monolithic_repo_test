import AWS, { S3 } from "aws-sdk";
import axios from "axios";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { Services } from "@core/common";
import * as Test from "@core/test-utils";
import { getAuthToken, TestCredentials } from "@core/test-utils";

import Secrets from "../lib/clients/Secrets";
import { ExportHelper } from "./helpers/ExportHelper";
import { NetsuiteTestClient } from "./helpers/NetsuiteTestClient";
import { SetupExpensesForERP } from "./helpers/SetupExpensesForERP";
import {
  erpConnectorType,
  erpExpensesType,
  erpExportType,
  updateExportType,
} from "./helpers/updateExportConfiguration";
import type { TCredentialsConfig } from "./types/TCredentialsConfig";

const environment = "stage";
const ctx = Test.Mocks.getMockContext({
  service: "erp-connectors-tests",
  useLogger: true,
  params: {
    S3,
    LambdaServiceRequest: Services.LambdaServiceRequest,
    axiosInstance: axios.create({ validateStatus: (status) => status < 500 }),
    SecretsManager: AWS.SecretsManager,
    IsIntegrationTest: true,
  },
  overrideEnv: environment,
});

let crToken: string,
  fmToken: string,
  sp1Token: string,
  orgID: string,
  spenderCardToken: string,
  spenderName: string,
  netsuiteAccount;
let netsuiteTestClient: NetsuiteTestClient;

const connectorSettings = {
  connectorTypeCode: "netsuite",
  expenseTypeCode: "6040",
  costCenterExternalID: "20",
  customFields: [
    {
      name: "subsidiaries",
      alias: "subsidiary",
    },
    {
      name: "locations",
      alias: "location",
    },
    {
      name: "customSegmentOne",
      alias: "customSegment",
    },
    {
      name: "dohickeys",
      alias: "customList",
    },
  ],
};

const createAndSyncExpenseWithAmount = async (
  selectAmount: number,
  options?: { targetUserToken?: string },
) => {
  const setupExpense = await new SetupExpensesForERP(environment, orgID, ctx).setupOOPExpense(
    fmToken,
    options?.targetUserToken || sp1Token,
    selectAmount.toFixed(2),
    connectorSettings,
  );

  const { selectedData } = setupExpense;
  const { expenseID } = setupExpense;

  await ExportHelper.syncWithExpenseByIDWithERP({ environment, fmToken, expenseID });

  const syncedExpenseData = await netsuiteTestClient.getVendorBillExpenses(ctx, {
    account: netsuiteAccount,
    uniqueMerchant: selectedData.merchantName,
    isNegative: selectAmount < 0,
  });

  return { selectedData, syncedExpenseData, setupExpense };
};

describe(
  "NetSuite Integration Tests",
  {
    // FIXME These have been broken since being ported to core
    skip: true,
    timeout: 100_000,
    retry: 2,
  },
  () => {
    beforeAll(
      async () => {
        crToken = await getAuthToken(ctx, TestCredentials.CR.CR);

        const netsuiteCredentialsFile = "test/netsuite-org-integration-creds.json";
        Test.log(`Loading credentials for Netsuite Org from ${netsuiteCredentialsFile}`);
        const netsuiteCredentials =
          await ctx.queryConfig<TCredentialsConfig>(netsuiteCredentialsFile);
        Test.Expect.exists(netsuiteCredentials.users.spender1);
        const sp1Credentials = netsuiteCredentials.users.spender1;
        spenderName = sp1Credentials.name as string;
        spenderCardToken = netsuiteCredentials.cardTokens.spenderToken as string;

        ({ orgID } = netsuiteCredentials);

        const fmUser = await Test.authTestUser(ctx, TestCredentials.erpconnectors.netsuiteFM);
        Test.log(`FM's login ID is ${fmUser.loginID}.`);
        fmToken = fmUser.accessToken;

        const spUser = await Test.authTestUser(ctx, TestCredentials.erpconnectors.netsuiteSP);
        Test.log(`Spender's login ID is ${spUser.loginID}.`);
        sp1Token = spUser.accessToken;

        const secretsKey = `connector.stage.${orgID}.netsuite`;
        const clientInfo = await Secrets.get(secretsKey, ctx);
        netsuiteTestClient = new NetsuiteTestClient(clientInfo);
        netsuiteAccount = clientInfo.account;
      },
      100_000, // long timeout to set up this test
    );

    it("should export business expense and check that all fields match", async () => {
      const selectedAmount = 5;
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

      await ExportHelper.syncWithExpenseByIDWithERP({ environment, fmToken, expenseID });

      const syncedExpenseData = await netsuiteTestClient.getSyncedExpenseData(
        ctx,
        netsuiteAccount,
        selectedData.merchantName,
      );

      // Validate the Credit Account is the one selected for Business Expense in the Export Configuration
      const erpConfigResponse = await ExportHelper.getERPConfiguration(environment, fmToken);
      const { exportSettings } = erpConfigResponse?.data ?? {};
      const businessExpenseAccountExternalID =
        exportSettings.businessExpenses.accountToCredit.externalID;
      expect(syncedExpenseData.creditLine.account.id).to.equal(businessExpenseAccountExternalID);

      // Validate the Debit Account comes from the expense - expense type
      expect(syncedExpenseData.debitLine.account.refName).to.equal(
        `${selectedData.selectedExpenseType.glCode.code} ${selectedData.selectedExpenseType.name}`,
      );

      // Confirm Amounts and totals are correct
      expect(syncedExpenseData.creditLine.credit).to.equal(selectedAmount);
      expect(syncedExpenseData.debitLine.debit).to.equal(selectedAmount);

      // Confirm Memo field contains:
      // Merchant, Employee, Business Purpose
      expect(syncedExpenseData.debitLine.memo).to.contain(selectedData.merchantName);
      expect(syncedExpenseData.debitLine.memo).to.contain(spenderName);
      expect(syncedExpenseData.debitLine.memo).to.contain(selectedData.purpose);

      // Validate Subsidiary is coming across correctly
      expect(syncedExpenseData.subsidiary).to.equal(selectedData.selectedSubsidiary);

      // Validate Department matches Cost Center
      expect(syncedExpenseData.debitLine.department.refName).to.contain(
        selectedData.selectedCostCenter.name,
      );
      expect(syncedExpenseData.creditLine.department.refName).to.contain(
        selectedData.selectedCostCenter.name,
      );

      // Validate Location is coming across correctly
      expect(syncedExpenseData.debitLine.location.refName).to.contain(
        selectedData.selectedLocation,
      );
      expect(syncedExpenseData.creditLine.location.refName).to.contain(
        selectedData.selectedLocation,
      );

      // Validate a Custom Segment is coming across correctly
      expect(syncedExpenseData.debitLine.cseg4.refName).to.equal(
        selectedData.selectedCustomSegment,
      );
      expect(syncedExpenseData.creditLine.cseg4.refName).to.equal(
        selectedData.selectedCustomSegment,
      );

      // Validate a Custom List using a Transaction Line Field is coming across correctly
      expect(syncedExpenseData.debitLine.custcol2.refName).to.equal(
        selectedData.selectedCustomList,
      );
      expect(syncedExpenseData.creditLine.custcol2.refName).to.equal(
        selectedData.selectedCustomList,
      );
    });

    it("should export business expense with negative amount and confirm that accounts are reversed", async () => {
      const selectedAmount = -5;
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

      await ExportHelper.syncWithExpenseByIDWithERP({ environment, fmToken, expenseID });

      const syncedExpenseData = await netsuiteTestClient.getSyncedExpenseData(
        ctx,
        netsuiteAccount,
        selectedData.merchantName,
      );

      // Confirm accounts are reversed
      const erpConfigResponse = await ExportHelper.getERPConfiguration(environment, fmToken);
      const { exportSettings } = erpConfigResponse?.data ?? {};
      const businessExpenseAccountExternalID =
        exportSettings.businessExpenses.accountToCredit.externalID;
      expect(syncedExpenseData.debitLine.account.id).to.equal(businessExpenseAccountExternalID);
      expect(syncedExpenseData.creditLine.account.refName).to.equal(
        `${selectedData.selectedExpenseType.glCode.code} ${selectedData.selectedExpenseType.name}`,
      );
    });

    describe("personal expense", () => {
      beforeAll(async () => {
        await updateExportType(
          environment,
          fmToken,
          erpExportType.journalEntry,
          erpExpensesType.personalExpenses,
          erpConnectorType.netsuite,
        );
      });

      it("should export personal expense and check that all fields match", async () => {
        const selectAmount = 5;
        const setupExpense = await new SetupExpensesForERP(
          environment,
          orgID,
          ctx,
        ).setupPersonalExpense(
          crToken,
          fmToken,
          spenderCardToken,
          selectAmount.toFixed(2),
          connectorSettings,
        );

        const { selectedData } = setupExpense;
        const { expenseID } = setupExpense;

        await ExportHelper.syncWithExpenseByIDWithERP({ environment, fmToken, expenseID });

        const syncedExpenseData = await netsuiteTestClient.getSyncedExpenseData(
          ctx,
          netsuiteAccount,
          selectedData.merchantName,
        );

        const erpConfigResponse = await ExportHelper.getERPConfiguration(environment, fmToken);
        const { exportSettings } = erpConfigResponse?.data ?? {};

        // Validate the Credit Account is the one selected for Business Expense in the Export Configuration
        const businessExpenseAccountExternalID =
          exportSettings.businessExpenses.accountToCredit.externalID;
        expect(syncedExpenseData.creditLine.account.id).to.equal(businessExpenseAccountExternalID);

        // Validate the Debit Account is the one selected for Personal Expenses in the Export Configuration
        const personalExpenseAccountExternalID =
          exportSettings.personalExpenses.accountToCredit.externalID;
        expect(syncedExpenseData.debitLine.account.id).to.equal(personalExpenseAccountExternalID);

        // Confirm Amounts and totals are correct
        expect(syncedExpenseData.creditLine.credit).to.equal(selectAmount);
        expect(syncedExpenseData.debitLine.debit).to.equal(selectAmount);

        // Confirm Memo field contains:
        // Merchant, Employee, Business Purpose
        expect(syncedExpenseData.debitLine.memo).to.contain(selectedData.merchantName);
        expect(syncedExpenseData.debitLine.memo).to.contain(spenderName);
        expect(syncedExpenseData.debitLine.memo).to.contain(selectedData.purpose);

        // Validate Subsidiary is coming across correctly
        expect(syncedExpenseData.subsidiary).to.equal(selectedData.selectedSubsidiary);

        // Validate Department matches Cost Center
        expect(syncedExpenseData.debitLine.department.refName).to.contain(
          selectedData.selectedCostCenter.name,
        );
        expect(syncedExpenseData.creditLine.department.refName).to.contain(
          selectedData.selectedCostCenter.name,
        );

        // Validate Location is coming across correctly
        expect(syncedExpenseData.debitLine.location.refName).to.contain(
          selectedData.selectedLocation,
        );
        expect(syncedExpenseData.creditLine.location.refName).to.contain(
          selectedData.selectedLocation,
        );

        // Validate a Custom Segment is coming across correctly
        expect(syncedExpenseData.debitLine.cseg4.refName).to.equal(
          selectedData.selectedCustomSegment,
        );
        expect(syncedExpenseData.creditLine.cseg4.refName).to.equal(
          selectedData.selectedCustomSegment,
        );

        // Validate a Custom List using a Transaction Line Field is coming across correctly
        expect(syncedExpenseData.debitLine.custcol2.refName).to.equal(
          selectedData.selectedCustomList,
        );
        expect(syncedExpenseData.creditLine.custcol2.refName).to.equal(
          selectedData.selectedCustomList,
        );
      });

      it("should export personal expense with negative amount and confirm that accounts are reversed", async () => {
        const selectAmount = -5;
        const setupExpense = await new SetupExpensesForERP(
          environment,
          orgID,
          ctx,
        ).setupPersonalExpense(
          crToken,
          fmToken,
          spenderCardToken,
          selectAmount.toFixed(2),
          connectorSettings,
        );

        const { selectedData } = setupExpense;
        const { expenseID } = setupExpense;

        await ExportHelper.syncWithExpenseByIDWithERP({ environment, fmToken, expenseID });

        const syncedExpenseData = await netsuiteTestClient.getSyncedExpenseData(
          ctx,
          netsuiteAccount,
          selectedData.merchantName,
        );

        // Confirm accounts are reversed
        const erpConfigResponse = await ExportHelper.getERPConfiguration(environment, fmToken);
        const { exportSettings } = erpConfigResponse?.data ?? {};
        const businessExpenseAccountExternalID =
          exportSettings.businessExpenses.accountToCredit.externalID;
        const personalExpenseAccountExternalID =
          exportSettings.personalExpenses.accountToCredit.externalID;
        expect(syncedExpenseData.debitLine.account.id).to.equal(businessExpenseAccountExternalID);
        expect(syncedExpenseData.creditLine.account.id).to.equal(personalExpenseAccountExternalID);
      });
    });

    describe("OOP expenses", () => {
      beforeAll(async () => {
        await updateExportType(
          environment,
          fmToken,
          erpExportType.journalEntry,
          erpExpensesType.reimbursableExpenses,
          erpConnectorType.netsuite,
        );
      });

      it("should export OOP expense and check that all fields match", async () => {
        const selectAmount = 7;
        const setupExpense = await new SetupExpensesForERP(environment, orgID, ctx).setupOOPExpense(
          fmToken,
          sp1Token,
          selectAmount.toFixed(2),
          connectorSettings,
        );

        const { selectedData } = setupExpense;
        const { expenseID } = setupExpense;

        await ExportHelper.syncWithExpenseByIDWithERP({ environment, fmToken, expenseID });

        const syncedExpenseData = await netsuiteTestClient.getSyncedExpenseData(
          ctx,
          netsuiteAccount,
          selectedData.merchantName,
        );

        // Validate the Credit Account is the one selected for Reimbursable Expense in the Export Configuration
        const erpConfigResponse = await ExportHelper.getERPConfiguration(environment, fmToken);
        const { exportSettings } = erpConfigResponse?.data ?? {};
        const reimbursableExpenseAccountExternalID =
          exportSettings.reimbursableExpenses.accountToCredit.externalID;
        expect(syncedExpenseData.creditLine.account.id).to.equal(
          reimbursableExpenseAccountExternalID,
        );

        // Validate the Debit Account comes from the expense - expense type
        expect(syncedExpenseData.debitLine.account.refName).to.equal(
          `${selectedData.selectedExpenseType.glCode.code} ${selectedData.selectedExpenseType.name}`,
        );

        // Confirm Amounts and totals are correct
        expect(syncedExpenseData.creditLine.credit).to.equal(selectAmount);
        expect(syncedExpenseData.debitLine.debit).to.equal(selectAmount);

        // Confirm Memo field contains:
        // Merchant, Employee, Business Purpose
        expect(syncedExpenseData.debitLine.memo).to.contain(selectedData.merchantName);
        expect(syncedExpenseData.debitLine.memo).to.contain(spenderName);
        expect(syncedExpenseData.debitLine.memo).to.contain(selectedData.purpose);

        // Validate Subsidiary is coming across correctly
        expect(syncedExpenseData.subsidiary).to.equal(selectedData.selectedSubsidiary);

        // Validate Department matches Cost Center
        expect(syncedExpenseData.debitLine.department.refName).to.contain(
          selectedData.selectedCostCenter.name,
        );
        expect(syncedExpenseData.creditLine.department.refName).to.contain(
          selectedData.selectedCostCenter.name,
        );

        // Validate Location is coming across correctly
        expect(syncedExpenseData.debitLine.location.refName).to.contain(
          selectedData.selectedLocation,
        );
        expect(syncedExpenseData.creditLine.location.refName).to.contain(
          selectedData.selectedLocation,
        );

        // Validate a Custom Segment is coming across correctly
        expect(syncedExpenseData.debitLine.cseg4.refName).to.equal(
          selectedData.selectedCustomSegment,
        );
        expect(syncedExpenseData.creditLine.cseg4.refName).to.equal(
          selectedData.selectedCustomSegment,
        );

        // Validate a Custom List using a Transaction Line Field is coming across correctly
        expect(syncedExpenseData.debitLine.custcol2.refName).to.equal(
          selectedData.selectedCustomList,
        );
        expect(syncedExpenseData.creditLine.custcol2.refName).to.equal(
          selectedData.selectedCustomList,
        );
      });

      it("should export OOP expense with negative amount and confirm that accounts are reversed", async () => {
        const selectAmount = -5;
        const setupExpense = await new SetupExpensesForERP(environment, orgID, ctx).setupOOPExpense(
          fmToken,
          sp1Token,
          selectAmount.toFixed(2),
          connectorSettings,
        );

        const { selectedData } = setupExpense;
        const { expenseID } = setupExpense;

        await ExportHelper.syncWithExpenseByIDWithERP({ environment, fmToken, expenseID });

        const syncedExpenseData = await netsuiteTestClient.getSyncedExpenseData(
          ctx,
          netsuiteAccount,
          selectedData.merchantName,
        );

        // Confirm accounts are reversed
        const erpConfigResponse = await ExportHelper.getERPConfiguration(environment, fmToken);
        const { exportSettings } = erpConfigResponse?.data ?? {};
        const reimbursableExpenseAccountExternalID =
          exportSettings.reimbursableExpenses.accountToCredit.externalID;
        expect(syncedExpenseData.debitLine.account.id).to.equal(
          reimbursableExpenseAccountExternalID,
        );
        expect(syncedExpenseData.creditLine.account.refName).to.equal(
          `${selectedData.selectedExpenseType.glCode.code} ${selectedData.selectedExpenseType.name}`,
        );
      });
    });

    describe("Vendor Bill - Reimbursable Expenses", () => {
      let spExpense: Awaited<ReturnType<typeof createAndSyncExpenseWithAmount>>;

      beforeAll(async () => {
        await updateExportType(
          environment,
          fmToken,
          erpExportType.vendorBill,
          erpExpensesType.reimbursableExpenses,
          erpConnectorType.netsuite,
        );

        spExpense = await createAndSyncExpenseWithAmount(156);
      });

      it("should match all fields", async () => {
        // Validate the Header Account is the one configured for Reimbursable Expenses
        const erpConfigResponse = await ExportHelper.getERPConfiguration(environment, fmToken);
        const { exportSettings } = erpConfigResponse?.data ?? {};
        const reimbursableExpenseAccountExternalID =
          exportSettings.reimbursableExpenses.accountToCredit.code;
        // we've configured them to be equal to the expense type this time
        expect(reimbursableExpenseAccountExternalID).to.equal(connectorSettings.expenseTypeCode);

        // Validate the Line Item Account comes from the expense - expense type
        expect(spExpense.syncedExpenseData.accountRefName).to.contain(
          connectorSettings.expenseTypeCode,
        );

        // Confirm Vendor = Employee Name
        expect(spExpense.syncedExpenseData.entityRefName).to.equal(spenderName);

        // Confirm Memo field contains: Merchant, Employee, Business Purpose
        expect(spExpense.syncedExpenseData.memo).to.contain(spExpense.selectedData.merchantName);
        expect(spExpense.syncedExpenseData.memo).to.contain(spenderName);
        expect(spExpense.syncedExpenseData.memo).to.contain(spExpense.selectedData.purpose);

        // Validate Subsidiary is coming across correctly
        expect(spExpense.syncedExpenseData.subsidiary?.name).to.equal(
          spExpense.selectedData.selectedSubsidiary,
        );

        // Validate Department matches Cost Center
        expect(spExpense.syncedExpenseData.department).to.contain(
          spExpense.selectedData.selectedCostCenter.name,
        );

        // Validate Location is coming across correctly
        expect(spExpense.syncedExpenseData.location?.name).to.equal(
          spExpense.selectedData.selectedLocation,
        );

        // Validate a Custom Segment is coming across correctly
        expect(spExpense.syncedExpenseData.selectedCustomSegment).to.equal(
          spExpense.selectedData.selectedCustomSegment,
        );

        // Validate a Custom List using a Transaction Line Field is coming across correctly
        expect(spExpense.syncedExpenseData.selectedCustomList).to.equal(
          spExpense.selectedData.selectedCustomList,
        );
      });

      it("should add up to all expenses", async () => {
        const secondAmount = 146;
        const spExpense2 = await createAndSyncExpenseWithAmount(secondAmount);
        expect(spExpense2.syncedExpenseData.balance).to.not.equal(
          spExpense.syncedExpenseData.balance,
        );
        expect(spExpense2.syncedExpenseData.balance).to.equal(
          // @ts-expect-error TS18048
          spExpense.syncedExpenseData.balance - secondAmount,
        );
      });

      it("should have separate bill per employee", async () => {
        const fmExpense = await createAndSyncExpenseWithAmount(201, { targetUserToken: fmToken });

        // Confirm each employee has a separate Vendor Bill
        // Do not combine employees in one vendor bill.
        expect(fmExpense.syncedExpenseData.netsuiteTransactionId).to.not.equal(
          spExpense.syncedExpenseData.netsuiteTransactionId,
        );
      });

      it("should handle negative amounts", async () => {
        // Vendor Bills are different from Journal Entries and accept negative bill amounts
        const amount = -147;
        const expense = await createAndSyncExpenseWithAmount(amount);
        expect(expense.syncedExpenseData.amount).to.equal(amount);
      });

      afterAll(async () => {
        await updateExportType(
          environment,
          fmToken,
          erpExportType.journalEntry,
          erpExpensesType.businessExpenses,
          erpConnectorType.netsuite,
        );
      });
    });
  },
);
