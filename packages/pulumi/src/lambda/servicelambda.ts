import * as archive from "@pulumi/archive";
import * as aws from "@pulumi/aws";
import type { Deployment, RestApi, RestApiArgs } from "@pulumi/aws/apigateway";
import * as pulumi from "@pulumi/pulumi";

import { LAMBDA_INVOKE } from "../iam";
import {
  createDatadogLambdaMetricMonitors,
  getDatadogEnvVars,
  uploadSourcemaps,
  type DatadogMonitorArgs,
} from "../monitoring";
import {
  requireOutput,
  requireOutputValue,
  type AttachFunc,
  type AttachmentFunc,
  type TSharedResourcesOutputs,
} from "../shared";
import { parseSwagger } from "../swagger";
import type { CloudLambda } from "./cloudlambda";
import {
  codeArchivePath,
  codeBuildPath,
  createLoggingPolicy,
  createLogGroup,
  createRole,
  DATADOG_LIBRARY_LAMBDA_HANDLER,
  getDatadogLambdaLayers,
  getLambdaName,
  type BaseLambdaResourcesInput,
  type BaseLambdaResourcesOutput,
} from "./shared";

export type ServiceLambdaResourcesInput = BaseLambdaResourcesInput & {
  datadogMonitors?: DatadogMonitorArgs;
  isRestApiWithoutSwagger?: boolean;
  isSwaggerV3?: boolean;
  restConfig?: Omit<RestApiArgs, "name" | "body" | "tags" | "description">;
  stageConfig?: aws.types.input.apigateway.MethodSettingsSettings;
  swagger?: any;
};

export type ServiceLambdaResourcesOutput = CloudLambda &
  BaseLambdaResourcesOutput & {
    restApi?: RestApi;
  };

export const createServiceLambdaResources = async ({
  region = "us-west-2",
  accountId,
  serviceName,
  environment,
  swagger,
  isRestApiWithoutSwagger,
  configBucket,
  slotsCount,
  slot,
  baseDomain,
  slotDomain,
  datadogMonitors,
  nestedServiceName,
  environmentVariables = {},
  lambdaArch = "arm64",
  lambdaLayers = [],
  lambdaTimeout = 300,
  lambdaMemorySize = 1024,
  code,
  codePath,
  isSwaggerV3,
  stageConfig = {
    dataTraceEnabled: true,
    loggingLevel: "INFO",
  },
  deploymentVariables = {},
  restConfig = {},
}: ServiceLambdaResourcesInput): Promise<ServiceLambdaResourcesOutput> => {
  const authorizerArn = await requireOutputValue<string>("auth", "authorizerArn");

  const name = nestedServiceName || "service";

  const { shortName, fullName } = getLambdaName({
    serviceName,
    name,
    environment,
    useLegacyName: true,
  });

  const dynamoArnBase = `arn:aws:dynamodb:${region}:${accountId}:table/`;
  const lambdaRole = createRole({
    shortName,
    oldNames: [serviceName],
    allowAssumeApiGateway: true,
  });

  createLogGroup({
    shortName,
    fullName,
    tags: { env: environment },
    oldNames: [serviceName],
  });

  const logPolicyAttachment = await createLoggingPolicy({
    shortName,
    role: lambdaRole,
    oldNames: [serviceName],
  });

  const sharedSgID = requireOutput<TSharedResourcesOutputs["securityGroups"]>(
    "shared",
    "securityGroups",
  ).sgLambdaAccess.id;

  const defaultEnvVars = {
    AWS_NODEJS_CONNECTION_REUSE_ENABLED: "1",
    NODE_OPTIONS: "--enable-source-maps",
    TSID_ENVIRONMENT: environment,
    CID_DB_ENV: environment,
    CID_CONFIG_BUCKET: configBucket,
    CID_LOG_LEVEL: "info",
  };
  const datadogEnvVars = getDatadogEnvVars({
    environment,
    service: code,
    nestedService: nestedServiceName,
    stage: slot,
  });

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

  const lambda = new aws.lambda.Function(
    `${serviceName}-lambda`,
    {
      name: fullName,
      architectures: [lambdaArch],
      code: new pulumi.asset.FileArchive(lambdaArchivePath),
      runtime: "nodejs20.x",
      role: lambdaRole.arn,
      handler: DATADOG_LIBRARY_LAMBDA_HANDLER,
      memorySize: lambdaMemorySize,
      timeout: lambdaTimeout,
      publish: true,
      environment: {
        variables: {
          ...defaultEnvVars,
          ...datadogEnvVars,
          ...environmentVariables,
        },
      },
      vpcConfig: {
        securityGroupIds: [sharedSgID],
        subnetIds: requireOutput<TSharedResourcesOutputs["network"]>("shared", "network")
          .privateSubnetIds,
      },
      layers: [...getDatadogLambdaLayers(region, lambdaArch), ...lambdaLayers],
      tags: {
        env: environment,
      },
    },
    {
      dependsOn: [logPolicyAttachment],
    },
  );

  new aws.iam.RolePolicy(`${serviceName}-lambda-invoke-self`, {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [LAMBDA_INVOKE],
          Resource: [lambda.arn.apply((v) => `${v}*`)],
        },
      ],
    },
  });

  new aws.iam.RolePolicy(`${serviceName}-lambda-cognito-config`, {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject"],
          Resource: [`arn:aws:s3:::${configBucket}/cognito.json`],
        },
      ],
    },
  });

  const configTableArn = `${dynamoArnBase}Config_${environment}`;
  new aws.iam.RolePolicy(`${serviceName}-lambda-config-table-policy`, {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "dynamodb:BatchWriteItem",
            "dynamodb:GetItem",
            "dynamodb:Query",
            "dynamodb:PutItem",
          ],
          Resource: [configTableArn, pulumi.interpolate`${configTableArn}/index/*`],
        },
      ],
    },
  });

  // TODO: Delete this, as it has been moved to the authorizer lambda.
  // dynamodb:GetItem on UsersMapping_env is required for authorizer in all services
  const usersTableArn = `${dynamoArnBase}UsersMapping_${environment}`;
  new aws.iam.RolePolicy(`${serviceName}-lambda-users-table-policy`, {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["dynamodb:GetItem"],
          Resource: [usersTableArn, pulumi.interpolate`${usersTableArn}/index/*`],
        },
      ],
    },
  });

  const featureTogglesTableArn = `${dynamoArnBase}FeatureToggles_${environment}`;
  new aws.iam.RolePolicy(`${serviceName}-lambda-feature-toggles-policy`, {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "dynamodb:BatchWriteItem",
            "dynamodb:BatchGetItem",
            "dynamodb:GetItem",
            "dynamodb:PutItem",
            "dynamodb:UpdateItem",
            "dynamodb:Query",
            "dynamodb:Scan",
          ],
          Resource: [featureTogglesTableArn, pulumi.interpolate`${featureTogglesTableArn}/index/*`],
        },
      ],
    },
  });

  const eventStoreTableArn = `${dynamoArnBase}EventStore_${environment}`;
  new aws.iam.RolePolicy(`${serviceName}-lambda-event-store-policy`, {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "dynamodb:BatchWriteItem",
            "dynamodb:GetItem",
            "dynamodb:PutItem",
            "dynamodb:Query",
            "dynamodb:Scan",
            "dynamodb:UpdateItem",
          ],
          Resource: [eventStoreTableArn, pulumi.interpolate`${eventStoreTableArn}/index/*`],
        },
      ],
    },
  });

  const apiRole = new aws.iam.Role(`${serviceName}-lambda-api-role`, {
    assumeRolePolicy: JSON.stringify({
      Version: "2012-10-17",
      Statement: [
        {
          Action: "sts:AssumeRole",
          Effect: "Allow",
          Sid: "",
          Principal: {
            Service: "apigateway.amazonaws.com",
          },
        },
      ],
    }),
  });

  new aws.iam.RolePolicy(`${serviceName}-lambda-api-invoke-lambda-policy`, {
    role: apiRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [LAMBDA_INVOKE],
          Resource: [
            authorizerArn,
            `${authorizerArn}:*`,
            lambda.arn,
            lambda.arn.apply((arn) => `${arn}:*`),
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy(`${serviceName}-lambda-api-logging-policy`, {
    role: apiRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: [
            "logs:CreateLogGroup",
            "logs:CreateLogStream",
            "logs:DescribeLogGroups",
            "logs:DescribeLogStreams",
            "logs:PutLogEvents",
            "logs:GetLogEvents",
            "logs:FilterLogEvents",
          ],
          Resource: ["*"],
        },
      ],
    },
  });

  new aws.apigateway.Account(`${serviceName}-lambda-api-account`, {
    cloudwatchRoleArn: apiRole.arn,
  });

  let restApi: RestApi | undefined, apiDeployment: Deployment | undefined;

  if (swagger || isRestApiWithoutSwagger) {
    const swaggerBody = swagger
      ? lambda.arn.apply((lambdaArn) =>
          apiRole.arn.apply((apiRoleArn) =>
            parseSwagger({ region, lambdaArn, apiRoleArn, swagger, authorizerArn, isSwaggerV3 }),
          ),
        )
      : undefined;

    restApi = new aws.apigateway.RestApi(`${serviceName}-lambda-rest-api`, {
      name: fullName,
      body: swaggerBody ? (swaggerBody as pulumi.Input<string>) : undefined,
      description: `${serviceName} service for Center ID Cloud`,
      tags: {
        env: environment,
      },
      ...restConfig,
    });

    apiDeployment = new aws.apigateway.Deployment(
      `${serviceName}-stable-lambda-api-deployment`,
      {
        restApi: restApi.id,
        variables: {
          LoggingLevel: "info",
          MetricsEnabled: "true",
          DataTraceEnabled: "false",
          ...deploymentVariables,
        },
        triggers: swaggerBody
          ? {
              redeployment: swaggerBody as pulumi.Input<string>,
            }
          : undefined,
      },
      {
        parent: restApi,
        retainOnDelete: true,
      },
    );
  }

  const stageNames = slots(environment, slotsCount);

  for (const stageName of stageNames) {
    const domainName =
      stageName === "stable" ? baseDomain : slotDomain.replace("<<slot>>", stageName);
    const basePath = stageName === "stable" ? serviceName : `${stageName}-${serviceName}`;

    const stageOptions: pulumi.CustomResourceOptions = {};
    const aliasOptions: pulumi.CustomResourceOptions = {};
    if (slot !== stageName) {
      stageOptions.ignoreChanges = ["deployment", "restApi", "stageName", "variables"];
      aliasOptions.ignoreChanges = ["name", "functionName", "functionVersion"];
    }

    if (restApi && apiDeployment && stageName !== "rollback") {
      const stage = new aws.apigateway.Stage(
        `${serviceName}-lambda-api-${stageName}-stage`,
        {
          deployment: apiDeployment.id,
          restApi: restApi.id,
          stageName,
          variables: {
            lambdaAlias: stageName,
          },
          tags: { env: environment },
        },
        stageOptions,
      );

      new aws.apigateway.MethodSettings(`${serviceName}-lambda-api-${stageName}-stage-settings`, {
        restApi: restApi.id,
        stageName: stage.stageName,
        methodPath: "*/*",
        settings: stageConfig,
      });

      new aws.apigateway.BasePathMapping(`${serviceName}-lambda-api-${stageName}-domain-mapping`, {
        restApi: restApi.id,
        stageName: stage.stageName,
        domainName,
        basePath: serviceName,
      });

      // only create for non-stable slots
      if (stageName != "stable") {
        new aws.apigateway.BasePathMapping(
          `${serviceName}-lambda-api-${stageName}-base-path-mapping`,
          {
            restApi: restApi.id,
            stageName: stage.stageName,
            domainName: baseDomain,
            basePath,
          },
        );
      }
    }

    // create alias
    new aws.lambda.Alias(
      `${serviceName}-lambda-api-${stageName}-alias`,
      {
        name: stageName,
        functionName: lambda.arn,
        functionVersion: lambda.version,
      },
      aliasOptions,
    );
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

  const result: ServiceLambdaResourcesOutput = {
    lambda,
    lambdaRole,
    restApi,
    arn,
    name,
    shortName,
    fullName,
    region,
    role: lambdaRole,
    serviceName,
    environment,
    logPolicyAttachment,
    accountId,
    aliases: [],
    attach,
  };

  return result;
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
