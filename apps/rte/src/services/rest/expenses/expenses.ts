import { z } from "zod";

export const spendKPISchema = z.object({
  ID: z.string(),
  amount: z.number(),
  currencyCode: z.string().optional(),
  expenseCount: z.number(),
  transactionCount: z.number(),
});

export type SpendKPI = z.infer<typeof spendKPISchema>;
