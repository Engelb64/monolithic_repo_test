import { QueueType } from "@core/sqs";

export type IDeclineMessage = {
  amount: number;
  cardToken: string;
  merchant: string;
  declineCode?: string;
  declineMessage?: string;
  expirationDate?: string;
};

export type ICardMiscRecord = {
  misc1: string;
  misc2: string;
  token: string;
};

export class TransactionsConfig {
  static getQueueName = (env: string, type: QueueType.Card | QueueType.Transaction): string => {
    const QueueNames: Record<QueueType.Card | QueueType.Transaction, string> = {
      [QueueType.Transaction]:
        "https://sqs.us-west-2.amazonaws.com/563373298995/cid-${env}-processor-xaction-e427e-8942-4485.fifo",
      [QueueType.Card]:
        "https://sqs.us-west-2.amazonaws.com/563373298995/cid-${env}-processor-card-e427e-8942-4485.fifo",
    };

    const template = QueueNames[type] ?? "";
    const envStr = String(env ?? "");
    return template.replace("${env}", envStr);
  };

  static enabledEnvVarName: Record<string, string> = {
    Transaction: "ProcessorTransactionQueueEnabled",
    Card: "ProcessorCardQueueEnabled",
  };
}
