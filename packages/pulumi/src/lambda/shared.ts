import path from "path";
import * as aws from "@pulumi/aws";
import type { Role } from "@pulumi/aws/iam";
import type * as pulumi from "@pulumi/pulumi";
import { globSync } from "glob";

import { POLICY_EFFECT_ALLOW } from "../iam";
import {
  DATADOG_LAMBDA_EXTENSION_VERSION,
  DATADOG_LAMBDA_JS_VERSION,
} from "../monitoring/datadog/types";
import { AWS_API_VERSION } from "../shared";

export type LambdaArchitecture = "arm64" | "x86_64";

export const ARCHIVE_FILE = "archive.zip";
export const DATADOG_LIBRARY_LAMBDA_HANDLER =
  "/opt/nodejs/node_modules/datadog-lambda-js/handler.handler";

export type Code =
  | "analytics"
  | "auth"
  | "cards"
  | "card-programs"
  | "card-reissuance"
  | "card-reissuance-org-evaluator"
  | "card-templates"
  | "comdata-asset-fetcher"
  | "communication-preferences"
  | "cost-centers"
  | "event-scheduler"
  | "expenses"
  | "entitlements"
  | "expense-correlator"
  | "expense-verifier"
  | "general-ledgers"
  | "acx-scraper"
  | "flags"
  | "forms"
  | "metrics"
  | "oauth"
  | "notifications"
  | "receipts"
  | "receipts-data-processor"
  | "reports"
  | "transactions"
  | "travel"
  | "jobs"
  | "erp-connectors"
  | "spender-agent"
  | "users"
  | "sandboxes"
  | "email-importer"
  | "directory"
  | "emails"
  | "dwolla"
  | "log-filter"
  | "event-bus-trigger"
  | "image-converter"
  | "decline-alerts"
  | "diagnostic-pack"
  | "policies"
  | "organizations"
  | "master-funding-account"
  | "merchants"
  | "sftp"
  | "utils"
  | "insights-view-configurator";

export type BaseLambdaResourcesOutput = {
  arn: string;
  lambda: aws.lambda.Function;
  /** @deprecated use `role` from the CloudLambda type */
  lambdaRole: Role;
};

export type BaseLambdaResourcesInput = {
  accountId: string;
  baseDomain: string;
  code: Code;
  configBucket: string;
  environment: string;
  region: aws.Region | undefined;
  serviceName: string;
  slot: string;
  slotDomain: string;
  slotsCount: number;
  codePath?: string;
  deploymentVariables?: Record<string, string>;
  environmentVariables?: Record<string, string | number | boolean | pulumi.Output<string>>;
  lambdaArch?: LambdaArchitecture;
  lambdaLayers?: (string | pulumi.Output<string>)[];
  lambdaMemorySize?: number;
  lambdaTimeout?: number;
  /**
   * By default, we use serviceName for the datadog service, but some lambdas
   * are nested within others (e.g. `expense-type-recommender` in `expenses`).
   * Use this to ensure Datadog uses a unique name for the nested service,
   * which also references the parent.
   *
   * This corresponds to the `name` property of CloudLambda and will default to
   * "service" if left blank.
   */
  nestedServiceName?: string;
};

/**
 * Builds a lambda name based on whether the useLegacyName flag is set.
 */
export type GetLambdaNameInput = {
  /** "stage" or "prod" */
  environment: string;
  /** The name of the lambda itself (e.g. a service can define multiple lambdas). */
  name: string;
  /** The service name that this lambda belongs to. */
  serviceName: string;
  /** Generate `fullName` return value using the legacy name format. */
  useLegacyName: boolean;
};

/**
 * Returns a list compatible with pulumi#ResourceOptions.aliases so it can mark
 * renamed resources as aliases to be replaced instead of doing a delete+recreate.
 *
 * @param shortName The current shortName (so we don't treat the current name as an alias)
 * @param suffix Suffix used to generate the alias (e.g. via `${shortName}${suffix}`)
 * @param oldNames List of alias/old names to render. Prefix alias with "exact:" if you don't want to append the suffix.
 */
export function formatResourceAliases({
  shortName,
  suffix,
  oldNames,
}: {
  oldNames: string[] | undefined;
  shortName: string;
  suffix: string;
}) {
  const aliases = oldNames
    ?.filter((alias) => alias != shortName)
    .map((alias) => {
      return { name: alias.startsWith("exact:") ? alias.slice(6) : `${alias}${suffix}` };
    });
  return aliases?.length ? aliases : undefined;
}

/**
 * Creates the archive path for the specified folder and file path.
 *
 * @param {string} folder - The folder where the archive is located. Required
 * @param {string} [filePath] - The file path to the archive. Optional
 * @returns The path to the archive.
 */
export const codeArchivePath = (folder: string, filePath?: string): string => {
  const basePath = process.cwd().endsWith("core") ? `pulumi/${folder}/archives` : "archives";
  const fullPath = filePath
    ? `${basePath}/${filePath}/${ARCHIVE_FILE}`
    : `${basePath}/${ARCHIVE_FILE}`;
  return fullPath;
};

/**
 * Updates the documentation for the codeBuildPath function.
 *
 * @param {string} folder - The folder where the build file is located. Required
 * @param {string} [filePath] - The file path to the build file. Optional
 * @returns The path to the build file.
 */
export const codeBuildPath = (folder: string, filePath?: string): string => {
  const basePath = process.cwd().endsWith("core")
    ? `apps/${folder}/dist`
    : `../../apps/${folder}/dist`;
  const fullPath = filePath ? `${basePath}/${filePath}` : basePath;
  return fullPath;
};

/**
 * Searches the specified folder for any files matching the provided glob patterns and returns the list of
 * matching files
 *
 * @param {string} folder - Path to the files to be archived i.e. output from codeBuildPath(). Required
 * @param {string[]} fileGlobs - One or more file globs to search for. Required
 * @returns Array of file paths e.g. to pass to archive.getFile({ excludes: })
 */
export const findFiles = ({
  searchFolder = ".",
  match,
  relativePaths = false,
}: {
  match: string | string[];
  searchFolder: string;
  relativePaths?: boolean;
}): string[] => {
  if (!match.length) {
    return [];
  }
  const matches = typeof match === "string" ? [match] : match;

  const paths = new Set<string>();
  for (const glob of matches) {
    for (const foundPath of globSync(path.join(searchFolder, glob))) {
      paths.add(foundPath);
    }
  }
  if (relativePaths) {
    const prefixLength = searchFolder.length + path.sep.length;
    return [...paths].map((p) => p.slice(prefixLength));
  }
  return [...paths];
};

/**
 * Generates the ARNs for the Datadog library layer and the appropriate Datadog Lambda Extension layer
 * based on the specified AWS region and Lambda architecture.
 *
 * See latest version available here: https://github.com/DataDog/datadog-lambda-extension/releases
 *
 * @param {aws.Region} region - The AWS region where the Lambda function is deployed.
 * @param {LambdaArchitecture} [arch="arm64"] - The architecture of the Lambda function (either 'arm64' or 'x86_64').
 *                                             Defaults to 'arm64'.
 * @returns {string[]} An array containing the ARNs for the Datadog Node18 library layer and the Datadog Lambda Extension layer
 *                     corresponding to the specified region and architecture.
 */
export const getDatadogLambdaLayers = (
  region: aws.Region,
  arch: LambdaArchitecture = "arm64",
): [string, string] => {
  const basePath = `arn:aws:lambda:${region}:464622532012:layer:Datadog`;
  const datadoglibraryLayer = `${basePath}-Node20-x:${DATADOG_LAMBDA_JS_VERSION}`;
  const datadogExtensionLayer =
    arch === "arm64"
      ? `${basePath}-Extension-ARM:${DATADOG_LAMBDA_EXTENSION_VERSION}`
      : `${basePath}-Extension:${DATADOG_LAMBDA_EXTENSION_VERSION}`;

  return [datadoglibraryLayer, datadogExtensionLayer];
};

/**
 *
 * @param shortName
 * @param param1
 * @returns
 */
export const createRole = ({
  shortName,
  oldNames,
  allowAssumeApiGateway = false,
}: {
  shortName: string;
  /**
   * Include "apigateway.amazonaws.com" the list of roles to be assumed
   * @deprecated needed by createServiceLambdaResources
   */
  allowAssumeApiGateway?: boolean;
  /** List of old names for the service */
  oldNames?: string[];
}): aws.iam.Role => {
  const serviceList = ["lambda.amazonaws.com", "ec2.amazonaws.com"];
  if (allowAssumeApiGateway) {
    serviceList.push("apigateway.amazonaws.com");
  }
  const role = new aws.iam.Role(
    `${shortName}-lambda-role`,
    {
      assumeRolePolicy: {
        Version: AWS_API_VERSION,
        Statement: [
          {
            Effect: POLICY_EFFECT_ALLOW,
            Principal: {
              Service: serviceList,
            },
            Action: "sts:AssumeRole",
          },
        ],
      },
    },
    {
      aliases: oldNames?.map((oldName) => {
        return { name: `${oldName}-lambda-role` };
      }),
    },
  );

  // Attaching AWS managed policy to allow creating ENIs for lambda - necessary to access resources in the VPC.
  new aws.iam.RolePolicyAttachment(
    `${shortName}-ec2-access-attach`,
    {
      role: role.name,
      policyArn: "arn:aws:iam::aws:policy/service-role/AWSLambdaENIManagementAccess",
    },
    {
      aliases: formatResourceAliases({
        oldNames: ["exact:ec2-access-attach", ...(oldNames ?? [])],
        shortName,
        suffix: "-ec2-access-attach",
      }),
    },
  );

  return role;
};

export const getLambdaName = ({
  environment,
  name,
  serviceName,
  useLegacyName,
}: GetLambdaNameInput): { fullName: string; shortName: string } => {
  const shortName = `${serviceName}-${name}`;
  return useLegacyName
    ? { shortName, fullName: `${serviceName}-v3-0-${environment}` }
    : { shortName, fullName: `${shortName}_${environment}` };
};

export const createLoggingPolicy = async ({
  shortName,
  role,
  oldNames,
}: {
  role: aws.iam.Role;
  shortName: string;
  oldNames?: string[];
}): Promise<aws.iam.RolePolicyAttachment> => {
  const lambdaLoggingPolicyDocument = aws.iam.getPolicyDocument({
    statements: [
      {
        effect: POLICY_EFFECT_ALLOW,
        actions: ["logs:CreateLogGroup", "logs:CreateLogStream", "logs:PutLogEvents"],
        resources: ["arn:aws:logs:*:*:*"],
      },
    ],
  });

  const loggingPolicyDocument = await lambdaLoggingPolicyDocument;

  const lambdaLoggingPolicy = new aws.iam.Policy(
    `${shortName}-lambda-logging-policy`,
    {
      path: "/",
      description: "IAM policy for logging from a lambda",
      policy: loggingPolicyDocument.json,
    },
    {
      aliases: formatResourceAliases({ oldNames, shortName, suffix: "-lambda-logging-policy" }),
    },
  );

  return new aws.iam.RolePolicyAttachment(
    `${shortName}-lambda-logs`,
    {
      role: role.name,
      policyArn: lambdaLoggingPolicy.arn,
    },
    {
      aliases: formatResourceAliases({ oldNames, shortName, suffix: "-lambda-logs" }),
    },
  );
};

export const createLogGroup = ({
  shortName,
  fullName,
  tags,
  oldNames,
}: {
  fullName: string;
  shortName: string;
  tags: Record<string, string>;
  oldNames?: string[];
}): aws.cloudwatch.LogGroup => {
  return new aws.cloudwatch.LogGroup(
    `${shortName}-lambda-log-group`,
    {
      name: `/aws/lambda/${fullName}`,
      retentionInDays: 90,
      tags,
    },
    {
      aliases: formatResourceAliases({ shortName, suffix: "-lambda-log-group", oldNames }),
    },
  );
};
