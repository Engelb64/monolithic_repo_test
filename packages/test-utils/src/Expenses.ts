import _ from "lodash";

import type { IExpense, IExpenseCreate } from "@core/center-sdk";
import type { AxiosResponse } from "@core/common";

import { callAPI, Expect } from ".";
import { API } from "./API";

export class Expenses extends API {
  constructor(environment: string, apiVersion: string, accessToken: string) {
    super(environment, apiVersion, "expenses", accessToken);
  }

  async create(body: Partial<IExpenseCreate>): Promise<AxiosResponse<IExpense>> {
    const request = {
      method: "POST",
      url: "/expenses/v3.0",
      data: body,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
    };
    const response = await callAPI<IExpense>(this.environment, "", request);
    Expect.exists(response);
    return response;
  }

  async updateExpense(expense: any, expenseID: string, token: string) {
    const request = {
      method: "PUT",
      url: `/expenses/v3.0/${expenseID}`,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
      data: expense,
    };

    const response = await callAPI(this.environment, token, request);
    return response?.status;
  }

  async submitExpense(expenseID: any, token: string) {
    const request = {
      method: "PUT",
      url: `/expenses/v3.0/${expenseID}`,
      headers: {
        Authorization: `Bearer ${this.accessToken}`,
        Accept: "application/json",
        "User-Agent": "CID Integration Test Client/1.0",
      },
      data: { status: "submitted" },
    };

    const response = await callAPI(this.environment, token, request);
    return response?.status;
  }

  async createExpenseType(name: string, generalLedgerAccountCodeID: string, mccs?: string[]) {
    const request = {
      method: "POST",
      url: "/expenses/v3.0/expensetypes",
      data: {
        name,
        glCodeID: generalLedgerAccountCodeID,
        mccs,
      },
    };

    if (generalLedgerAccountCodeID) _.set(request, "data.glCodeID", generalLedgerAccountCodeID);

    const response = await callAPI(this.environment, this.accessToken, request);

    return response;
  }

  async getExpenseTypes() {
    const request = {
      method: "GET",
      url: "/expenses/v3.0/expensetypes",
    };

    const response = await callAPI(this.environment, this.accessToken, request);

    return response;
  }
}
