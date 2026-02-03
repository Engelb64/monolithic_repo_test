import { z } from "zod";

import { PaginatedResponseMetaSchema } from "./pagination";

export const paginatedResponseSchema = <T extends z.ZodTypeAny>(itemSchema: T) =>
  z.object({
    items: z.array(itemSchema),
    pagination: PaginatedResponseMetaSchema,
  });
