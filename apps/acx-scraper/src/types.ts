import type { IContext } from "@core/common";

// TODO: replace with type from cid-sqs
export enum QueueControlMessageType {
  Start = "Start",
  Pause = "Pause",
}

// TODO: replace with type from cid-sqs
export enum QueueType {
  Level2Data = "Level2Data",
}

// TODO: replace with type from cid-sqs
export type IQueuedEnvelopeMsg = {
  body: any;
  type: QueueType;
};

// TODO: replace with type from cid-sqs
export type IQueuedControlMsg = {
  queue: QueueType;
  type: QueueControlMessageType;
};

export type IEventMetaData = {
  change: string;
  changeTime: string;
  changeType: string;
};

export class TransactionsConfig {
  static getQueueName = (ctx: IContext, type: QueueType): string => {
    const QueueNames: Record<string, string> = {
      Level2Data:
        "https://sqs.${region}.amazonaws.com/${accountID}/cid-${env}-level2-data-processor.fifo",
    };
    const template = QueueNames[type] ?? "";
    const region = String(ctx.config?.region ?? "");
    const accountID = String(ctx.accountID ?? "");
    const envStr = String(ctx.env ?? "");
    return template
      .replace("${region}", region)
      .replace("${accountID}", accountID)
      .replace("${env}", envStr);
  };
}
