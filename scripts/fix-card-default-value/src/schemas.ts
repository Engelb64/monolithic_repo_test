import { z } from "zod";

export const inputSchema = z.object({
  env: z.enum(["stage", "prod"]),
  fieldName: z.string(),
  defaultValue: z.string(),
});
