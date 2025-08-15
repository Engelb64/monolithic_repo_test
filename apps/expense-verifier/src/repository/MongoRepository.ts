import type { DateTime } from "luxon";

import type { IExpense } from "@core/center-sdk";
import type { IContext } from "@core/common";
import {
  MongoInstance,
  NoOrgDefaultTransformer,
  transformToMongoID,
  type MongoWrapper,
} from "@core/mongo";

import { ExpenseRepository } from "./ExpenseRepository";

export class MongoRepository extends ExpenseRepository {
  private static instance: MongoInstance | undefined = undefined;
  private wrapper: MongoWrapper<IExpense> | undefined;

  private static getInstance(ctx: IContext): MongoInstance {
    if (!this.instance) {
      this.instance = new MongoInstance(ctx, "Center");
    }
    this.instance.setCtx(ctx);
    return this.instance;
  }

  public static async closeInstance() {
    this.instance = undefined;
    await MongoInstance.close();
  }

  private async getWrapper(ctx: IContext): Promise<MongoWrapper> {
    if (!this.wrapper) {
      const instance = MongoRepository.getInstance(ctx);
      const transformer = new NoOrgDefaultTransformer(ctx);
      this.wrapper = (await instance.getWrapper("Expense", transformer)) as MongoWrapper<IExpense>;
    }
    return this.wrapper;
  }

  public async getExpensesByTransactionID(
    ctx: IContext,
    orgID: string,
    transactionID: string,
  ): Promise<IExpense[]> {
    ctx.logger.info(`Mongo: verifying expense for transactionID: ${transactionID} in org ${orgID}`);
    const wrapper = await this.getWrapper(ctx);
    return await (wrapper.aggregateArray([{ $match: { transactionID } }]) as Promise<IExpense[]>);
  }

  public async getSpendAmountByDateRange({
    ctx,
    startDate,
    endDate,
    orgID,
  }: {
    ctx: IContext;
    endDate: DateTime;
    orgID: string;
    startDate: DateTime;
  }): Promise<{ amount: number; totalCount: number } | undefined> {
    ctx.logger.info(
      `Mongo: verifying org spend from ${startDate.toISO()} to ${endDate.toISO()} for orgID ${orgID}`,
    );
    const query = [
      {
        $match: {
          "_id.orgID": transformToMongoID(orgID),
          postedDateTime: {
            $gte: new Date(new Date(startDate.toJSDate()).toISOString()),
            $lte: new Date(new Date(endDate.toJSDate()).toISOString()),
          },
          isOOP: false,
          isTransactionSettled: true,
        },
      },
      {
        $group: {
          _id: "$orgID",
          amount: {
            $sum: "$amount",
          },
          totalCount: {
            $count: {},
          },
        },
      },
      {
        $project: {
          _id: 0,
        },
      },
    ];
    const wrapper = await this.getWrapper(ctx);
    const result = await (wrapper.aggregateArray(query) as Promise<
      { amount: number; totalCount: number }[] | undefined
    >);
    return result?.[0];
  }
}
