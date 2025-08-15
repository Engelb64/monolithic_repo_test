import { z } from "zod";

export const PaginationSchema = z.object({
  first: z.string().nullable(),
  next: z.string().nullable(),
  offset: z.string().nullable(),
  pages: z.number(),
  previous: z.string().nullable(),
  previousOffset: z.string().nullable(),
  limit: z.number(),
  totalItems: z.number(),
});

export const getPaginatedResponseSchema = <T>(itemSchema: z.ZodType<T>) =>
  z.object({
    items: z.array(itemSchema),
    pagination: PaginationSchema,
  });
