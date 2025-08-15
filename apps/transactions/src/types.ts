import type { QueueType } from "@core/sqs";

export type AllowedQueueTypes = QueueType.Card | QueueType.Transaction;

const QueueNames: Record<AllowedQueueTypes, string> = {
  Transaction:
    "https://sqs.us-west-2.amazonaws.com/563373298995/cid-${env}-processor-xaction-e427e-8942-4485.fifo",
  Card: "https://sqs.us-west-2.amazonaws.com/563373298995/cid-${env}-processor-card-e427e-8942-4485.fifo",
};

const TopicNames: Record<AllowedQueueTypes, string> = {
  Transaction: "arn:aws:sns:${ctx.config.region}:${ctx.accountID}:card-transaction-${ctx.env}",
  Card: "card-change-${Env}",
};

export class TransactionsConfig {
  static getQueueName = (env: string, type: AllowedQueueTypes): string => {
    return QueueNames[type].replace("${env}", env);
  };

  static getTopicName = (ctx: any, type: AllowedQueueTypes): string => {
    return TopicNames[type]
      .replace("${ctx.env}", ctx.env)
      .replace("${ctx.config.region}", ctx.config.region)
      .replace("${ctx.accountID}", ctx.accountID);
  };

  static enabledEnvVarName: Record<AllowedQueueTypes, string> = {
    Transaction: "ProcessorTransactionQueueEnabled",
    Card: "ProcessorCardQueueEnabled",
  };
}
