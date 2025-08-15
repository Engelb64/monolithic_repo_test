import type { AxiosRequestConfig } from "axios";

import type { IContext } from "@core/common";

import { BaseURLs } from "./BaseURLs";

type GenerateSyntheticExpensesInput = {
  accessToken: string;
  orgID: string;
  sampleData: unknown;
};

export class ToolsRequests {
  static generateSyntheticExpenses(
    ctx: IContext,
    { accessToken, orgID, sampleData }: GenerateSyntheticExpensesInput,
  ): AxiosRequestConfig {
    const baseURL = BaseURLs[ctx.env.toLowerCase()];

    return {
      method: "POST",
      url: `${baseURL}/tools/v3.0/test-org/${orgID}/expenses`,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      data: sampleData,
    };
  }
}
