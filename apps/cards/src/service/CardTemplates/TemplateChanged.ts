/**
 * Methods for responding to card-templatechanged SQS messages routed from
 * cdc-cards-*.fifo SNS.
 *
 * These methods are for events where the card's templateID property changed, or
 * settings within that template changed, and changes should be propagated to
 * Corpay.
 */

import { getCardTemplateById } from "@core/card-templates-sdk/src/server";
import {
  ScheduledCardEventType,
  ScheduledEventStatus,
  type ScheduledCardEvent,
  type ScheduledCardLimitEvent,
  type TCardApplyTemplateChangesMessage,
} from "@core/cards-sdk";
import type { CDCDynamoSNSEvent, CDCSQSMessage } from "@core/cdc";
import { ApiResponse, type IApiResponse, type IContext } from "@core/common";

import { Service } from "../service";

/**
 * This function is similar to handleApplyTemplateChangesEvent but with a different input format.
 */
export async function handleTemplateChangedEvent(
  ctx: IContext,
  event: CDCSQSMessage,
): Promise<IApiResponse> {
  const message = JSON.parse(event.Message) as CDCDynamoSNSEvent;
  // TODO COR-3561: Remove this warning when applyCorpayProfile is implemented
  ctx.logger.warn("Received: handleTemplateChangedEvent is not yet implemented", {
    event: { ...event, message },
  });

  const cardID = message.keys.ID as string;
  if (!cardID) {
    ctx.logger.error("Malformed CDCDynamoSNSEvent for Cards table does not have keys.ID", {
      event: { ...event, Message: message },
    });
  }
  return await applyLimitsAndUpdateCorpay(ctx, { cardID });
}

/**
 * This function is similar to handleTemplateChangedEvent but with a different input format.
 */
export async function handleApplyTemplateChangesEvent(
  ctx: IContext,
  event: TCardApplyTemplateChangesMessage,
): Promise<IApiResponse> {
  // TODO COR-3561: Remove this warning when applyCorpayProfile is implemented
  ctx.logger.warn("Received: handleApplyTemplateChangesEvent is not yet implemented", {
    event,
  });
  return await applyLimitsAndUpdateCorpay(ctx, { cardID: event.ID });
}

/**
 * Given a cardID, ensure that its configured limits are accurate (both to its template
 * and any active schedules), saved to dynamodb, and pushed to Corpay.
 *
 * TODO: Move this method to a better shared location.
 */
async function applyLimitsAndUpdateCorpay(
  ctx: IContext,
  { cardID }: { cardID: string },
): Promise<IApiResponse> {
  const card = await Service.getCardByID(ctx, cardID);
  if (!card || card.isProvisioning) {
    return ApiResponse.noContent();
  }

  // Keep track of card changes so we only save to dynamoDB once
  const cardChangelog: string[] = [];

  const template = card.templateID
    ? await getCardTemplateById(ctx, card.orgID, card.templateID)
    : null;
  if (!template) {
    ctx.logger.warn("Cannot find template for card. Removing template from card.", {
      cardID: card.ID,
      templateID: card.templateID,
    });
    card.templateID = undefined;
    cardChangelog.push("remove templateID (not found)");
  }

  // An active limit schedule will override one or more of the limit values we send to Corpay.
  const activeTemporaryLimitSchedule = card.scheduledEvents?.find(
    (scheduledEvent: ScheduledCardEvent | ScheduledCardLimitEvent) => {
      return (
        scheduledEvent.type === ScheduledCardEventType.LimitChange &&
        scheduledEvent.status === ScheduledEventStatus.Active
      );
    },
  ) as ScheduledCardLimitEvent | undefined;

  if (activeTemporaryLimitSchedule) {
    if (template?.cardLimit && template.cardLimit !== activeTemporaryLimitSchedule.originalLimit) {
      // Update the originalLimit to match the current template value
      activeTemporaryLimitSchedule.originalLimit = template.cardLimit;
      cardChangelog.push("update schedule originalLimit to match template");
    }
    if (card.limit !== activeTemporaryLimitSchedule.limit) {
      // Ideally, this should never be out of sync, but let's enforce it just to be safe.
      // Set the card limit to match the schedule override
      card.limit = activeTemporaryLimitSchedule.limit;
      cardChangelog.push("update card limit to match active schedule");
    }
  } else if (template?.cardLimit && card.limit !== template.cardLimit) {
    card.limit = template.cardLimit;
    cardChangelog.push("update card limit to match template");
  }

  if (cardChangelog.length) {
    await Service.persistCardChanges(ctx, { cardInfo: card, logMessage: cardChangelog.join(", ") });
  }

  // TODO COR-3561: Push changes to Corpay (profileLimits, MCC limits, etc)

  return ApiResponse.noContent();
}
