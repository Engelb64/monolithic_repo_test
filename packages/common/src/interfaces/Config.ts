export enum Env {
  /** @deprecated Hopefully only used for unit tests. Do we even still deploy dev resources? */
  dev = "dev",
  stage = "stage",
  prod = "prod",
}

export type TEnvConfig = {
  [key in Env]: IConfig;
};

export type TQueueConfig = {
  cardsSync: string;
  globalPolicyRun: string;
  importer: string;
  jobIn: string;
};

export type IConfigs = Record<string, IConfig> & TEnvConfig;

export type IConfig = {
  region: string;
  buckets?: Record<string, string>;
  cognitoUserPools?: Record<string, string>;
  env?: Env;
  lambdas?: Record<string, string>;
  platformARNs?: Record<string, string>;
  queues?: TQueueConfig;
  stepFunctions?: Record<string, string>;
  tables?: Record<string, string>;
  uris?: Record<string, string>;
};
