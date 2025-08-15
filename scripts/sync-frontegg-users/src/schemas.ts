import { z } from "zod";

export const inputSchema = z.object({
  env: z.enum(["stage", "prod"]),
  orgIDs: z.union([z.literal("all"), z.array(z.string().uuid())]),
  frontegg: z.object({
    clientID: z.string().uuid(),
    secret: z.string().uuid(),
  }),
});

export const centerOrganizationSchema = z.object({
  ID: z.string().uuid(),
  name: z.string(),
});

export const centerDynamoUserSchema = z.object({
  ID: z.string(),
  loginID: z.string(),
  archived: z
    .boolean()
    .nullish()
    .transform((value) => value || false),
  orgID: z.string().uuid(),
  firstName: z
    .string()
    .nullish()
    .transform((value) => value || "Unknown"),
  lastName: z
    .string()
    .nullish()
    .transform((value) => value || "Unknown"),
});
