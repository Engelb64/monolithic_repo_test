import type pulumi from "@pulumi/pulumi";

/**
 * A list of all pulumi projects (aka services).
 */
export const ProjectName = {
  acxScraper: "acx-scraper",
  analytics: "analytics",
  auth: "auth",
  cardPrograms: "card-programs",
  cardReissuance: "card-reissuance",
  cardTemplates: "card-templates",
  cards: "cards",
  cardsScheduler: "cards-scheduler",
  cardsSync: "cards-sync",
  comdataAssetGetcher: "comdata-asset-fetcher",
  communicationPreferences: "communication-preferences",
  costCenters: "cost-centers",
  creditQueueConsumer: "credit-queue-consumer",
  declineAlerts: "decline-alerts",
  diagnosticPack: "diagnostic-pack",
  directory: "directory",
  dwolla: "dwolla",
  eksCluster: "eks-cluster",
  emailImporter: "email-importer",
  emails: "emails",
  entitlements: "entitlements",
  erpConnectors: "erp-connectors",
  eventBusTrigger: "event-bus-trigger",
  eventScheduler: "event-scheduler",
  expenseCorrelator: "expense-correlator",
  expenseVerifier: "expense-verifier",
  expenses: "expenses",
  flags: "flags",
  forms: "forms",
  generalLedgers: "general-ledgers",
  globalPolicyRun: "global-policy-run",
  imageConverter: "image-converter",
  importer: "importer",
  insightsViewConfigurator: "insights-view-configurator",
  jobs: "jobs",
  logFilter: "log-filter",
  masterFundingAccount: "master-funding-account",
  merchants: "merchants",
  metrics: "metrics",
  monitoring: "monitoring",
  notifications: "notifications",
  oauth: "oauth",
  organizations: "organizations",
  policies: "policies",
  receipts: "receipts",
  receiptsDataProcessor: "receipts-data-processor",
  reporter: "reporter",
  reports: "reports",
  sandboxes: "sandboxes",
  sftp: "sftp",
  shared: "shared",
  spenderAgent: "spender-agent",
  tools: "tools",
  transactions: "transactions",
  travel: "travel",
  users: "users",
  utils: "utils",
  /** @deprecated in se-aws-infrastructure and needs to move into this repo */
  infraS3: "S3",
  /** @deprecated in se-aws-infrastructure and needs to move into this repo */
  infraCognito: "Cognito",
} as const;

export type TProjectName = (typeof ProjectName)[keyof typeof ProjectName];

/**
 * StackReference output for AWS resources
 */
export type TResourceRefs = {
  /** Resource ARN */
  arn: string;
  /** Resource id (if an S3 bucket, this is also the bucket name) */
  id: string;
};

/**
 * StackReference output for SNS Topic resources
 */
export type TSNSTopicRefs = {
  /** SNS Topic ARN */
  arn: string;
  /** Topic (short) name, mostly for logging and creating dependent-resource names */
  name: string;
};

/**
 * StackReference output for SQS Topic resources
 */
export type TSQSTopicRefs = {
  /** SQS Topic ARN */
  arn: string;
  /** Topic (short) name, mostly for logging and creating dependent-resource names */
  name: string;
};

/**
 * Corresponds to the stack outputs for `center/shared/{stack}`:
 * https://app.pulumi.com/center/shared/
 *
 * These are the "flattened" version of the outputs defined in the pulumi stack definition at pulumi/shared/*
 */
export type TSharedResourcesOutputs = {
  cdc: {
    cdcCardTemplatesSNSTopic: TSNSTopicRefs;
    cdcCardsSNSTopic: TSNSTopicRefs;
    cdcEntitlementsInsertedSNSTopic: TSNSTopicRefs;
    cdcEntitlementsModifiedSNSTopic: TSNSTopicRefs;
    cdcEntitlementsRemovedSNSTopic: TSNSTopicRefs;
    cdcUserInsertedSNSTopic: TSNSTopicRefs;
    cdcUserModifiedSNSTopic: TSNSTopicRefs;
    cdcUserRemovedSNSTopic: TSNSTopicRefs;
  };
  cors: {
    elb: TResourceRefs;
    proxy1: TResourceRefs["id"];
    proxy2: TResourceRefs["id"];
  };
  lambdaLayers: {
    ghostscriptLayer: string;
    imageMagickLayer: string;
  };
  mongoDB: {
    atlasClusterID: string;
    atlasProjectID: string;
    federatedDataBucket: TResourceRefs;
  };
  network: {
    privateSubnetIds: string[];
    publicSubnetIds: string[];
    vpcId: string;
  };
  s3: {
    cdcDataBucket: TResourceRefs;
  };
  securityGroups: {
    sgBastionAccess: TResourceRefs;
    /** See note in createSecurityGroupResources about why we need this shared group vs using per-lambda resources auto-created by e.g. createSecurityGroupID() */
    sgLambdaAccess: TResourceRefs;
  };
  snowflake: {
    snowflakeRole: TResourceRefs;
  };
};

/**
 * Version of TResourceRefs as pulumi.Output<> for "active" pulumi code
 *
 * This is the version returned by various methods in pulumi/shared/*
 */
export type TOutputResourceRefs = {
  arn: pulumi.Output<TResourceRefs["arn"]>;
  id: pulumi.Output<TResourceRefs["id"]>;
};
