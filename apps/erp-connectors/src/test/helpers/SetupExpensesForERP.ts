import _ from "lodash";

import { Forms } from "@core/center-sdk";
import { Utils, type IContext } from "@core/common";
import * as Test from "@core/test-utils";

import type { TCreateTransaction } from "../types/TCreateTransaction";
import { CachedDataRequest } from "./CachedDataRequest";
import { ExpensesMockTestClient } from "./ExpensesMockTestClient";
import { Helper } from "./Helper";

const vendorsField = "vendors";
const projectsField = "projects";
const classesField = "classes";
const entityField = "entity";
const subsidiaryField = "subsidiaries";
const locationField = "locations";
const customSegmentField = "customSegmentOne";
const customListField = "dohickeys";
const businessPurpose = "Integration Test Purpose";

type connectorSettingsType = {
  connectorTypeCode: string;
  costCenterExternalID: string;
  customFields: { name: string; alias?: string; externalID?: string; isRandom?: boolean }[];
  expenseTypeCode: string;
};

export class SetupExpensesForERP {
  private readonly environment: string;
  private readonly ctx: IContext;
  private readonly fieldForTest = [
    subsidiaryField,
    locationField,
    customListField,
    customSegmentField,
    entityField,
    classesField,
    projectsField,
    vendorsField,
  ];

  private orgID: string;

  constructor(environment: string, orgID: string, ctx: IContext) {
    this.environment = environment;
    this.ctx = ctx;
    this.orgID = orgID;
  }

  async setupBusinessExpense(
    crToken,
    fmToken,
    spenderCardToken,
    amount: string,
    connectorSettings: connectorSettingsType,
  ) {
    const merchantName = this.getMerchantName();
    const selectedData = {
      merchantName,
      purpose: null,
    } as Record<string, any>;

    await this.createTransaction(spenderCardToken, amount, crToken, merchantName);

    this.ctx.user.orgID = this.orgID;

    const updateExpenseData = {};

    await this.setSelectedDataAndExpenseRequest(
      fmToken,
      selectedData,
      updateExpenseData,
      connectorSettings,
    );

    await Utils.wait(8000);
    const createdExpense = await ExpensesMockTestClient.getUnsubmittedExpenseByMerchant(
      this.environment,
      fmToken,
      merchantName,
    );
    Test.log(`Unsubmitted business expense found with ID ${createdExpense.ID}`);

    await ExpensesMockTestClient.updateExpense(
      this.environment,
      fmToken,
      createdExpense.ID,
      updateExpenseData,
    );
    Test.log(`Unsubmitted business expense ${createdExpense.ID} updated`);

    await ExpensesMockTestClient.approveExpense(this.environment, fmToken, createdExpense.ID);
    Test.log(`Unsubmitted business expense ${createdExpense.ID} approved`);

    return { selectedData, expenseID: createdExpense.ID };
  }

  async setupPersonalExpense(
    crToken,
    fmToken,
    spenderCardToken,
    amount: string,
    connectorSettings: connectorSettingsType,
  ) {
    const merchantName = this.getMerchantName();
    const selectedData = {
      merchantName,
      purpose: null,
    } as Record<string, any>;

    await this.createTransaction(spenderCardToken, amount, crToken, merchantName);

    this.ctx.user.orgID = this.orgID;

    const updateExpenseData = {
      isPersonal: true,
    };

    await this.setSelectedDataAndExpenseRequest(
      fmToken,
      selectedData,
      updateExpenseData,
      connectorSettings,
    );

    await Utils.wait(8000);
    const createdExpense = await ExpensesMockTestClient.getUnsubmittedExpenseByMerchant(
      this.environment,
      fmToken,
      merchantName,
    );
    Test.log(`Unsubmitted personal expense found with ID ${createdExpense.ID}`);

    await ExpensesMockTestClient.updateExpense(
      this.environment,
      fmToken,
      createdExpense.ID,
      updateExpenseData,
    );
    Test.log(`Unsubmitted personal expense ${createdExpense.ID} updated`);

    await ExpensesMockTestClient.approveExpense(this.environment, fmToken, createdExpense.ID);
    Test.log(`Unsubmitted personal expense ${createdExpense.ID} approved`);

    return { selectedData, expenseID: createdExpense.ID };
  }

  async setupOOPExpense(
    fmToken,
    spToken,
    amount: string,
    connectorSettings: connectorSettingsType,
  ) {
    const selectedData = {
      merchantName: null,
      purpose: null,
    } as Record<string, any>;

    const expenseID = await ExpensesMockTestClient.createSyntheticOOPExpense(
      this.environment,
      spToken,
    );

    this.ctx.user.orgID = this.orgID;

    Test.log(`Unsubmitted OOP expense created with ID ${expenseID}`);

    const updateExpenseData = {
      "fields.forex.originatingCurrency.amountRaw": Number.parseInt(amount) * 100,
      isOOP: true,
    };

    await this.setSelectedDataAndExpenseRequest(
      spToken,
      selectedData,
      updateExpenseData,
      connectorSettings,
    );

    await ExpensesMockTestClient.updateExpense(
      this.environment,
      spToken,
      expenseID,
      updateExpenseData,
    );
    Test.log(`Unsubmitted OOP expense ${expenseID} updated`);

    await ExpensesMockTestClient.approveExpense(this.environment, fmToken, expenseID);
    Test.log(`Unsubmitted OOP expense ${expenseID} approved`);

    return { selectedData, expenseID };
  }

  private async createTransaction(
    spenderCardToken: string,
    amount: string,
    token: string,
    merchantName: string,
  ) {
    const createExpenseData: TCreateTransaction = {
      orgID: this.orgID,
      cardToken: spenderCardToken,
      transactionType: "POST",
      postedAmount: amount,
      acceptLocation: merchantName,
    };
    const transactionID = await ExpensesMockTestClient.createSyntheticBusinessExpense(
      this.environment,
      token,
      createExpenseData,
    );
    Test.log(`Synthetic transaction created with ID ${transactionID}`);
  }

  private async setSelectedDataAndExpenseRequest(
    token: string,
    selectedData: any,
    expenseRequest: any,
    connectorSettings: connectorSettingsType,
  ) {
    const { expenseFields, expenseTypes, costCenters } = await this.getDataForSelection(
      token,
      connectorSettings.connectorTypeCode,
    );

    selectedData.selectedExpenseType = expenseTypes.find(
      (expenseType) => expenseType.glCode.code === connectorSettings.expenseTypeCode,
    );
    selectedData.selectedCostCenter = costCenters.find(
      (constCenter) => constCenter.externalID === connectorSettings.costCenterExternalID,
    );
    selectedData.purpose = businessPurpose;

    expenseRequest.expenseTypeID = selectedData.selectedExpenseType.ID;
    expenseRequest.costCenterID = selectedData.selectedCostCenter.ID;
    expenseRequest.purpose = businessPurpose;

    if (expenseRequest.isOOP) {
      // set merchant for OOP expense
      const merchants = await ExpensesMockTestClient.getMerchantList(this.environment, token);
      const selectMerchant = Helper.getRandomElementFromArray(merchants);
      expenseRequest.merchantID = selectMerchant.ID;
      expenseRequest.merchantName = selectMerchant.name;

      selectedData.merchantName = selectMerchant.name;
    }

    for (const expenseField of expenseFields as any) {
      const customField = _.find(connectorSettings.customFields, [
        "name",
        expenseField.connectorDimension,
      ]);

      if (_.has(customField, "name")) {
        let fieldName;

        // @ts-expect-error TS18048
        if (customField.isRandom === false) {
          fieldName = _.get(
            // @ts-expect-error TS18048
            _.find(expenseField.values, ["externalID", customField.externalID]),
            "name",
          );
        } else {
          fieldName = _.get(Helper.getRandomElementFromArray(expenseField.values), "name");
        }

        expenseRequest[expenseField.property] = fieldName;
        // @ts-expect-error TS2345
        selectedData[Helper.getStringWithPrefix(customField)] = fieldName;
        // @ts-expect-error TS18048
        expenseField.connectorDimension = customField.name;
      }
    }
  }

  getMerchantName() {
    return `Test_${Date.now()}`;
  }

  async getDataForSelection(token: string, connectorTypeCode: string) {
    const cache = CachedDataRequest.getInstance();
    let expenseFields, expenseTypes, costCenters;

    if (cache.getDataByKey(`${this.orgID}_expenseFields`)) {
      expenseFields = cache.getDataByKey(`${this.orgID}_expenseFields`);
    } else {
      expenseFields = await Forms.getExpenseFields(this.ctx, {
        filter: `connectorTypeCode[eq]:${connectorTypeCode};`,
        sort: "",
        insertListItems: true,
        showDeleted: false,
        orgID: this.orgID,
      });
      cache.setDataByKey(`${this.orgID}_expenseFields`, expenseFields);
    }

    if (cache.getDataByKey(`${this.orgID}_expenseTypes`)) {
      expenseTypes = cache.getDataByKey(`${this.orgID}_expenseTypes`);
    } else {
      expenseTypes = await ExpensesMockTestClient.getExternalExpenseTypes(this.environment, token);
      cache.setDataByKey(`${this.orgID}_expenseTypes`, expenseTypes);
    }

    if (cache.getDataByKey(`${this.orgID}_costCenters`)) {
      costCenters = cache.getDataByKey(`${this.orgID}_costCenters`);
    } else {
      costCenters = await ExpensesMockTestClient.getExternalCostCenters(this.ctx);
      cache.setDataByKey(`${this.orgID}_costCenters`, costCenters);
    }

    return { expenseFields, expenseTypes, costCenters };
  }
}
