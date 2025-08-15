import { z } from "zod";

export const SQSEventRecordBodySchema = z.object({
  Message: z.string(),
});

export const UserSchema = z.object({
  ID: z.string(),
  orgID: z.string(),
  archived: z.boolean().nullish(),
});

export const MessageSchema = z.object({
  data: z.object({
    user: UserSchema,
  }),
});
