import type { IContext } from "@core/common";

export const getCardCleanupQueueUrl = (ctx: IContext) =>
  `https://sqs.${ctx.config?.region}.amazonaws.com/${ctx.accountID}/cards-card-cleanup_${ctx.env}`;
