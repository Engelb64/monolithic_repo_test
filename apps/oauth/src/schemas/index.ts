import { z } from "zod";

export const fronteggUserTokenPayloadSchema = z.object({
  type: z.literal("userToken"),
  metadata: z.record(z.string()),
  tenantId: z.string(),
});
