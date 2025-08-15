import { z } from "zod";

import { Env } from "@core/common";

export const ScriptInputSchema = z.object({
  env: z.nativeEnum(Env),
  orgIDs: z.union([z.literal("all"), z.array(z.string().uuid())]),
  roleIDs: z.union([z.literal("all"), z.array(z.string())]),
  parallelism: z.number().int().positive(),
});

export const UserRecordSchema = z.object({
  key: z.string(),
  roles: z.array(z.string()).default([]),
  orgID: z.string().default("Unknown"),
  firstName: z.string().default("Unknown"),
  lastName: z.string().default("Unknown"),
  avatarBackgroundColor: z.string().nullish().default(null),
  archived: z.boolean().default(false),
});
