import {
  Expenses as ExpenseService,
  WebhookTransactions,
  type IAirfareDetails,
  type IExpense,
  type IExpenseSummary,
  type ILevel2Data,
  type ILevel2ForEx,
  type ISmartReceiptsRecord,
  type IWebhook,
} from "@core/center-sdk";
import { CIDError, type IContext } from "@core/common";
import { Trace } from "@core/logger";
import { type SQSClient } from "@core/sqs";

type IProbableMatch = {
  expenseID: string;
  score: number;
};

function processLevel2Data(input: {
  allExpenses: IExpense[];
  ctx: IContext;
  expenses: IExpense[];
  l2DataName: string;
  matches: ISmartReceiptsRecord[];
  summary: ISmartReceiptsRecord;
}): ISmartReceiptsRecord[] | void {
  const probable: IProbableMatch[][] = [];
  let numProbable = 0; // probable will be a sparse array so we need to count entries manually

  const { ctx, l2DataName, summary, expenses, allExpenses, matches } = input;
  summary.level2Data[l2DataName].forEach((l2Item, idx) => {
    // Convert to a number, just in case it isn't (most likely cause is malformed test data)
    let total = 0;
    switch (l2DataName) {
      case "airfare":
        total = Number((l2Item as IAirfareDetails).totalFare);
        break;
      case "forex":
        total = Number((l2Item as ILevel2ForEx).postedAmount);
        break;
    }

    if (l2DataName === "airfare" && total === 0 && summary.product[idx]?.price) {
      total = toPennyAmount(summary.product[idx]?.price);
    }
    allExpenses.forEach((expense) => {
      let score = 0;
      const expenseAmount = Number(expense.amount); // Just in case we were given data as a string

      // We don't currently have any other match criteria for airfare,
      // but will soon need to support scenarios where expenses might
      // already have booking/trip data associated with them. Once we
      // need to support those scenarios, replace this comment with
      // checks to boost score, etc.
      if (total === expenseAmount) {
        score += 1;
      }
      if (score > 0) {
        if (!probable[idx]) {
          probable[idx] = [];
          numProbable++;
        }
        probable[idx]?.push({ score, expenseID: expense.ID });
      }
    });
  });
  const seenExpenses = new Set<string>();

  if (numProbable > 0) {
    // 'probable' is sparse, so forEach works better than looping over entries()
    const newMatches: ISmartReceiptsRecord[] = [];
    probable.forEach((probableMatches, idx) => {
      const filtered = probableMatches.filter(({ expenseID }) => !seenExpenses.has(expenseID));
      if (filtered.length == 0) {
        return;
      }
      const sorted = [...filtered].sort((a, b) => a.score - b.score);
      const [best] = sorted;

      if (best) {
        seenExpenses.add(best.expenseID);
        const existingMatch = matches.find((item) => item.ID === best.expenseID);

        if (existingMatch) {
          existingMatch.level2Data[l2DataName] = [summary.level2Data[l2DataName][idx]];
        } else {
          const newSummary = structuredClone(summary);
          newSummary.level2Data[l2DataName] = [summary.level2Data[l2DataName][idx]];
          newMatches.push({
            ...newSummary,
            ID: best.expenseID,
          });
        }
      }
    });
    matches.push(...newMatches);
    // Now that we've matched all the indexes, we can remove the original(s) from the summary.
    summary.level2Data[l2DataName] =
      numProbable === summary.level2Data[l2DataName].length
        ? []
        : summary.level2Data[l2DataName].filter((_, idx) => !probable[idx]);
  } else if (expenses?.length) {
    // This is a weird scenario. We should track this and look at the data to see if it's something we can compensate for.
    const expenseIDs = expenses.map(({ ID }) => ID);
    Trace.exception(
      `expenseMatcher: Failed to match any ${l2DataName} data to expenses. Default to first expense.`,
      {
        extra: { transactionID: summary.idMatchNumber, expenseIDs },
        level: "warning",
      },
    );
    ctx.logger.error(
      `expenseMatcher: Failed to match any ${l2DataName} data to expenses. Default to first expense.`,
      {
        transactionID: summary.idMatchNumber,
        expenseIDs,
      },
    );
    return expenses[0]?.ID
      ? [
          {
            ...summary,
            ID: expenses[0].ID,
            merchantData: { ...expenses[0].merchantData, ...expenses[0].merchant },
            expenseID: expenses[0].ID,
            currencyCode: expenses[0].currencyCode,
          },
        ]
      : [];
  } else {
    return [];
  }

  // Did we have any leftover airfare data or expenses that didn't match?
  const unmatchedExpenses = expenses.filter(({ ID }) => !seenExpenses.has(ID));
  const unmatchedExpenseIDs = unmatchedExpenses.map(({ ID }) => ID);
  if (summary.level2Data[l2DataName].length > 0) {
    if (unmatchedExpenses.length > 0 && unmatchedExpenses[0]?.ID) {
      // How did we fail to match?  We should log this find out.
      ctx.logger.error(
        `expenseMatcher: Failed to match all ${l2DataName} data to expenses. Default to first unmatched expense.`,
        {
          transactionID: summary.idMatchNumber,
          leftover: {
            [l2DataName]: summary.level2Data[l2DataName],
          },
          unmatchedExpenseIDs,
        },
      );
      return [
        {
          ...summary,
          ID: unmatchedExpenses[0]?.ID,
        },
      ];
    } else {
      // We don't know for sure that this will ever happen, so just
      // log it and return the matches we made. The full summary data
      // will be available in earlier logs from this request.
      ctx.logger.error(`expenseMatcher: Leftover ${l2DataName} data after matching all expenses.`, {
        transactionID: summary.idMatchNumber,
        leftover: {
          [l2DataName]: summary.level2Data[l2DataName],
        },
      });
    }
  } else if (unmatchedExpenses.length > 0) {
    // We don't know for sure that this will ever happen, so just log it
    // and return the matches we made. The full summary data will be
    // available in earlier logs from this request.
    ctx.logger.error(`expenseMatcher: Leftover expenses after matching all ${l2DataName} data.`, {
      transactionID: summary.idMatchNumber,
      unmatchedExpenseIDs,
    });
  }

  ctx.logger.verbose(`expenseMatcher: matched ${matches.length} of ${expenses.length} expenses`, {
    matches,
    unmatchedExpenseIDs,
  });

  return matches;
}

/**
 * Given a summary and list of expenses, yield new summaries (potentially with different data) for each expense.
 * E.g. this allows us to spread a single level2 event with multiple airline tickets among the various expenses
 * generated for each individual ticket.
 */
export function consolidateMatchedExpenses(input: {
  allExpenses: IExpense[];
  ctx: IContext;
  expenseSummary: ISmartReceiptsRecord;
  expenses: IExpense[];
}): ISmartReceiptsRecord[] {
  const { ctx, allExpenses, expenses, expenseSummary } = input;
  const matches: ISmartReceiptsRecord[] = [];
  // We'll be modifying summary, so let's grab a copy so we don't alter the original
  const summary = structuredClone(expenseSummary);

  if (!allExpenses?.length) {
    return matches;
  }

  if (summary.level2Data?.airfare?.length && summary.level2Data?.airfare?.length > 0) {
    // Airfare from a single AUTH transaction is spread across multiple
    // settled expenses but the level2 data arrives as a single event on
    // only one of those. We need to split this up and do our best to
    // distribute the flight info across the values provided via
    // `allExpenses`, rather than the `expenses` property (which may have
    // filtered out expenses that settled at different times)
    processLevel2Data({
      ctx,
      l2DataName: "airfare",
      summary,
      expenses,
      allExpenses,
      matches,
    });
  }

  if (summary.level2Data?.forex ?? [].length > 0) {
    processLevel2Data({
      ctx,
      l2DataName: "forex",
      summary,
      expenses,
      allExpenses,
      matches,
    });
  }

  if (matches.length) {
    return matches;
  }

  if (expenses?.length) {
    // Default behavior is to return only the first match. Can we do better than this?
    if (expenses.length > 1) {
      const expenseIDs = expenses.map(({ ID }) => ID);
      ctx.logger.verbose(
        `expenseMatcher: Found ${expenses.length} matching expenses. Default to first expense.`,
        {
          transactionID: summary.idMatchNumber,
          expenseIDs,
        },
      );
    }
    if (expenses[0]?.ID) {
      const data = {
        ...summary,
        ID: expenses[0].ID,
        merchantData: { ...expenses[0].merchantData, ...expenses[0].merchant },
        currencyCode: expenses[0].currencyCode,
      };
      return [
        {
          ...summary,
          ...data,
        },
      ];
    } else {
      return [];
    }
  } else {
    return [];
  }
}

export class ExpenseMatcher {
  public static async match(
    ctx: IContext,
    summary: ISmartReceiptsRecord,
  ): Promise<ISmartReceiptsRecord[]> {
    const { orgID, idMatchNumber } = summary;

    try {
      ctx.logger.info(`expenseMatcher: look up expenses for ${idMatchNumber}`, { summary });
      const expenseResult = await ExpenseService.get(ctx, { transactionid: idMatchNumber }, orgID);
      const expenses: IExpense[] = expenseResult.items || [];
      let webhooks: IWebhook[] = [];
      try {
        webhooks = await WebhookTransactions.getWebhooksByTransactionID(ctx, idMatchNumber);
      } catch (error) {
        // Throw this error so SQS will trigger a retry.
        throw new CIDError(`Could not get webhook transactions for ${idMatchNumber}`, {
          cause: error,
        });
      }
      return ExpenseMatcher.matchExpenses({ ctx, summary, expenses, webhooks });
    } catch (error) {
      // Make properties enumerable for better log details
      const err = CIDError.exposeErrorProperties(error);
      // Note: this will include error.statusCode===404 for a not-found expense.
      // However, not-found really should be an error we want to track. Details
      // will be captured upstream by Sentry.
      ctx.logger.error("expenseMatcher: Error matching the data to an expense", {
        err,
        summary,
      });
      throw err;
    }
  }

  public static matchExpenses(input: {
    ctx: IContext;
    expenses: IExpense[];
    summary: ISmartReceiptsRecord;
    webhooks: IWebhook[];
  }): ISmartReceiptsRecord[] {
    const { ctx, summary, expenses, webhooks } = input;
    const filteredExpenses = ExpenseService.filterExpensesByTransactions(ctx, {
      summary,
      expenses,
      webhooks,
    });

    // We already logged the entire event message, so let's just keep this as verbose
    // to avoid duplicate noise in the logs.
    ctx.logger.verbose("expenseMatcher: matching and filtering expenses", {
      summary,
      expenses,
      filteredExpenses,
    });
    return consolidateMatchedExpenses({
      expenseSummary: summary,
      expenses: filteredExpenses,
      allExpenses: expenses,
      ctx,
    });
  }

  public static async sendToReceiptDataProcessor({
    ctx,
    expenseSummary: summary,
  }: {
    ctx: IContext;
    expenseSummary: ISmartReceiptsRecord | IExpenseSummary;
  }): Promise<void> {
    const record: ISmartReceiptsRecord = summary as ISmartReceiptsRecord;
    try {
      record.hasForex = hasForex(record.level2Data);
      if (record.ID) record.expenseID = record.ID;
      record.event = {
        action: "create",
        dateTime: new Date().toISOString(),
        source: "ExpenseCorrelator",
      };
      const sqsClient: SQSClient = (ctx as any).params?.ReceiptsDataProcessorClient;
      await sqsClient.send({ summary: record });
      ctx.logger.verbose("Sent sqs messages out to for receipts-data-processor", {
        summary: record,
      });
    } catch (err) {
      ctx.logger.error("Error sending SQS message to receipts-dataProcessor", { err });
      throw err;
    }
  }
}

function hasForex(level2Data: ILevel2Data): boolean {
  const l2Forex = level2Data?.forex;
  if (l2Forex?.length && l2Forex[0]) {
    const [forex] = l2Forex;
    const { billingCurrencyCode, foreignCurrencyCode } = forex;
    return (
      !!billingCurrencyCode && !!foreignCurrencyCode && billingCurrencyCode !== foreignCurrencyCode
    );
  }
  return false;
}

function toPennyAmount(amount: string | number | undefined): number {
  const numAmount = Number(amount);
  if (!numAmount) return 0;

  return Number((numAmount * 100).toFixed(0));
}
