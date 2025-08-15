import type { IDynamoClient } from "./IDynamoClient";

export type ILogger = {
  error: (message: string, meta?: any) => void;
  info: (message: string, meta?: any) => void;
  warn: (message: string, meta?: any) => void;
};

export type IContext = {
  env: string;
  dynamoClient?: IDynamoClient;
  logger?: ILogger;
};
