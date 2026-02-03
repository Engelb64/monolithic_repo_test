import { z } from "zod";

export const PaginatedResponseMetaSchema = z.object({
  first: z.string().nullable(),
  next: z.string().nullable(),
  previous: z.string().nullable(),
  limit: z.number().nullable(),
  offset: z.string().nullable(),
  previousOffset: z.string().nullable(),
  totalItems: z.number().optional(),
});

export type IPaginatedResponseMeta = z.infer<typeof PaginatedResponseMetaSchema>;
