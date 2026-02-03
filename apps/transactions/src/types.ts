import type { QueueType } from "@core/sqs";

export type AllowedQueueTypes = QueueType.Card | QueueType.Transaction;

const getQueueUrl = (env: string, type: AllowedQueueTypes): string => {
  const QueueUrls: Record<AllowedQueueTypes, string> = {
    Transaction:
      "https://sqs.us-west-2.amazonaws.com/563373298995/cid-${env}-processor-xaction-e427e-8942-4485.fifo",
    Card: "https://sqs.us-west-2.amazonaws.com/563373298995/cid-${env}-processor-card-e427e-8942-4485.fifo",
  };
  const template = QueueUrls[type] ?? "";
  const envStr = String(env ?? "");
  return template.replace("${env}", envStr);
};

const getTopicArn = (ctx: any, type: AllowedQueueTypes): string => {
  const TopicArns: Record<AllowedQueueTypes, string> = {
    Transaction: "arn:aws:sns:${region}:${accountID}:card-transaction-${env}",
    Card: "card-change-${env}",
  };
  const template = TopicArns[type] ?? "";
  const region = String(ctx.config?.region ?? "");
  const accountID = String(ctx.accountID ?? "");
  const envStr = String(ctx.env ?? "");
  return template
    .replace("${region}", region)
    .replace("${accountID}", accountID)
    .replace("${env}", envStr);
};

export class TransactionsConfig {
  static getQueueName = (env: string, type: AllowedQueueTypes): string => {
    return getQueueUrl(env, type);
  };

  static getTopicName = (ctx: any, type: AllowedQueueTypes): string => {
    return getTopicArn(ctx, type);
  };

  static enabledEnvVarName: Record<AllowedQueueTypes, string> = {
    Transaction: "ProcessorTransactionQueueEnabled",
    Card: "ProcessorCardQueueEnabled",
  };
}
