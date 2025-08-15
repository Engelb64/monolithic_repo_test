import { z } from "zod";

import { ITravelArrangerScope, ITravelArrangerUserTypes } from "@core/common";

export const inputSchema = z.object({
  env: z.enum(["stage", "prod"]),
  orgIDs: z.union([z.literal("all"), z.array(z.string().uuid())]),
});

export const organizationSchema = z.object({
  ID: z.string().uuid(),
  name: z.string(),
});

export const userSchema = z.object({
  ID: z.string(),
  roles: z.array(z.string()),
  integrationInfo: z
    .object({
      spotnana: z.object({
        externalID: z.string(),
      }),
    })
    .nullish(),
  travelArrangerOf: z
    .array(
      z.union([
        z.object({
          ID: z.string(),
        }),
        z.string(),
      ]),
    )
    .nullish(),
  travelArrangerOfInfo: z
    .object({
      userType: z.nativeEnum(ITravelArrangerUserTypes),
      costCenters: z
        .array(
          z.object({
            ID: z.string(),
            name: z.string(),
          }),
        )
        .nullish(),
      scope: z.nativeEnum(ITravelArrangerScope).nullish(),
    })
    .nullish(),
});
