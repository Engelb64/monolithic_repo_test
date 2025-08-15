import { z } from "zod";

export const inputSchema = z.object({
  env: z.enum(["stage", "prod"]),
  orgID: z.string().uuid(),
  ruleIDs: z.array(z.string().uuid()),
  dryRun: z.boolean(),
  logFile: z.boolean(),
});
