import type { z } from "zod";

import type { AuthProviderClient } from "@core/auth-provider";
import type { IContext } from "@core/common";

import type { inputSchema } from "./schemas";

export type ScriptInput = z.infer<typeof inputSchema>;

export type ScriptDependencies = {
  ctx: IContext;
  fronteggClient: AuthProviderClient;
};
