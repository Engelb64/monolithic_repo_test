import { z } from "zod";

export const inputSchema = z.object({
  env: z.enum(["stage", "prod"]),
  dryRun: z.boolean(),
  orgIDs: z.union([z.literal("all"), z.array(z.string().uuid())]),
  frontegg: z.object({
    clientID: z.string().uuid(),
    secret: z.string().uuid(),
  }),
});
