import { z } from "zod";

export const InputSchema = z.object({
  ID: z.string(),
  orgID: z.string(),
  type: z.enum(["card", "card-request"]),
});
