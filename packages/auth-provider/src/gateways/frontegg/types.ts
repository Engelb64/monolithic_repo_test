import type { ILogger } from "@core/logger";

export type FronteggClientDependencies = {
  clientID?: string;
  logger?: ILogger;
  secret?: string;
};
