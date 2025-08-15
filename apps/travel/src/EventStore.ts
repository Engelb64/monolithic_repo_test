import type { IBooking } from "@core/center-sdk";
import { FeatureTogglesV2, type IContext, type IUser } from "@core/common";
import { EventStoreBase, EventStoreV1 } from "@core/dynamodb";

/** a type to ensure event data has an id (and isn't a promise) */
type IEventData = {
  ID: string;
};

type IUserUpdateEventData = Partial<IUser> & IEventData;

export class EventStore {
  static ENTITY_TYPE = "booking";

  public static createEventStore(ctx?: IContext): EventStoreV1<IBooking> {
    return new EventStoreV1<IBooking>(
      "override-in-writeEvent-methods",
      "orgID",
      undefined,
      undefined,
      ctx,
    );
  }

  // eslint-disable-next-line max-params
  static async writeEvent(
    orgID: string,
    eventType: string,
    data: IEventData,
    ctx: IContext,
  ): Promise<void> {
    const event = EventStoreBase.createEvent(this.ENTITY_TYPE, eventType, orgID, data.ID, data);
    const eventStore: EventStoreV1 = ctx.params!.eventStoreClient as EventStoreV1;

    await eventStore.writeEvent(event, ctx);

    ctx.logger.verbose(`wrote eventBus event: ${this.ENTITY_TYPE}.${eventType}`, { orgID, event });

    //Policies update event
    const hasPolicyToggle = await FeatureTogglesV2.orgHasToggle(
      orgID,
      "tmc.policyViolation.spotnana",
      ctx,
    );
    if (hasPolicyToggle && event?.data?.expenseID) {
      await TMCEventStore.writeEvent({ orgID, eventType: "policies", data, ctx });
    }
  }
}

export class UserEventStore {
  static ENTITY_TYPE = "user";

  // eslint-disable-next-line max-params
  static async writeEvent(
    orgID: string,
    eventType: string,
    data: IUserUpdateEventData,
    ctx: IContext,
    skipEvent: boolean,
  ): Promise<void> {
    const event: any = EventStoreBase.createEvent(
      this.ENTITY_TYPE,
      eventType,
      orgID,
      data.ID,
      data,
    );
    if (skipEvent) event.skip = true;
    const eventStore: EventStoreV1<any> = ctx.params?.eventStoreClient;

    await eventStore.writeEvent(event, ctx);
    ctx.logger.verbose(`wrote eventBus event: ${this.ENTITY_TYPE}.${eventType}`, { orgID, event });
  }
}

export class TMCEventStore {
  static ENTITY_TYPE = "tmc";

  static async writeEvent({
    orgID,
    eventType,
    data,
    ctx,
  }: {
    ctx: IContext;
    data: IEventData;
    eventType: string;
    orgID: string;
  }): Promise<void> {
    const event: any = EventStoreBase.createEvent(
      this.ENTITY_TYPE,
      eventType,
      orgID,
      data?.ID,
      data,
    );
    const eventStore: EventStoreV1<any> = ctx.params?.eventStoreClient;

    await eventStore.writeEvent(event, ctx);
    ctx.logger.verbose(`wrote eventBus event: ${this.ENTITY_TYPE}.${eventType}`, { orgID, event });
  }
}

export class ExpenseEventStore {
  static ENTITY_TYPE = "expense";

  static async writeEvent({
    orgID,
    eventType,
    updates,
    ctx,
    skipEvent,
  }: {
    ctx: IContext;
    eventType: string;
    orgID: string;
    updates: IEventData;
    skipEvent?: boolean;
  }): Promise<void> {
    const event: any = EventStoreBase.createEvent(
      this.ENTITY_TYPE,
      eventType,
      orgID,
      updates.ID,
      updates,
    );
    if (skipEvent) event.skip = true;
    const eventStore: EventStoreV1<any> = ctx.params?.eventStoreClient;

    await eventStore.writeEvent(event, ctx);
    ctx.logger.verbose(`wrote eventBus event: ${this.ENTITY_TYPE}.${eventType}`, { orgID, event });
  }
}

export class CostCenterEventStore {
  static ENTITY_TYPE = "costCenter";

  static async writeEvent({
    orgID,
    eventType,
    updates,
    ctx,
    skipEvent,
  }: {
    ctx: IContext;
    eventType: string;
    orgID: string;
    updates: IEventData;
    skipEvent?: boolean;
  }): Promise<void> {
    const event: any = EventStoreBase.createEvent(
      this.ENTITY_TYPE,
      eventType,
      orgID,
      updates.ID,
      updates,
    );
    if (skipEvent) event.skip = true;
    const eventStore: EventStoreV1<any> = ctx.params?.eventStoreClient;

    await eventStore.writeEvent(event, ctx);
    ctx.logger.verbose(`wrote eventBus event: ${this.ENTITY_TYPE}.${eventType}`, { orgID, event });
  }
}
