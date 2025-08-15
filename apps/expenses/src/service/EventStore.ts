import type { IExpense } from "@core/center-sdk";
import type { IContext } from "@core/common";
import { EventStoreBase, EventStoreV1, getEventStore, type IDBEventItem } from "@core/dynamodb";

import { ExpensesProjector } from "./ExpensesProjector";

export class EventStore {
  static async project(
    snapshot: IExpense,
    events: IDBEventItem[],
    ctx: IContext,
  ): Promise<IExpense> {
    const expenses = await ExpensesProjector.project(snapshot ? [snapshot] : null, events, ctx);
    // @ts-expect-error TS2322
    return expenses.length > 0 ? expenses[0] : null;
  }

  public static createEventStore(ctx?: IContext) {
    return new EventStoreV1("expense", "ID", "Expenses", this.project.bind(this), ctx);
  }

  static async writeEvent(
    ctx: IContext,
    {
      orgID,
      entityType,
      eventType,
      data,
    }: {
      data: any;
      entityType: string;
      eventType: string;
      orgID: string;
    },
  ): Promise<void> {
    const event = EventStoreBase.createEvent(entityType, eventType, orgID, data.ID, data);
    const eventStore = getEventStore(ctx);

    await eventStore.writeEvent(event, ctx);
    ctx.logger.verbose(`wrote eventBus event: ${entityType}.${eventType}`, { orgID, event });
  }
}
