import {
  CostCenters,
  type IExpense,
  type IExpenseType,
  type IGeneralLedgerAccount,
  type IMerchant,
} from "@core/center-sdk";
import type { IContext } from "@core/common";
import * as Test from "@core/test-utils";

import type { TCreateExpense } from "../types/TCreateExpense";
import type { TCreateTransaction } from "../types/TCreateTransaction";

export const ExpensesMockTestClient = {
  async createSyntheticBusinessExpense(
    environment: string,
    token: string,
    data: TCreateTransaction,
  ) {
    const request = {
      method: "POST",
      url: "/utils/v3.0/synthetic/webhook",
      data,
    };
    const response = await Test.callAPI<{ idMatchNumber: string }>(environment, token, request);

    const {
      data: { idMatchNumber },
    } = response;

    return idMatchNumber;
  },

  async createSyntheticOOPExpense(environment: string, token: string): Promise<string> {
    const data: TCreateExpense = {
      isMileage: false,
      dateTime: new Date().toISOString(),
      isOOP: true,
    };

    const request = {
      method: "POST",
      url: "/expenses/v3.0",
      data,
    };

    const response = await Test.callAPI<{ ID: string }>(environment, token, request);
    const {
      data: { ID: expenseID },
    } = response;

    return expenseID;
  },

  async getUnsubmittedExpenseByMerchant(environment: string, token: string, merchantName: string) {
    const request = {
      method: "GET",
      url: `/expenses/v3.0/view/fm-unsubmitted?limit=1&sort=postedDateTime|desc&filter=merchant.name[contains]:"${merchantName}"`,
    };
    const response = await Test.callAPI<{ items: IExpense[] }>(environment, token, request);

    const {
      data: {
        items: [expense],
      },
    } = response;

    return expense!;
  },

  async approveExpense(environment: string, token: string, expenseId: string) {
    const request = {
      method: "PUT",
      url: `/expenses/v3.0/${expenseId}/status?prioritizerole=FM`,
      data: {
        status: "approved",
      },
    };
    return Test.callAPI(environment, token, request);
  },

  // eslint-disable-next-line max-params
  async updateExpense(environment: string, token: string, expenseId: string, data: unknown) {
    const request = {
      method: "PUT",
      url: `/expenses/v3.0/${expenseId}`,
      data,
    };
    return Test.callAPI(environment, token, request);
  },

  async getExternalExpenseTypes(environment: string, token: string) {
    const requestExpenseTypes = {
      method: "GET",
      url: "/expenses/v3.0/expensetypes",
    };
    const requestGLCodes = {
      method: "GET",
      url: "/generalledger/v3.0?limit=5000",
    };
    const [
      { data: expenseTypes },
      {
        data: { items: glCodes },
      },
    ] = await Promise.all([
      Test.callAPI<IExpenseType[]>(environment, token, requestExpenseTypes),
      Test.callAPI<{ items: IGeneralLedgerAccount[] }>(environment, token, requestGLCodes),
    ]);

    const externalGLCodesMap = glCodes.reduce((acc, currentValue) => {
      if (currentValue.externalID && currentValue.ID) {
        acc[currentValue.ID] = true;
      }

      return acc;
    }, {});

    return expenseTypes.filter((expenseType) => externalGLCodesMap[expenseType.glCodeID]);
  },

  async getExternalCostCenters(ctx: IContext) {
    const response = await CostCenters.get(ctx, { archived: false });
    return response.filter(({ externalID }) => externalID);
  },

  async getMerchantList(environment: string, token: string) {
    const request = {
      method: "GET",
      url: "/merchants/v3.0",
    };
    const {
      data: { items: merchants },
    } = await Test.callAPI<{ items: IMerchant[] }>(environment, token, request);

    return merchants;
  },
};
