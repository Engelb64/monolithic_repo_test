import { z } from "zod";

export const ErrorSchema = z.object({
  error: z.string().optional(),
  message: z.union([z.string(), z.array(z.string())]),
  statusCode: z.number(),
});
