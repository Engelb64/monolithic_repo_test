import type pulumi from "@pulumi/pulumi";

import {
  CLOUD_RESOURCE_TYPE_DYNAMODB,
  CLOUD_RESOURCE_TYPE_LAMBDA,
  CLOUD_RESOURCE_TYPE_SNS,
  CLOUD_RESOURCE_TYPE_SQS,
  CLOUD_RESOURCE_TYPE_SQS_DLQ,
  CLOUD_RESOURCE_TYPE_STEP_FUNCTIONS,
  type CloudResourceType,
} from "../types";

/**
 * Generates a markdown link to the AWS console for a given resource.
 *
 * @param {pulumi.Output<string>} resourceName - The name of the resource.
 * @param {CloudResourceType} resourceType - The type of the resource.
 * @param {string} region - The AWS region where the resource is located.
 * @param {string} accountId - The AWS account id where the resource is located.
 * @returns {string} - A markdown formatted string containing a link to the AWS console for the resource.
 */
export const generateCloudResourceLinkMarkdown = (
  resourceName: pulumi.Output<string>,
  resourceType: CloudResourceType,
  region: string,
  accountId: string,
): pulumi.Output<string> => {
  return resourceName.apply((name) => {
    let consoleLink: string;
    let resourceKind: string;

    switch (resourceType) {
      case CLOUD_RESOURCE_TYPE_LAMBDA:
        consoleLink = `https://${region}.console.aws.amazon.com/lambda/home?region=${region}#/functions/${name}`;
        resourceKind = "Function";
        break;
      case CLOUD_RESOURCE_TYPE_SQS:
      case CLOUD_RESOURCE_TYPE_SQS_DLQ:
        consoleLink = `https://${region}.console.aws.amazon.com/sqs/v2/home?region=${region}#/queues/https%3A%2F%2Fsqs.${region}.amazonaws.com%2F${accountId}%2F${name}`;
        resourceKind = "Queue";
        break;
      case CLOUD_RESOURCE_TYPE_DYNAMODB:
        consoleLink = `https://${region}.console.aws.amazon.com/dynamodbv2/home?region=${region}#table?name=${name}`;
        resourceKind = "Table";
        break;
      case CLOUD_RESOURCE_TYPE_STEP_FUNCTIONS:
        consoleLink = `https://${region}.console.aws.amazon.com/states/home?region=${region}#/statemachines/view/arn:aws:states:${region}:${accountId}:stateMachine:${name}`;
        resourceKind = "State Machine";
        break;
      case CLOUD_RESOURCE_TYPE_SNS:
        consoleLink = `https://${region}.console.aws.amazon.com/sns/v3/home?region=${region}#/topic/arn:aws:sns:${region}:${accountId}:${name}`;
        resourceKind = "Topic";
        break;
      default:
        throw new Error(`Unsupported resource type: ${resourceType}`);
    }

    return `## ${name} 
[button:primary:Go To ${resourceKind}](${consoleLink})`;
  });
};

/**
 * Generate markdown header for a TextWidget.
 *
 * @param header - The header of the dashboard section.
 * @returns Markdown-formatted string for use in TextWidget.
 */
export const generateSectionHeaderMarkdown = (header: string): string => {
  return `# ${header.toUpperCase()}`;
};

/**
 * Constructs the ARN (Amazon Resource Name) for an AWS CloudWatch Dashboard.
 *
 * @param {string} region - The AWS region (e.g., 'us-west-2').
 * @param {string} accountId - Your AWS account number.
 * @param {string} dashboardName - The name of the CloudWatch Dashboard.
 * @returns {string} The ARN of the CloudWatch Dashboard.
 */
export const buildDashboardArn = (
  region: string,
  accountId: string,
  dashboardName: string,
): string => {
  return `arn:aws:cloudwatch:${region}:${accountId}:dashboard/${dashboardName}`;
};

/**
 * Constructs the URL to access an AWS CloudWatch Dashboard in the AWS Console.
 *
 * @param {string} region - The AWS region (e.g., 'us-west-2').
 * @param {string} dashboardName - The name of the CloudWatch Dashboard.
 * @returns {string} The URL to access the CloudWatch Dashboard.
 */
export const buildDashboardUrl = (region: string, dashboardName: string): string => {
  return `https://${region}.console.aws.amazon.com/cloudwatch/home?region=${region}#dashboards/dashboard/${dashboardName}`;
};
