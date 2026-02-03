import { z } from "zod";

export const inputSchema = z.object({
  env: z.enum(["stage", "prod"]),
  reimbursementFieldID: z.string().uuid(),
  mileageSectionID: z.string().uuid(),
  dryRun: z.boolean(),
});
