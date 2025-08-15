import { z } from "zod";

export const globalPolicyRunConfigSchema = z.object({
  maxMessagesPerPoll: z.number().positive().optional(),
  visibilityTimeoutSeconds: z.number().positive().optional(),
  waitTimeoutSeconds: z.number().positive().optional(),
  heartBeatTimeout: z.number().positive().optional(),
  maxConcurrency: z.number().positive().optional().default(1),
});
