import mappers from "./mappers";
import type { IEventBase } from "./types";

export class EventBridge {
  static parseEvent(event) {
    const entity = event.detail?.ns?.coll?.toLowerCase();

    if (!entity || !mappers[entity]) {
      throw new Error(`Unknown entity "${entity}"`);
    }

    return mappers[entity].parseEvent(event);
  }

  static prepareSNSEvent(ctx, event) {
    const parsed = EventBridge.parseEvent(event);

    if (!parsed) {
      ctx.logger.error("Event is not supported", { event });
      return null;
    }

    const { entityType, eventType, data, meta, key, changes, immediate } = parsed;

    if (meta.skip) {
      return null;
    }

    const topic = `eventbus-${entityType}-${eventType}-${ctx.env}`.toLowerCase();
    const message: IEventBase = {
      key,
      data,
      changes,
      entityType,
      eventType,
    };
    if (immediate) {
      message.immediate = immediate;
    }

    return {
      TopicArn: `arn:aws:sns:${ctx.config.region}:${ctx.accountID}:${topic}`,
      Message: JSON.stringify(message),
      MessageAttributes: {
        slot: {
          DataType: "String",
          StringValue: meta.alias || "stable",
        },
      },
    };
  }
}
