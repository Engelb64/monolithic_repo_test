import type { z } from "zod";

import type { centerOrganizationSchema, inputSchema } from "./schemas";

export type Input = z.infer<typeof inputSchema>;

export type CenterOrganization = z.infer<typeof centerOrganizationSchema>;
