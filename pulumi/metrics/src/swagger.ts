import type aws from "@pulumi/aws";

const getUri = (region: aws.Region | undefined, lambdaArn: string) =>
  `arn:aws:apigateway:${region}:lambda:path/2015-03-31/functions/${lambdaArn}:\${stageVariables.lambdaAlias}/invocations`;

const getAuthorizer = (uri: string, apiRoleArn: string) => ({
  type: "apiKey",
  name: "Authorization",
  in: "header",
  "x-amazon-apigateway-authtype": "custom",
  "x-amazon-apigateway-authorizer": {
    authorizerResultTtlInSeconds: 60,
    authorizerUri: uri,
    authorizerCredentials: apiRoleArn,
    identitySource: "method.request.header.Authorization",
    type: "request",
  },
});

const getLambdaIntegration = (uri: string, apiRoleArn: string) => ({
  type: "aws_proxy",
  httpMethod: "POST",
  uri,
  credentials: apiRoleArn,
  passthroughBehavior: "when_no_match",
  contentHandling: "CONVERT_TO_TEXT",
  responses: {
    default: {
      statusCode: "200",
      responseParameters: {},
    },
    "Invalid request.*": {
      statusCode: "400",
      responseParameters: {},
    },
    "Forbidden.*": {
      statusCode: "403",
      responseParameters: {},
    },
    "Not found.*": {
      statusCode: "404",
      responseParameters: {},
    },
    "(Internal server error|Process exited before completing request).*": {
      statusCode: "500",
      responseParameters: {},
    },
    "Service unavailable.*": {
      statusCode: "503",
      responseParameters: {},
    },
  },
});

const getSQSIntegration = (uri: string, apiRoleArn: string) => ({
  type: "aws",
  httpMethod: "POST",
  uri,
  credentials: apiRoleArn,
  requestParameters: {
    "integration.request.header.Content-Type": "'application/x-www-form-urlencoded'",
  },
  requestTemplates: {
    "application/json": "Action=SendMessage&MessageBody=$input.body",
  },
  responses: {
    default: {
      statusCode: "200",
      responseParameters: {},
      responseTemplates: {
        "application/json": '{"message": "Events sent for processing"}',
      },
    },
  },
});

type ParseSwaggerArgs = {
  accountId: string;
  apiRoleArn: string;
  authorizerArn: string;
  lambdaArn: string;
  region: aws.Region | undefined;
  swagger: any;
  isSwaggerV3?: boolean;
  queueArn?: string;
  queueName?: string;
};

export const parseSwagger = ({
  accountId,
  apiRoleArn,
  authorizerArn,
  lambdaArn,
  queueArn,
  queueName,
  region,
  swagger,
  isSwaggerV3,
}: ParseSwaggerArgs): string => {
  const uri = getUri(region, lambdaArn);
  const authorizerUri = getUri(region, authorizerArn);
  if (isSwaggerV3) {
    swagger.components ??= {};
    swagger.components.securitySchemes ??= {};
    swagger.components.securitySchemes.Authorizer = getAuthorizer(authorizerUri, apiRoleArn);
  } else {
    swagger["securityDefinitions"] = {
      Authorizer: getAuthorizer(authorizerUri, apiRoleArn),
    };
  }

  const paths = Object.keys(swagger.paths);
  paths.forEach((path) => {
    const methods = Object.keys(swagger.paths[path]);
    methods.forEach((method) => {
      const object = swagger.paths[path][method];

      if (!object["x-amazon-apigateway-integration"]) return;

      if (object["x-amazon-apigateway-integration"].type === "sqs" && queueArn) {
        const sqsUri = `arn:aws:apigateway:us-west-2:sqs:path/${accountId}/${queueName}`;
        object["x-amazon-apigateway-integration"] = getSQSIntegration(sqsUri, apiRoleArn);
      } else {
        object["x-amazon-apigateway-integration"] = getLambdaIntegration(uri, apiRoleArn);
      }
    });
  });

  return JSON.stringify(swagger);
};
