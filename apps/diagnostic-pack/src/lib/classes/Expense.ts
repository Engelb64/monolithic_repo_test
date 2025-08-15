import { DynamoDB } from "aws-sdk";

import type { IExpense } from "@core/center-sdk";
import type { ILogger } from "@core/logger";

import { Request } from "./Request";

export type IExpenseRequest = {
  getByID(expenseID: string): Promise<IExpense | undefined>;
  getByUserID(
    userID: string,
    orgID: string,
    data: Record<string, unknown>,
  ): Promise<Record<string, unknown>>;
  getPolicy(
    policyID: string | undefined,
    orgID: string,
    data: Record<string, unknown>,
  ): Promise<Record<string, unknown>>;
};

export class Expense extends Request implements IExpenseRequest {
  constructor(logger: ILogger) {
    super(logger, "expenses");
  }

  private async getFromDB(expenseID: string): Promise<IExpense | undefined> {
    const { logger, env } = this;
    const dynamoDB = new DynamoDB({
      apiVersion: "2012-08-10",
      region: "us-west-2",
      httpOptions: { timeout: 3000 },
    });

    const params = {
      Key: {
        ID: {
          S: expenseID,
        },
      },
      TableName: `Expenses_${env}`,
    };

    try {
      const data = await dynamoDB.getItem(params).promise();

      return data?.Item && (DynamoDB.Converter.unmarshall(data.Item) as IExpense);
    } catch (error) {
      logger.error("Error getting expense from DB", { error });
      throw error;
    }
  }

  async getByUserID(
    userID: string,
    orgID: string,
    data: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    this.setUser({ ID: userID, orgID });
    data.expenses = await this.get("/v3.0/me").then((res) => res.items);
    return data;
  }

  async getByID(expenseID: string): Promise<IExpense | undefined> {
    // cannot use service as it is require orgID
    // return this.get('/v3.0/{expenseID}/private', { expenseID });

    // so we'll just get that from DB
    return this.getFromDB(expenseID);
  }

  async getPolicy(
    policyID: string | undefined,
    orgID: string,
    data: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    this.setUser({ orgID });

    data.policy = await this.get("/v3.0/policies/{policyID}", { policyID });
    return data;
  }
}
