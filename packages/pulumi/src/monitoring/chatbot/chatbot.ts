import type * as aws from "@pulumi/aws";
import * as awsn from "@pulumi/aws-native";
import type * as pulumi from "@pulumi/pulumi";

import {
  CHATBOT_GUARDTRAIL_DEFAULT_POLICIES,
  CHATBOT_ROLE_DEFAULT_POLICIES,
  createChatbotRole,
} from "../../iam/chatbot";

/**
 * Represents the configuration of a Cloud Chatbot.
 * @property {string} name - The name of the chatbot.
 * @property {string} fullName - The full name of the Chatbot (ex. expenses-bulkActionAlerts_prod).
 * @property {string} environment - The environment of the chatbot.
 * @property {string} accountId - The AWS account ID.
 * @property {string} serviceName - The name of the service (ex. expenses).
 * @property {awsn.chatbot.SlackChannelConfiguration} chatbot - The chatbot configuration.
 */
export type CloudChatbot = {
  accountId: string;
  chatbot: awsn.chatbot.SlackChannelConfiguration;
  environment: string;
  fullName: string;
  name: string;
  serviceName: string;
};

/**
 * Represents the properties required to create a Cloud Chatbot.
 * @property {string} name - The name of the chatbot. Required.
 * @property {string} environment - The environment of the chatbot. Required.
 * @property {string} serviceName - The name of the service (ex. expenses) Required.
 * @property {string} accountId - The AWS account ID. Required.
 * @property {string} slackChannelId - The Slack channel ID. Required.
 * @property {string} slackWorkspaceId - The Slack workspace ID. Required.
 */
export type CloudChatbotProps = {
  accountId: string;
  environment: string;
  name: string;
  serviceName: string;
  slackChannelId: string;
  slackWorkspaceId: string;
};

/**
 * A builder class for creating and configuring Cloud Chatbots.
 */
export class CloudChatbotBuilder {
  /**
   * The props to configure AWS Chatbot.
   */
  private props: CloudChatbotProps;

  /**
   * The list of IAM policy functions that will be applied to a channel role.
   */
  private chatbotPolicyFunctions: ((role: aws.iam.Role) => void)[];

  /**
   * The list of IAM policy ARNs that are applied as channel guardrails.
   * The AWS managed 'AdministratorAccess' policy is applied as a default if this is not set.
   */
  private guardrailPolicyArns: pulumi.Output<string>[];

  /**
   * ARNs of SNS topics which deliver notifications to AWS Chatbot, e.g., CloudWatch alarm notifications.
   */
  private snsTopicArns: pulumi.Output<string>[];

  /**
   * Creates a new CloudChatbotBuilder instance.
   * @param props - The properties required to create a Cloud Chatbot.
   */
  constructor(props: CloudChatbotProps) {
    // Validate required properties
    if (!props.name || !props.slackChannelId || !props.slackWorkspaceId) {
      throw new Error(
        "Required properties 'name', 'slackChannelId', and 'slackWorkspaceId' must be provided.",
      );
    }

    this.props = props;
    this.guardrailPolicyArns = CHATBOT_GUARDTRAIL_DEFAULT_POLICIES;
    this.chatbotPolicyFunctions = CHATBOT_ROLE_DEFAULT_POLICIES;
    this.snsTopicArns = [];
  }

  /**
   * Adds IAM policy functions to be applied to the channel role.
   * @param options - The IAM policy options.
   */
  addChannelRolePolicies(...permissions: ((role: aws.iam.Role) => void)[]) {
    this.chatbotPolicyFunctions = [...this.chatbotPolicyFunctions, ...permissions];
  }

  /**
   * Adds IAM policy ARNs to be applied as channel guardrails.
   * @param policyArns - The IAM policy ARNs.
   */
  addGuardrailPolicies(...policyArns: pulumi.Output<string>[]) {
    this.guardrailPolicyArns = [...this.guardrailPolicyArns, ...policyArns];
  }

  /**
   * Adds SNS topic ARNs for delivering notifications to AWS Chatbot.
   * @param topicArns - The SNS topic ARNs.
   */
  addSnsTopics(...topicArns: pulumi.Output<string>[]) {
    this.snsTopicArns = [...this.snsTopicArns, ...topicArns];
  }

  /**
   * Retrieves information about a Chatbot by its name.
   *
   * @param {string} chatbotName - The name of the Chatbot.
   * @param {string} accountId - The AWS account ID that owns the Chatbot.
   * @returns {Promise<awsn.chatbot.GetSlackChannelConfigurationResult>} - Information about the Chatbot.
   * @throws {Error} Throws an error if the Chatbot is not found or if there is an issue retrieving the Chatbot information.
   */
  static async getChatbot(
    chatbotName: string,
    accountId: string,
  ): Promise<awsn.chatbot.GetSlackChannelConfigurationResult> {
    try {
      const chatbotArn = getChatbotArn(accountId, chatbotName);
      const chatbot = await awsn.chatbot.getSlackChannelConfiguration({ arn: chatbotArn });

      return chatbot;
    } catch (error) {
      throw new Error(
        // @ts-expect-error TS18046
        `Failed to retrieve Chatbot information for ${chatbotName}. Error: ${error.message}`,
      );
    }
  }

  /**
   * Builds and returns a Cloud Chatbot based on the configured properties and policies.
   * If a chatbot with the same name already exists, it will add the SNS topics to the existing chatbot.
   * If not, it will create a new chatbot.
   * @returns The Cloud Chatbot.
   */
  build(): CloudChatbot {
    const { name, environment, accountId, serviceName, slackChannelId, slackWorkspaceId } =
      this.props;

    const shortName = `${serviceName}-${name}`;
    const fullName = `${shortName}_${environment}`;

    const chatbotRole = createChatbotRole({
      name,
      serviceName,
      permissions: this.chatbotPolicyFunctions,
    });

    const chatbot = new awsn.chatbot.SlackChannelConfiguration(`${shortName}-channel`, {
      configurationName: fullName,
      iamRoleArn: chatbotRole.arn,
      guardrailPolicies: this.guardrailPolicyArns,
      snsTopicArns: this.snsTopicArns,
      slackChannelId,
      slackWorkspaceId,
    });

    return { name, fullName, environment, accountId, serviceName, chatbot };
  }
}

/**
 * Generates the Chatbot ARN for based on the provided props.
 *
 * @param {string} accountId - The AWS account ID that owns the Chatbot.
 * @param {string} chatbotName - The name of the Chatbot config.
 * @returns {aws.ARN} - The ARN of the Chatbot.
 */
export const getChatbotArn = (accountId: string, chatbotName: string): aws.ARN => {
  return `arn:aws:chatbot::${accountId}:chat-configuration/slack-channel/${chatbotName}`;
};

/**
 * Extracts the Chatbot name from the provided Chatbot ARN.
 *
 * @param {aws.ARN} chatbotArn - The ARN of the Chatbot.
 * @returns {string} - The name of the Chatbot.
 */
export const getChatbotNameFromArn = (chatbotArn: aws.ARN): string => {
  // Chatbot ARNs have a specific format: arn:aws:chatbot::account-id:chat-configuration/slack-channel/chatbot-name
  // You can parse the ARN to extract the Chatbot name.
  const arnParts = chatbotArn.split("/");
  if (arnParts.length === 3) {
    return arnParts[2] ?? "";
  } else {
    throw new Error("Invalid ARN format for Chatbot.");
  }
};
