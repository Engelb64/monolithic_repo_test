import { z } from "zod";

export const ScriptInputSchema = z.object({
  env: z.enum(["stage", "prod"]),
  dryRun: z.boolean(),
});

export const CardInfoSchema = z.object({
  cardReferenceID: z.string(),
  cardholderID: z.string(),
});

export const CardholderInfoSchema = z.object({
  key: z.string(),
  defaultCostCenterID: z.string(),
});
