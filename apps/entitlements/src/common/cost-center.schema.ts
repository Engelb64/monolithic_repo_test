import { z } from "zod";

export const CostCenterSchema = z.object({
  ID: z.string(),
  name: z.string(),
  archived: z.boolean(),
});

export const CostCentersResponseSchema = z
  .object({
    body: z.array(CostCenterSchema),
  })
  .transform((response) => response.body);
