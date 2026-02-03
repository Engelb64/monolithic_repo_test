import type { ILogger } from "@core/logger";

export type LegacyContext = {
  accessToken: string;
  env: string;
  logger: ILogger;
};
