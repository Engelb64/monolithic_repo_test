import { z } from "zod";

import { getPaginatedResponseSchema } from "../schemas";

export const billingAddressSchema = z.object({
  address: z.string().optional(),
  address2: z.string().optional(),
  city: z.string().optional(),
  country: z.string().optional(),
  postalCode: z.string().optional(),
  state: z.string().optional(),
});

export const userSchema = z.object({
  ID: z.string(),
  firstName: z.string(),
  lastName: z.string(),
  fullName: z.string(),
  loginRestricted: z.boolean().optional(),
  billingAddress: billingAddressSchema.optional(),
});

export const usersPaginatedResponseSchema = getPaginatedResponseSchema(userSchema);

export type User = z.infer<typeof userSchema>;

export type UsersPaginatedResponse = z.infer<typeof usersPaginatedResponseSchema>;
