import * as archive from "@pulumi/archive";
import * as aws from "@pulumi/aws";
import type { FunctionArgs } from "@pulumi/aws/lambda";
import * as pulumi from "@pulumi/pulumi";

import {
  CLOUD_RESOURCE_TYPE_LAMBDA,
  createDatadogLambdaMetricMonitors,
  getDatadogEnvVars,
  uploadSourcemaps,
  type CloudDashboardBuilder,
  type DatadogMonitorArgs,
  type LogAlarmConfig,
  type LogAlarmWithOptLogGroupConfig,
  type MetricConfig,
} from "../monitoring";
import {
  requireOutput,
  type AttachFunc,
  type AttachmentFunc,
  type TSharedResourcesOutputs,
} from "../shared";
import {
  codeArchivePath,
  codeBuildPath,
  createLoggingPolicy,
  createLogGroup,
  createRole,
  DATADOG_LIBRARY_LAMBDA_HANDLER,
  formatResourceAliases,
  getDatadogLambdaLayers,
  getLambdaName,
  type Code,
  type LambdaArchitecture,
} from "./shared";

/**
 * Type for the properties required to create a CloudLambda.
 * @property {string} accountId - The AWS account ID. Required. Required.
 * @property {string} code - The directory for the Lambda code (ex. expenses).
 * @property {string} configBucket - The configuration bucket. Required.
 * @property {string} environment - The environment (ex. prod) Required.
 * @property {string} handler - The handler. Required.
 * @property {string} name - The name of the lambda (ex. semaphoreRealtimeNotifier) Required.
 * @property {aws.Region} region - The AWS region. Required.
 * @property {string} serviceName - The name of the service (ex. expenses) Required.
 * @property {string} slot - The slot for deployment (ex. f2). Required.
 * @property {number} slotsCount - The slots count. Required.
 * @property {string} arch - The system architecture (ex. arm64). Optional.
 * @property {string} codePath - The file path for the Lambda code. Optional.
 * @property {DatadogMonitorArgs} datadogMonitors - The configuration for specific Lambda monitor types, such as its query, thresholds, and additional arguments. Optional.
 * @property {CloudDashboardBuilder} cloudDashboardBuilder - The CloudDashboardBuilder instance to add Lambda to CloudDasboard. Optional.
 * @property {Record<string, string | number | boolean>} environmentVariables - The environment variables. Optional.
 * @property {string[]} layers - The lambda layers. Optional.
 * @property {LogAlarmWithOptLogGroupConfig[]} [logAlarms] - Alarms based on log metric filters. Optional
 * @property {number} memorySize - The memory size. Optional.
 * @property {MetricConfig[]} [metrics] - Custom minitoring metrics configurations. Optional
 * @property {LambdaRuntime} runtime - The lambda runtime. Optional.
 * @property {number} timeout - The timeout. Optional.
 */
export type CloudLambdaProps = {
  accountId: string;
  code: Code;
  configBucket: string;
  environment: string;
  handler: string;
  name: string;
  region: aws.Region;
  serviceName: string;
  slot: string;
  slotsCount: number;
  arch?: LambdaArchitecture;
  cloudDashboardBuilder?: CloudDashboardBuilder;
  codePath?: string;
  datadogMonitors?: DatadogMonitorArgs;
  environmentVariables?: Record<string, string | number | boolean | pulumi.Output<string>>;
  layers?: string[];
  logAlarms?: LogAlarmWithOptLogGroupConfig[];
  memorySize?: number;
  metrics?: MetricConfig[];
  /**
   * By default, we use serviceName for the datadog service, but some lambdas
   * are nested within others (e.g. `expense-type-recommender` in `expenses`).
   * Use this to ensure Datadog uses a unique name for the nested service,
   * which also references the parent.
   */
  nestedServiceName?: string;
  /**
   * Old names for this resource, to prevent delete/recreate.
   * See https://www.pulumi.com/docs/iac/concepts/options/aliases/
   */
  oldNames?: string[];
  reservedConcurrentExecutions?: number;
  runtime?: LambdaRuntime;
  timeout?: number;
  tracingConfig?: {
    mode: "PassThrough" | "Active";
  };
  useLegacyName?: boolean;
};

/**
 * Type for the properties of a CloudLambda.
 * @property {aws.iam.Role} role - The IAM role. Required.
 * @property {aws.iam.RolePolicyAttachment} logPolicyAttachment - The log policy attachment. Required.
 * @property {aws.lambda.Function} lambda - The lambda function. Required.
 * @property {aws.lambda.Alias[]} aliases - The lambda aliases. Required.
 * @property {aws.Region} region - The AWS region. Required.
 * @property {string} accountId - The AWS account ID. Required.
 * @property {string} name - The name of the lambda (ex. semaphoreRealtimeNotifier) Required.
 * @property {string} serviceName - The name of the service (ex. expenses) Required.
 * @property {string} environment - The environment (ex. prod) Required.
 * @property {string} fullName - The full name of the lambda (ex. expenses-semaphoreRealtimeNotifier_prod) Required.
 * @property {string} shortName - The short name of the lambda (ex. expenses-semaphoreRealtimeNotifier) Required.
 * @property {aws.s3.BucketObjectv2} s3BucketObjectRef - The S3 bucket object reference. Required.
 * @property {(...funcs: ((cloudLambda: CloudLambda) => void)[]) => CloudLambda} attach - The function to attach integrations. Required.
 */
export type CloudLambda = {
  accountId: string;
  aliases: aws.lambda.Alias[];
  arn: string;
  attach: AttachFunc<CloudLambda>;
  environment: string;
  fullName: string;
  lambda: aws.lambda.Function;
  logPolicyAttachment: aws.iam.RolePolicyAttachment;
  name: string;
  region: aws.Region;
  role: aws.iam.Role;
  serviceName: string;
  shortName: string;
};

/**
 * Valid runtimes for the lambda. ie 'nodejs14.x'
 */
export type LambdaRuntime =
  | typeof RUNTIME_NODEJS10X
  | typeof RUNTIME_NODEJS12X
  | typeof RUNTIME_NODEJS14X
  | typeof RUNTIME_NODEJS18X
  | typeof RUNTIME_NODEJS20X
  | typeof RUNTIME_PYTHON27
  | typeof RUNTIME_PYTHON36
  | typeof RUNTIME_PYTHON37
  | typeof RUNTIME_PYTHON38
  | typeof RUNTIME_JAVA8
  | typeof RUNTIME_JAVA11
  | typeof RUNTIME_DOTNETCORE21
  | typeof RUNTIME_DOTNETCORE31
  | typeof RUNTIME_GO1X
  | typeof RUNTIME_RUBY25
  | typeof RUNTIME_RUBY27
  | typeof RUNTIME_PROVIDED
  | typeof RUNTIME_PROVIDED_AL2;

export const RUNTIME_NODEJS10X = "nodejs10.x";
export const RUNTIME_NODEJS12X = "nodejs12.x";
export const RUNTIME_NODEJS14X = "nodejs14.x";
export const RUNTIME_NODEJS18X = "nodejs18.x";
export const RUNTIME_NODEJS20X = "nodejs20.x";
export const RUNTIME_PYTHON27 = "python2.7";
export const RUNTIME_PYTHON36 = "python3.6";
export const RUNTIME_PYTHON37 = "python3.7";
export const RUNTIME_PYTHON38 = "python3.8";
export const RUNTIME_JAVA8 = "java8";
export const RUNTIME_JAVA11 = "java11";
export const RUNTIME_DOTNETCORE21 = "dotnetcore2.1";
export const RUNTIME_DOTNETCORE31 = "dotnetcore3.1";
export const RUNTIME_GO1X = "go1.x";
export const RUNTIME_RUBY25 = "ruby2.5";
export const RUNTIME_RUBY27 = "ruby2.7";
export const RUNTIME_PROVIDED = "provided";
export const RUNTIME_PROVIDED_AL2 = "provided.al2";

const NODEJS_RUNTIMES = new Set([
  RUNTIME_NODEJS10X,
  RUNTIME_NODEJS12X,
  RUNTIME_NODEJS14X,
  RUNTIME_NODEJS18X,
  RUNTIME_NODEJS20X,
]);

/**
 * Valid architectures for the lambda. ie 'arm64'
 */
export type LambdaAcrhitecture = typeof ARCH_ARM64 | typeof ARCH_X86_64;

export const ARCH_ARM64 = "arm64";
export const ARCH_X86_64 = "x86_64";

const DEFAULT_ARCHITECTURE = ARCH_ARM64;
const DEFAULT_MEMORY_SIZE = 1024;
const DEFAULT_TIMEOUT = 300;

/**
 * Creates a new CloudLambda instance.
 *
 * @param {CloudLambdaProps} props - The properties for the CloudLambda.
 * @returns {Promise<CloudLambda>} - The created CloudLambda instance.
 */
export const createCloudLambda = async ({
  accountId,
  arch = DEFAULT_ARCHITECTURE,
  cloudDashboardBuilder,
  code,
  codePath,
  configBucket,
  datadogMonitors,
  environment,
  environmentVariables = {},
  handler,
  layers = [],
  logAlarms,
  memorySize = DEFAULT_MEMORY_SIZE,
  metrics,
  name,
  nestedServiceName,
  oldNames,
  region,
  runtime = RUNTIME_NODEJS20X,
  serviceName,
  slot,
  slotsCount,
  timeout = DEFAULT_TIMEOUT,
  tracingConfig,
  useLegacyName = false,
  reservedConcurrentExecutions,
}: CloudLambdaProps): Promise<CloudLambda> => {
  const datadogEnvVars = getDatadogEnvVars({
    environment,
    handler,
    service: code,
    nestedService: nestedServiceName,
    stage: slot,
  });

  let lambdaEnvVars: Record<string, string> = {
    TSID_ENVIRONMENT: environment,
    SERVICE_NAME: serviceName,
    CID_DB_ENV: environment,
    CID_CONFIG_BUCKET: configBucket,
    ...datadogEnvVars,
    ...environmentVariables,
  };

  if (NODEJS_RUNTIMES.has(runtime)) {
    lambdaEnvVars = {
      AWS_NODEJS_CONNECTION_REUSE_ENABLED: "1",
      NODE_OPTIONS: "--enable-source-maps",
      ...lambdaEnvVars,
    };
  }

  const { shortName, fullName } = getLambdaName({ serviceName, name, environment, useLegacyName });

  // Map the old names through getLambdaName.shortName to match what would have happened before
  const oldNameAliases = oldNames?.map((oldName) => {
    const { shortName: shortOldName } = getLambdaName({
      serviceName,
      name: oldName,
      environment,
      useLegacyName,
    });
    return shortOldName;
  });

  const role = createRole({ shortName, oldNames: oldNameAliases });
  const logGroup = createLogGroup({
    shortName,
    fullName,
    tags: { environment },
    oldNames: oldNameAliases,
  });
  const logPolicyAttachment = await createLoggingPolicy({
    shortName,
    role,
    oldNames: oldNameAliases,
  });

  const sharedSgID = requireOutput<TSharedResourcesOutputs["securityGroups"]>(
    "shared",
    "securityGroups",
  ).sgLambdaAccess.id;

  const lambdaBuildPath = codeBuildPath(code, codePath);
  const lambdaArchivePath = codeArchivePath(code, codePath);

  uploadSourcemaps({
    datadogEnvVars,
    pathPrefix: "/",
    distDir: lambdaBuildPath,
  });

  /**
   * Note: See commit history for excluding sourcemap files. This was removed
   * because it causes errors when building stack traces. If we wish to save
   * space and deploy without sourcemaps, we will need to run two different
   * builds (one for datadog to upload files, one for deploy).
   */
  await archive.getFile({
    type: "zip",
    sourceDir: lambdaBuildPath,
    outputPath: lambdaArchivePath,
  });

  const lambdaParams: FunctionArgs = {
    name: fullName,
    architectures: [arch],
    code: new pulumi.asset.FileArchive(lambdaArchivePath),
    runtime,
    role: role.arn,
    handler: DATADOG_LIBRARY_LAMBDA_HANDLER,
    memorySize,
    timeout,
    publish: true,
    environment: {
      variables: lambdaEnvVars,
    },
    vpcConfig: {
      securityGroupIds: [sharedSgID],
      subnetIds: requireOutput<TSharedResourcesOutputs["network"]>("shared", "network")
        .privateSubnetIds,
    },
    layers: [...getDatadogLambdaLayers(region, arch), ...layers],
    tags: {
      env: environment,
    },
    reservedConcurrentExecutions,
    ...(tracingConfig && { tracingConfig }),
  };

  const lambda = new aws.lambda.Function(`${shortName}-lambda`, lambdaParams, {
    dependsOn: [logPolicyAttachment],
    aliases: formatResourceAliases({ oldNames: oldNameAliases, shortName, suffix: "-lambda" }),
  });

  const stageNames = slots(environment, slotsCount);
  const aliases = createAliases({ stageNames, slot, shortName, lambda, oldNames: oldNameAliases });

  // Add the lambda to the CloudWatch dashboard.
  if (cloudDashboardBuilder) {
    cloudDashboardBuilder.addCloudResource({
      resourceType: CLOUD_RESOURCE_TYPE_LAMBDA,
      resourceName: lambda.name,
      resource: lambda,
      logGroupName: logGroup.name,
      metrics,
    });

    // Create alarms based on a provided log metric filters
    logAlarms?.forEach(({ filterConfig, alarmConfig }: LogAlarmWithOptLogGroupConfig) => {
      const alarm: LogAlarmConfig = {
        filterConfig: { ...filterConfig, logGroupName: logGroup.name },
        alarmConfig,
      };

      cloudDashboardBuilder.addLogAlarm(alarm);
    });
  }

  // Set up DataDog monitoring for the Lambda function.
  // The function will use default monitor configurations unless specific monitorArgs are provided.
  createDatadogLambdaMetricMonitors({
    accountId,
    environment,
    serviceName,
    resourceName: fullName,
    monitors: datadogMonitors,
  });

  const attach: AttachFunc<CloudLambda> = (
    ...funcs: AttachmentFunc<CloudLambda>[]
  ): CloudLambda => {
    funcs.forEach((func) => {
      func(result);
    });

    return result;
  };

  const arn = `arn:aws:lambda:${region}:${accountId}:function:${fullName}`;

  const result: CloudLambda = {
    role,
    logPolicyAttachment,
    lambda,
    aliases,
    region,
    accountId,
    name,
    serviceName,
    environment,
    fullName,
    shortName,
    attach,
    arn,
  };

  return result;
};

const createAliases = ({
  stageNames,
  slot,
  shortName,
  lambda,
  oldNames,
}: {
  lambda: aws.lambda.Function;
  shortName: string;
  slot: string;
  stageNames: string[];
  oldNames?: string[];
}): aws.lambda.Alias[] => {
  const aliases: aws.lambda.Alias[] = stageNames.map((stageName) => {
    const aliasOptions: pulumi.CustomResourceOptions = {
      aliases: formatResourceAliases({ shortName, suffix: `-lambda-${stageName}-alias`, oldNames }),
    };
    if (slot !== stageName) {
      aliasOptions.ignoreChanges = ["name", "functionName", "functionVersion"];
    }

    return new aws.lambda.Alias(
      `${shortName}-lambda-${stageName}-alias`,
      {
        name: stageName,
        functionName: lambda.arn,
        functionVersion: lambda.version,
      },
      aliasOptions,
    );
  });

  return aliases;
};

const slots = (env: string, slotsCount: number): string[] => {
  if (env === "prod") {
    return ["stable"];
  }

  const stageNames = ["stable"];
  for (let i = 1; i < slotsCount + 1; i++) {
    stageNames.push(`f${i}`);
  }

  return stageNames;
};

/**
 * Asynchronously retrieves an AWS Lambda function by its name.
 *
 * This function uses the AWS SDK provided by Pulumi to fetch details of a Lambda function.
 * If the function exists, it returns an instance of aws.lambda.Function corresponding to the existing function.
 * If the function does not exist, it returns undefined.
 *
 * @param {string} functionName - The name of the AWS Lambda function to retrieve.
 * @returns {Promise<aws.lambda.Function | undefined>} - A promise that resolves to the Lambda function instance if found, otherwise undefined.
 */
export const getLambdaFunctionByName = async (
  functionName: string,
): Promise<aws.lambda.Function | undefined> => {
  try {
    const functionDetails = await aws.lambda.getFunction({ functionName });
    return aws.lambda.Function.get(functionDetails.functionName, functionDetails.id);
  } catch {
    console.log(`Lambda function '${functionName}' not found.`);
    return undefined;
  }
};
