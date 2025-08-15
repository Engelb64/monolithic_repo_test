import * as archive from "@pulumi/archive";
import * as aws from "@pulumi/aws";
import type { Deployment, RestApi, RestApiArgs } from "@pulumi/aws/apigateway";
import * as pulumi from "@pulumi/pulumi";

import {
  codeArchivePath,
  codeBuildPath,
  createDatadogLambdaMetricMonitors,
  DATADOG_LIBRARY_LAMBDA_HANDLER,
  getDatadogEnvVars,
  getDatadogLambdaLayers,
  requireOutput,
  requireOutputValue,
  type BaseLambdaResourcesInput,
  type BaseLambdaResourcesOutput,
  type DatadogMonitorArgs,
  type TSharedResourcesOutputs,
} from "@core/pulumi";

import { parseSwagger } from "./swagger";

type JSONValue = string | number | boolean | { [x: string]: JSONValue } | JSONValue[];

export type ServiceLambdaResourcesInput = BaseLambdaResourcesInput & {
  datadogMonitors?: DatadogMonitorArgs;
  isRestApiWithoutSwagger?: boolean;
  isSwaggerV3?: boolean;
  queue?: aws.sqs.Queue;
  restConfig?: Omit<RestApiArgs, "name" | "body" | "tags" | "description">;
  stageConfig?: aws.types.input.apigateway.MethodSettingsSettings;
  swagger?: JSONValue;
};

export type ServiceLambdaResourcesOutput = BaseLambdaResourcesOutput & {
  restApi?: RestApi;
};

export const createAPIAndSQSResources = async ({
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
  environmentVariables = {},
  lambdaArch = "arm64",
  lambdaLayers = [],
  lambdaTimeout = 300,
  lambdaMemorySize = 1024,
  queue,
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

  const dynamoArnBase = `arn:aws:dynamodb:${region}:${accountId}:table/`;
  const lambdaRole = new aws.iam.Role(`${serviceName}-lambda-role`, {
    assumeRolePolicy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Principal: {
            Service: ["lambda.amazonaws.com", "ec2.amazonaws.com", "apigateway.amazonaws.com"],
          },
          Action: "sts:AssumeRole",
        },
      ],
    },
  });

  // Attaching AWS managed policy to allow creating ENIs for lambda - necessary to access resources in the VPC.
  new aws.iam.RolePolicyAttachment(`${serviceName}-ec2-access-attach`, {
    role: lambdaRole.name,
    policyArn: "arn:aws:iam::aws:policy/service-role/AWSLambdaENIManagementAccess",
  });

  new aws.cloudwatch.LogGroup(`${serviceName}-lambda-log-group`, {
    name: `/aws/lambda/${serviceName}-v3-0-${environment}`,
    retentionInDays: 90,
    tags: {
      env: environment,
    },
  });

  const lambdaLoggingPolicyDocument = await aws.iam.getPolicyDocument({
    statements: [
      {
        effect: "Allow",
        actions: ["logs:CreateLogGroup", "logs:CreateLogStream", "logs:PutLogEvents"],
        resources: ["arn:aws:logs:*:*:*"],
      },
    ],
  });
  const lambdaLoggingPolicy = new aws.iam.Policy(`${serviceName}-lambda-logging-policy`, {
    path: "/",
    description: "IAM policy for logging from a lambda",
    policy: lambdaLoggingPolicyDocument.json,
  });
  const lambdaLogs = new aws.iam.RolePolicyAttachment(`${serviceName}-lambda-logs`, {
    role: lambdaRole.name,
    policyArn: lambdaLoggingPolicy.arn,
  });

  const sharedSgID = requireOutput<TSharedResourcesOutputs["securityGroups"]>(
    "shared",
    "securityGroups",
  ).sgLambdaAccess.id;

  const lambdaName = `${serviceName}-v3-0-${environment}`;

  const defaultEnvVars = {
    AWS_NODEJS_CONNECTION_REUSE_ENABLED: "1",
    NODE_OPTIONS: "--enable-source-maps",
    TSID_ENVIRONMENT: environment,
    CID_DB_ENV: environment,
    CID_CONFIG_BUCKET: configBucket,
    CID_LOG_LEVEL: "info",
  };
  const datadogEnvVars = getDatadogEnvVars({ environment, service: code, stage: slot });

  const lambdaBuildPath = codeBuildPath(code, codePath);
  const lambdaArchivePath = codeArchivePath(code, codePath);

  await archive.getFile({
    type: "zip",
    sourceDir: lambdaBuildPath,
    outputPath: lambdaArchivePath,
  });

  const lambda = new aws.lambda.Function(
    `${serviceName}-lambda`,
    {
      name: lambdaName,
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
      dependsOn: [lambdaLogs],
    },
  );

  new aws.iam.RolePolicy(`${serviceName}-lambda-invoke-self`, {
    role: lambdaRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["lambda:InvokeFunction"],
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
          Action: ["lambda:InvokeFunction"],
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

  // give api gateway access to sqs if queue is provided for route
  if (queue) {
    new aws.iam.RolePolicy(`${serviceName}-sqs-api-send-message-policy`, {
      role: apiRole.id,
      policy: {
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Action: ["sqs:SendMessage"],
            Resource: [queue.arn, queue.arn.apply((arn) => `${arn}:*`)],
          },
        ],
      },
    });
  }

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
    let swaggerBody;

    if (swagger && queue) {
      swaggerBody = lambda.arn.apply((lambdaArn) =>
        apiRole.arn.apply((apiRoleArn) =>
          queue.arn.apply((queueArn) =>
            queue.name.apply((queueName) =>
              parseSwagger({
                accountId,
                region,
                lambdaArn,
                queueArn,
                queueName,
                apiRoleArn,
                swagger,
                authorizerArn,
                isSwaggerV3,
              }),
            ),
          ),
        ),
      );
    } else if (swagger) {
      swaggerBody = lambda.arn.apply((lambdaArn) =>
        apiRole.arn.apply((apiRoleArn) =>
          parseSwagger({
            accountId,
            region,
            lambdaArn,
            apiRoleArn,
            swagger,
            authorizerArn,
            isSwaggerV3,
          }),
        ),
      );
    } else {
      swaggerBody = undefined;
    }

    restApi = new aws.apigateway.RestApi(`${serviceName}-lambda-rest-api`, {
      name: `${serviceName}-v3-0-${environment}`,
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
      if (stageName !== "stable") {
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
    resourceName: lambdaName,
    monitors: datadogMonitors,
  });

  const arn = `arn:aws:lambda:${region}:${accountId}:function:${serviceName}-v3-0-${environment}`;

  return {
    lambda,
    lambdaRole,
    restApi,
    arn,
  };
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
