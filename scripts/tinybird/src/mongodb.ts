import type { Document, Filter } from "mongodb";

import { REVIEWED_STATUSES, type IExpense } from "@core/center-sdk";
import type { IContext } from "@core/common";
import { MongoInstance, toDate, transformToMongoID } from "@core/mongo";

import { MongoExpenseTransformer } from "../../../apps/expenses/src/service/MongoExpenseTransformer";

let mongoInstance: MongoInstance;

type GetExpensesParams = {
  executionStartDate: string;
  sinceDate: string;
  limit: number;
  orgID: string;
  skip: number;
};

export const getMongo = (ctx: IContext): MongoInstance => {
  if (mongoInstance) {
    return mongoInstance;
  }
  mongoInstance = new MongoInstance(ctx, "Center");

  return mongoInstance;
};

export const getExpenses = async (
  ctx: IContext,
  params: GetExpensesParams,
): Promise<IExpense[]> => {
  const { orgID, executionStartDate, skip, limit, sinceDate } = params;
  const mongo = getMongo(ctx);
  const transformer = new MongoExpenseTransformer(ctx);
  const wrapper = await mongo.getWrapper("Expense", transformer);

  const postedDateTime: Document = { $lte: toDate(executionStartDate) };

  if (sinceDate) {
    postedDateTime.$gte = toDate(new Date(sinceDate).toISOString());
  }

  const matchQuery: Filter<Document> = {
    "_id.orgID": transformToMongoID(orgID),
    isTransactionSettled: true,
    _deleted: null,
    postedDateTime,
    rejectedDateTime: { $exists: false },
    $and: [
      {
        $or: [
          {
            isOOP: false,
          },
          {
            status: {
              $in: REVIEWED_STATUSES,
            },
          },
        ],
      },
      {
        $or: [
          {
            "fields.travel.booking.type": {
              $in: ["vehicleRental", "hotel", "airfare"],
            },
          },
          {
            $and: [{ "fields.travel.booking.type": "misc" }, { "merchant.categoryCode": "4121" }],
          },
        ],
      },
    ],
  };

  const pipeline = [
    { $match: matchQuery },
    { $sort: { postedDateTime: 1 } },
    { $skip: skip },
    { $limit: limit },
  ];
  const result = await wrapper.getAggregationCursor(pipeline);
  const expenses = await result.map((e) => transformer.fromMongoDoc(e)).toArray();
  return expenses.filter(Boolean) as IExpense[];
};

export const getExpensesCount = async (
  ctx: IContext,
  params: Pick<GetExpensesParams, "orgID" | "executionStartDate" | "sinceDate">,
) => {
  const { orgID, executionStartDate, sinceDate } = params;

  const mongo = getMongo(ctx);
  const transformer = new MongoExpenseTransformer(ctx);
  const wrapper = await mongo.getWrapper("Expense", transformer);

  const postedDateTime: Document = { $lte: toDate(executionStartDate) };

  if (sinceDate) {
    postedDateTime.$gte = toDate(new Date(sinceDate).toISOString());
  }

  const matchQuery: Filter<Document> = {
    "_id.orgID": transformToMongoID(orgID),
    isTransactionSettled: true,
    _deleted: null,
    postedDateTime,
    rejectedDateTime: { $exists: false },
    $and: [
      {
        $or: [
          {
            isOOP: false,
          },
          {
            status: {
              $in: REVIEWED_STATUSES,
            },
          },
        ],
      },
      {
        $or: [
          {
            "fields.travel.booking.type": {
              $in: ["vehicleRental", "hotel", "airfare"],
            },
          },
          {
            $and: [{ "fields.travel.booking.type": "misc" }, { "merchant.categoryCode": "4121" }],
          },
        ],
      },
    ],
  };

  const pipeline = [{ $match: matchQuery }, { $count: "totalDocuments" }];
  const result = await wrapper.aggregateArray(pipeline);
  return result.length > 0 ? result[0]?.totalDocuments : 0;
};
