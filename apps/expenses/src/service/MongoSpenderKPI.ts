import type { Document, Filter } from "mongodb";

import type { IContext } from "@core/common";
import { transformToMongoID } from "@core/mongo";

import { MongoExpense } from "./MongoExpense";
import type { ISpendKPIFacet, ResultSpenderKPI } from "./Types";
import { isASplit, isNotASplit, readyToViewOnExpenseHub } from "./viewMongoQueries";

export default class MongoSpenderKPI {
  static getResponseBody = async ({
    baseQuery,
    ctx,
    spanName,
    viewID,
  }: {
    baseQuery: Filter<Document>[];
    ctx: IContext;
    spanName: string;
    viewID: string;
  }): Promise<ResultSpenderKPI> => {
    const mongo = new MongoExpense(ctx);
    const result = await mongo.aggregate<ISpendKPIFacet>(baseQuery, `${spanName}.${viewID}`);

    if (!result?.[0]?.notSplits?.length && !result?.[0]?.splits?.length) {
      return {
        statusCode: 404,
        responseBody: {
          ID: viewID,
          amount: 0,
          currencyCode: "USD",
          expenseCount: 0,
          transactionCount: 0,
        },
      };
    }

    let totalAmount = 0;
    let totalExpenseCount = 0;

    if (result[0].notSplits[0]) {
      totalAmount += result[0].notSplits[0].amount;
      totalExpenseCount += result[0].notSplits[0].expenseCount;
    }

    if (result[0].splits[0]) {
      totalAmount += result[0].splits[0].amount;
      totalExpenseCount += result[0].splits[0].expenseCount;
    }

    return {
      statusCode: 200,
      responseBody: {
        ID: viewID,
        amount: totalAmount,
        currencyCode: "USD",
        expenseCount: totalExpenseCount,
        transactionCount: totalExpenseCount,
      },
    };
  };

  static getBaseQuery = ({
    filterQuery,
    orgID,
    statuses,
    transferStatusStage,
    viewQuery,
  }: {
    filterQuery: Filter<Document> | null;
    orgID: string;
    transferStatusStage: Filter<Document>[];
    viewQuery: Filter<Document>;
    statuses?: string[];
  }): Filter<Document>[] => [
    {
      $match: {
        "_id.orgID": transformToMongoID(orgID),
        isTransactionSettled: true,
        _deleted: null,
        ...(statuses?.length
          ? {
              status:
                statuses.length === 1
                  ? statuses[0]
                  : {
                      $in: statuses,
                    },
            }
          : {}),
        ...readyToViewOnExpenseHub,
        ...viewQuery,
      },
    },
    ...transferStatusStage,
    {
      $unwind: {
        path: "$splits",
        includeArrayIndex: "splitIndex",
        preserveNullAndEmptyArrays: true,
      },
    },
    ...(filterQuery?.$and?.length ? [{ $match: filterQuery }] : []),
    {
      $facet: {
        notSplits: [
          {
            $match: {
              $or: [
                {
                  areSplitsInDraft: {
                    $ne: false,
                  },
                },
                isNotASplit,
              ],
            },
          },
          {
            $group: {
              _id: "$_id",
              amount: {
                $first: "$amount",
              },
              currencyCode: {
                $first: "$currencyCode",
              },
            },
          },
          {
            $group: {
              _id: "$currencyCode",
              amount: {
                $sum: "$amount",
              },
              expenseCount: {
                $count: {},
              },
            },
          },
        ],
        splits: [
          {
            $match: {
              $and: [
                {
                  areSplitsInDraft: {
                    $ne: true,
                  },
                },
                isASplit,
              ],
            },
          },
          {
            $group: {
              _id: "$splits.ID",
              amount: {
                $first: "$splits.amount",
              },
              currencyCode: {
                $first: "$currencyCode",
              },
            },
          },
          {
            $group: {
              _id: "$currencyCode",
              amount: {
                $sum: "$amount",
              },
              expenseCount: {
                $count: {},
              },
            },
          },
        ],
      },
    },
  ];
}
