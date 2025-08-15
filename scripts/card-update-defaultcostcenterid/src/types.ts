import type { z } from "zod";

import type { CardholderInfoSchema, CardInfoSchema, ScriptInputSchema } from "./schemas";

export type ScriptInput = z.infer<typeof ScriptInputSchema>;

export type CardInfo = z.infer<typeof CardInfoSchema>;

export type CardholderInfo = z.infer<typeof CardholderInfoSchema>;
