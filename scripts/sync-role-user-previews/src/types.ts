import type { z } from "zod";

import type { ScriptInputSchema, UserRecordSchema } from "./schemas";

export type ScriptInput = z.infer<typeof ScriptInputSchema>;

export type UserRecord = z.infer<typeof UserRecordSchema>;
