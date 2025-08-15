import type { z } from "zod";

import type { inputSchema } from "./schemas";

export type ScriptInput = z.infer<typeof inputSchema>;

export type Field = {
  defaultValue: string;
  name: string;
};
