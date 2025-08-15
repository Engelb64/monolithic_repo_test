/**
 * Methods for responding to cards-cardtemplatechanged SQS messages routed from
 * cdc-cardtemplates-*.fifo SNS.
 *
 * These methods are for events where something in the CardTemplate changed and
 * cards using that template must be updated.
 */

import type { TCardApplyTemplateChangesMessage } from "@core/cards-sdk";
import type { CDCDynamoSNSEvent, CDCSQSMessage } from "@core/cdc";
import { ApiResponse, type IApiResponse, type IContext } from "@core/common";
import type { ISQSClient } from "@core/sqs";

import type { ICardDependencies } from "../lambda";
import { Service, type TPartialCardByTemplateID } from "../service";

export async function handleCardTemplateChangedEvent(
  ctx: IContext,
  event: CDCSQSMessage,
): Promise<IApiResponse> {
  const message = JSON.parse(event.Message) as CDCDynamoSNSEvent;
  const templateID = message.keys?.ID as string | undefined;
  if (!templateID) {
    ctx.logger.error(
      "Malformed CDCDynamoSNSEvent sent to handleCardTemplateChangedEvent: no templateID",
      {
        event: { ...event, Message: message },
      },
    );
    return ApiResponse.noContent();
  }

  const cards = await Service.getPartialCardsByTemplateID(ctx, { templateID });
  for (const card of cards) {
    await queueTemplateChangedEvent(ctx, card);
  }

  return ApiResponse.noContent();
}

export async function queueTemplateChangedEvent(ctx: IContext, card: TPartialCardByTemplateID) {
  const sqsClient = (ctx.params as ICardDependencies).ApplyTemplateChangesSQS as ISQSClient;
  const message: TCardApplyTemplateChangesMessage = card;

  // TODO: switch to verbose() after feature has been deployed/tested
  ctx.logger.info("Enqueue card-apply-template-changes", { message });

  await sqsClient.send(message);
}
