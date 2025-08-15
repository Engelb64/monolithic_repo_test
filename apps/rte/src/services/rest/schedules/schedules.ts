import { z } from "zod";

export const scheduleTypeSchema = z.enum(["admin-lock", "admin-unlock", "close", "limit-change"]);

export const scheduleSchema = z.object({
  type: scheduleTypeSchema,
  effectiveDate: z.string(),
  endDate: z.string().optional(),
});

export const cardScheduleSchema = scheduleSchema.extend({
  limit: z.number().min(1).optional(),
  originalLimit: z.number().min(1).optional(),
});

export const cardSchedulesBulkInputSchema = z
  .object({
    cardID: z.string(),
    schedules: cardScheduleSchema.array(),
  })
  .array();

export type CardScheduleInput = z.infer<typeof cardScheduleSchema>;

export type CardSchedulesBulkInput = z.infer<typeof cardSchedulesBulkInputSchema>;

export type ScheduleType = z.infer<typeof scheduleTypeSchema>;
