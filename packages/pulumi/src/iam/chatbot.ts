import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import { AWS_API_VERSION } from "../shared";
import { attachPolicyToRole } from "./shared";

/**
 * This AWS Identity and Access Management (IAM) policy allows AWS Chatbot to assume
 * a role with specific permissions.
 *
 * This policy is used to grant AWS Chatbot the necessary permissions to execute actions
 * on your behalf in AWS services.
 *
 * Policy Usage:
 * - Attach this policy to an IAM role that AWS Chatbot assumes when executing commands
 *   or actions on behalf of a chat channel.
 */
export const CHATBOT_ASSUME_ROLE_POLICY = {
  Version: AWS_API_VERSION,
  Statement: [
    {
      Action: "sts:AssumeRole",
      Principal: {
        Service: "chatbot.amazonaws.com",
      },
      Effect: "Allow",
    },
  ],
};

/**
 * This AWS Identity and Access Management (IAM) policy allows AWS Chatbot to invoke AWS Lambda functions.
 *
 * This policy grants AWS Chatbot the necessary permissions to invoke Lambda functions asynchronously
 * or synchronously.
 *
 * Policy Usage:
 * - Attach this policy to an IAM role that AWS Chatbot assumes when executing commands or actions
 *   that require invoking Lambda functions.
 * - Ensure that the "Resource" section is properly configured to specify the Lambda functions or resources
 *   that AWS Chatbot is allowed to invoke.
 */
export const CHATBOT_LAMBDA_INVOKE_POLICY = {
  Version: AWS_API_VERSION,
  Statement: [
    {
      Effect: "Allow",
      Action: ["lambda:invokeAsync", "lambda:invokeFunction"],
      Resource: "*",
    },
  ],
};

/**
 * This AWS Identity and Access Management (IAM) policy allows AWS Chatbot to receive notifications
 * and access CloudWatch metrics for monitoring purposes.
 *
 * This policy grants AWS Chatbot the necessary permissions to describe, get, and list CloudWatch
 * resources for receiving notifications.
 *
 * Policy Usage:
 * - Attach this policy to an IAM role that AWS Chatbot assumes when receiving notifications
 *   or accessing CloudWatch metrics for monitoring.
 * - Ensure that the "Resource" section is properly configured to specify the CloudWatch resources
 *   or resource patterns that AWS Chatbot is allowed to access.
 */
export const CHATBOT_NOTIFICATIONS_ONLY_POLICY = {
  Version: AWS_API_VERSION,
  Statement: [
    {
      Action: ["cloudwatch:Describe*", "cloudwatch:Get*", "cloudwatch:List*"],
      Effect: "Allow",
      Resource: "*",
    },
  ],
};

/**
 * This AWS Identity and Access Management (IAM) policy restricts AWS Chatbot to read-only commands
 * while denying other actions to ensure read-only access.
 *
 * This policy denies AWS Chatbot the permissions to perform specific actions related to IAM, S3,
 * SSM, STS, KMS, Cognito, EC2, ECR, GameLift, Lightsail, Redshift, and Storage Gateway.
 *
 * Policy Usage:
 * - Attach this policy to an IAM role that AWS Chatbot assumes when executing read-only commands.
 * - Ensure that the "Resource" section is properly configured to specify the allowed or denied resources.
 */
export const CHATBOT_READ_ONLY_COMMANDS_POLICY = {
  Version: AWS_API_VERSION,
  Statement: [
    {
      Effect: "Deny",
      Action: [
        "iam:*",
        "s3:GetBucketPolicy",
        "ssm:*",
        "sts:*",
        "kms:*",
        "cognito-idp:GetSigningCertificate",
        "ec2:GetPasswordData",
        "ecr:GetAuthorizationToken",
        "gamelift:RequestUploadCredentials",
        "gamelift:GetInstanceAccess",
        "lightsail:DownloadDefaultKeyPair",
        "lightsail:GetInstanceAccessDetails",
        "lightsail:GetKeyPair",
        "lightsail:GetKeyPairs",
        "redshift:GetClusterCredentials",
        "storagegateway:DescribeChapCredentials",
      ],
      Resource: ["*"],
    },
  ],
};

/**
 * Creates or retrieves the AWS IAM policy ARN for granting AWS Chatbot the necessary permissions to invoke Lambda functions.
 * @returns The ARN of the AWS IAM policy.
 */
export const createLambdaInvokePolicy = (): pulumi.Output<string> => {
  const policy = new aws.iam.Policy("chatbot-lambda-invoke-policy", {
    description:
      "This policy grants AWS Chatbot the necessary permissions to invoke Lambda functions.",
    policy: JSON.stringify(CHATBOT_LAMBDA_INVOKE_POLICY),
  });

  return policy.arn;
};

/**
 * Creates or retrieves the AWS IAM policy ARN for granting AWS Chatbot the necessary permissions to describe, get, and list CloudWatch resources for receiving notifications.
 * @returns The ARN of the AWS IAM policy.
 */
export const createNotificationsOnlyPolicy = (): pulumi.Output<string> => {
  const policy = new aws.iam.Policy("chatbot-notifications-only-policy", {
    description:
      "This policy grants AWS Chatbot the necessary permissions to describe, get, and list CloudWatch resources for receiving notifications.",
    policy: JSON.stringify(CHATBOT_NOTIFICATIONS_ONLY_POLICY),
  });

  return policy.arn;
};

/**
 * Creates or retrieves the AWS IAM policy ARN for denying AWS Chatbot permissions to perform specific actions related to IAM, S3, SSM, STS, KMS, Cognito, EC2, ECR, GameLift, Lightsail, Redshift, and Storage Gateway.
 * @returns The ARN of the AWS IAM policy.
 */
export const createReadOnlyCommandsPolicy = (): pulumi.Output<string> => {
  const policy = new aws.iam.Policy("chatbot-read-only-commands-policy", {
    description:
      "This policy denies AWS Chatbot the permissions to perform specific actions related to IAM, S3, SSM, STS, KMS, Cognito, EC2, ECR, GameLift, Lightsail, Redshift, and Storage Gateway.",
    policy: JSON.stringify(CHATBOT_READ_ONLY_COMMANDS_POLICY),
  });

  return policy.arn;
};

/**
 * The ARN of the AWS IAM policy for granting AWS Chatbot the necessary permissions to invoke Lambda functions.
 */
export const LAMBDA_INVOKE_CHATBOT_POLICY_ARN = createLambdaInvokePolicy();

/**
 * The ARN of the AWS IAM policy for granting AWS Chatbot the necessary permissions to describe, get, and list CloudWatch resources for receiving notifications.
 */
export const NOTIFICATIONS_ONLY_CHATBOT_POLICY_ARN = createNotificationsOnlyPolicy();

/**
 * The ARN of the AWS IAM policy for denying AWS Chatbot permissions to perform specific actions related to IAM, S3, SSM, STS, KMS, Cognito, EC2, ECR, GameLift, Lightsail, Redshift, and Storage Gateway.
 */
export const READ_ONLY_COMMANDS_CHATBOT_POLICY_ARN = createReadOnlyCommandsPolicy();

/**
 * The ARN of the AWS IAM managed policy for granting AWS Chatbot access to AWS Incident Manager Resolver.
 */
export const INCIDENT_MANAGER_RESOLVER_ACCESS_CHATBOT_POLICY_ARN = pulumi.output(
  aws.iam.ManagedPolicy.AWSIncidentManagerResolverAccess,
);

/**
 * The ARN of the AWS IAM managed policy for granting AWS Chatbot read-only access to AWS Resource Explorer.
 */
export const RESOURCE_EXPLORER_READ_ONLY_ACCESS_CHATBOT_POLICY_ARN = pulumi.output(
  aws.iam.ManagedPolicy.AWSResourceExplorerReadOnlyAccess,
);

/**
 * The ARN of the AWS IAM managed policy for granting AWS Chatbot permissions to interact with AWS Support services.
 */
export const AWS_SUPPORT_ACCESS_CHATBOT_POLICY_ARN = pulumi.output(
  aws.iam.ManagedPolicy.AWSSupportAccess,
);

/**
 * The ARN of the AWS IAM managed policy for granting read-only access to AWS resources.
 */
export const READ_ONLY_ACCESS_CHATBOT_POLICY_ARN = pulumi.output(
  aws.iam.ManagedPolicy.ReadOnlyAccess,
);

/**
 * The default AWS IAM policies to be applied as channel guardrails for AWS Chatbot.
 */
export const CHATBOT_GUARDTRAIL_DEFAULT_POLICIES = [
  RESOURCE_EXPLORER_READ_ONLY_ACCESS_CHATBOT_POLICY_ARN,
  READ_ONLY_ACCESS_CHATBOT_POLICY_ARN,
  NOTIFICATIONS_ONLY_CHATBOT_POLICY_ARN,
  READ_ONLY_COMMANDS_CHATBOT_POLICY_ARN,
];

/**
 * Attaches the AWS IAM policy for granting AWS Chatbot the necessary permissions to invoke Lambda functions to the IAM role.
 * @param role - The IAM role to which the policy will be attached.
 */
export const withLambdaInvokePermission = (role: aws.iam.Role) => {
  attachPolicyToRole(role, LAMBDA_INVOKE_CHATBOT_POLICY_ARN, "chatbot-lambda-invoke-policy");
};

/**
 * Attaches the AWS IAM policy for granting AWS Chatbot the necessary permissions to describe, get, and list CloudWatch resources for receiving notifications to the IAM role.
 * @param role - The IAM role to which the policy will be attached.
 */
export const withNotificationsOnlyPermission = (role: aws.iam.Role) => {
  attachPolicyToRole(
    role,
    NOTIFICATIONS_ONLY_CHATBOT_POLICY_ARN,
    "chatbot-notifications-only-policy",
  );
};

/**
 * Attaches the AWS IAM policy for denying AWS Chatbot permissions to perform specific actions related to IAM, S3, SSM, STS, KMS, Cognito, EC2, ECR, GameLift, Lightsail, Redshift, and Storage Gateway to the IAM role.
 * @param role - The IAM role to which the policy will be attached.
 */
export const withReadOnlyCommandsPermission = (role: aws.iam.Role) => {
  attachPolicyToRole(
    role,
    READ_ONLY_COMMANDS_CHATBOT_POLICY_ARN,
    "chatbot-read-only-commands-policy",
  );
};

/**
 * Attaches the AWS IAM managed policy for granting AWS Chatbot access to AWS Incident Manager Resolver to the IAM role.
 * @param role - The IAM role to which the policy will be attached.
 */
export const withIncidentManagerPermission = (role: aws.iam.Role) => {
  attachPolicyToRole(
    role,
    INCIDENT_MANAGER_RESOLVER_ACCESS_CHATBOT_POLICY_ARN,
    "chatbot-incident-manager-policy",
  );
};

/**
 * Attaches the AWS IAM managed policy for granting AWS Chatbot read-only access to AWS Resource Explorer to the IAM role.
 * @param role - The IAM role to which the policy will be attached.
 */
export const withResourceExplorerPermission = (role: aws.iam.Role) => {
  attachPolicyToRole(
    role,
    RESOURCE_EXPLORER_READ_ONLY_ACCESS_CHATBOT_POLICY_ARN,
    "chatbot-resource-explorer-policy",
  );
};

/**
 * Attaches the AWS IAM managed policy for granting AWS Chatbot permissions to interact with AWS Support services to the IAM role.
 * @param role - The IAM role to which the policy will be attached.
 */
export const withAwsSupportPermission = (role: aws.iam.Role) => {
  attachPolicyToRole(role, AWS_SUPPORT_ACCESS_CHATBOT_POLICY_ARN, "chatbot-aws-support-policy");
};

/**
 * Attaches the AWS IAM managed policy for granting read-only access to AWS resources to the IAM role.
 * @param role - The IAM role to which the policy will be attached.
 */
export const withReadOnlyPermission = (role: aws.iam.Role) => {
  attachPolicyToRole(role, READ_ONLY_ACCESS_CHATBOT_POLICY_ARN, "chatbot-read-only-policy");
};

/**
 * The default AWS IAM policies to be applied to the channel for AWS Chatbot.
 */
export const CHATBOT_ROLE_DEFAULT_POLICIES = [
  withResourceExplorerPermission,
  withNotificationsOnlyPermission,
  withReadOnlyCommandsPermission,
  withReadOnlyPermission,
];

/**
 * Type for the properties required to create an IAM role for AWS Chatbot.
 *
 * @property {string} name - The name of the channel for which to create the IAM role. Required.
 * @property {string} serviceName - The name of the service (ex. expenses) Required.
 * @property {((role: aws.iam.Role) => void)[]} permissions - Optional list of functions to configure the IAM role with policies and attachments.
 */
export type ChatbotRoleProps = {
  name: string;
  serviceName: string;
  permissions?: ((role: aws.iam.Role) => void)[];
};

/**
 * Creates an IAM role for AWS Chatbot with the specified properties and attaches policies or policy ARNs
 * based on the provided option functions.
 *
 * @param props - The properties for creating the IAM role.
 * @returns The created IAM role for AWS Chatbot.
 */
export const createChatbotRole = (props: ChatbotRoleProps): aws.iam.Role => {
  const { name, serviceName, permissions } = props;

  const shortName = `${serviceName}-${name}`;
  // Create the IAM role for AWS Chatbot
  const role = new aws.iam.Role(`${shortName}-chatbot-role`, {
    assumeRolePolicy: JSON.stringify(CHATBOT_ASSUME_ROLE_POLICY),
  });

  // Execute the provided options functions to configure the role
  if (permissions) {
    permissions.forEach((configureRole) => {
      configureRole(role);
    });
  }

  return role;
};
