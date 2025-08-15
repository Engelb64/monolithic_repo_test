import { z } from "zod";

import { wrapLambdaHandler, type ILogger } from "@core/logger";

import { MongoExpense } from "../../service/MongoExpense";
import { RepositoryProvider } from "../../service/repository/RepositoryProvider";
import type { MergeExpenseTypeRecommenderDataOptions } from "../../service/Types";
import { getCtxWithBaseValues, getLogger } from "../common";

// Pulling these constants out of the handler allows AWS Lambda to cache them between invocations

const logger: ILogger = getLogger();
const ctx = getCtxWithBaseValues(logger);

const OptionsSchema = z.object({
  days: z.number().optional(),
  orgs: z.array(z.string()).optional(),
});

/**
 * Main handler function for merging expense type recommender data by schedule.
 *
 * @returns - A promise that resolves when the update processing is completed.
 */
async function wrappedHandler(event: unknown): Promise<void> {
  const options: MergeExpenseTypeRecommenderDataOptions = OptionsSchema.parse(event);
  ctx.logger.info("Merging expense type recommender data", { options });
  try {
    await RepositoryProvider.getInstance(ctx).mergeExpenseTypeRecommenderData(options);
  } finally {
    // Safe to ignore errors. We don't want them to interfere with the return value.
    await Promise.allSettled([MongoExpense.closeInstance()]);
  }
}

export const handler = wrapLambdaHandler(wrappedHandler);
