import type { z } from "zod";

import type { inputSchema, organizationSchema, userSchema } from "./schemas";

export type ScriptInput = z.infer<typeof inputSchema>;

export type Organization = z.infer<typeof organizationSchema>;

export type User = z.infer<typeof userSchema>;
