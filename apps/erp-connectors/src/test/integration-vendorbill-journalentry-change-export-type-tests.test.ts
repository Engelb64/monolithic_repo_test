import AWS, { S3 } from "aws-sdk";
import axios from "axios";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { Services } from "@core/common";
import * as Test from "@core/test-utils";
import { authTestUser, TestCredentials } from "@core/test-utils";

import {
  erpConnectorType,
  erpExpensesType,
  erpExportType,
  getCurrentExportType,
  updateExportType,
} from "./helpers/updateExportConfiguration";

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

let fmToken: string;
let currentType: erpExportType;
let changeToType: erpExportType;
const erpExpensesReimbursableType = erpExpensesType.reimbursableExpenses;
const getchangeToType = (changeType) =>
  changeType === erpExportType.journalEntry ? erpExportType.vendorBill : erpExportType.journalEntry;

const changeType = async () => {
  console.log(`${currentType} should be changed to ${changeToType}`);
  const eprExportConfigStatusCode = await updateExportType(
    environment,
    fmToken,
    changeToType,
    erpExpensesReimbursableType,
    erpConnectorType.netsuite,
  );
  const changedType = await getCurrentExportType(environment, fmToken, erpExpensesReimbursableType);
  expect(eprExportConfigStatusCode).equal(204);
  console.log(`${changedType} should be equal to ${changeToType}`);
  expect(changeToType).equal(changedType);
};

describe(
  'Netsuite "vendorBill"-"journalEntry" change export type',
  {
    // FIXME: These work in dev with the old credentials, but never worked in stage after the migration to core
    skip: true,
    timeout: 50_000,
    retry: 2,
  },
  () => {
    beforeAll(async () => {
      const fmUser = await authTestUser(ctx, TestCredentials.erpconnectors.netsuiteFM);
      Test.log(`FM's login ID is ${fmUser.loginID}.`);
      fmToken = fmUser.accessToken;
    }, 50000);

    beforeEach(async () => {
      currentType = await getCurrentExportType(environment, fmToken, erpExpensesReimbursableType);
      changeToType = getchangeToType(currentType);
    });

    it("should return 204 and the exportType should be changed", async () => {
      await changeType();
    });

    it("should return 204 and the exportType should be changed back", async () => {
      await changeType();
    });
  },
);
