import * as Test from "@core/test-utils";

import type {
  IAllExportSettings,
  IExportSettings,
} from "../../lib/connectors/base/IImportExportSettings";

export enum erpExportType {
  vendorBill = "vendorBill",
  journalEntry = "journalEntry",
}

export enum erpExpensesType {
  businessExpenses = "businessExpenses",
  personalExpenses = "personalExpenses",
  reimbursableExpenses = "reimbursableExpenses",
}

export enum erpConnectorType {
  netsuite = "netsuite",
  intacct = "intacct",
}

const netSuiteFormsByExportType = {
  [erpExportType.journalEntry]: {
    ID: "100",
    name: "Basic Journal Entry for Center",
  },
  [erpExportType.vendorBill]: {
    ID: "101",
    name: "Basic Vendor Bill for Center",
  },
};

export const getCurrentExportType = async (environment, fmToken, expensesType: erpExpensesType) => {
  const configResponse = await Test.callAPI<{
    exportSettings: IAllExportSettings<IExportSettings>;
  }>(environment, fmToken, {
    method: "GET",
    url: "/erpconnectors/v3.0/configuration",
  });
  return configResponse.data.exportSettings[expensesType].exportType as erpExportType;
};

export const updateExportType = async (
  environment,
  fmToken,
  exportType: erpExportType,
  expensesType: erpExpensesType,
  connectorType: erpConnectorType,
  // eslint-disable-next-line max-params
) => {
  // Get Export config
  const configResponse = await Test.callAPI<{
    exportSettings: IAllExportSettings<IExportSettings>;
  }>(environment, fmToken, {
    method: "GET",
    url: "/erpconnectors/v3.0/configuration",
  });
  const newConfig = configResponse?.data;
  newConfig.exportSettings[expensesType].exportType = exportType;
  if (
    connectorType === erpConnectorType.netsuite &&
    expensesType === erpExpensesType.reimbursableExpenses
  ) {
    newConfig.exportSettings[expensesType].form = netSuiteFormsByExportType[exportType];
  }
  const { possibleExportTypes } = newConfig.exportSettings[expensesType];
  // Update ExportConfig
  if (!possibleExportTypes.find((possibleExportType) => possibleExportType === exportType)) {
    throw new Error(
      `It's not possible to change the Export expense type to ${exportType}, because it's not present in possibleExportTypes for ${expensesType}. possibleExportTypes:${possibleExportTypes}`,
    );
  }
  const response = await Test.callAPI<void>(environment, fmToken, {
    method: "PATCH",
    url: "/erpconnectors/v3.0/configuration",
    data: newConfig,
  });
  return response?.status;
};

export const checkAndChangeExportTypeIfNeeded = async (
  environment,
  fmToken,
  exportType: erpExportType,
  expensesType: erpExpensesType,
  connectorType: erpConnectorType,
  // eslint-disable-next-line max-params
) => {
  let currentExportType = await getCurrentExportType(environment, fmToken, expensesType);
  if (currentExportType !== exportType) {
    await updateExportType(environment, fmToken, exportType, expensesType, connectorType);
    currentExportType = await getCurrentExportType(environment, fmToken, expensesType);
  }
  return currentExportType;
};
