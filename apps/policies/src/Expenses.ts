import { Expenses as ExpensesServiceExports, type IExpense } from "@core/center-sdk";
import type { IContext, IUser } from "@core/common";
import { EventStoreV1, type EventStoreBase } from "@core/dynamodb";

export class Expenses {
  private static eventStoreInstanceCache: Record<string, EventStoreBase<IExpense>> = {};

  public static getEventStore(ctx: IContext): EventStoreBase<IExpense> {
    const key = ctx.env;
    if (!Expenses.eventStoreInstanceCache[key]) {
      // @ts-expect-error TS2322
      const project: (snapshot, event, ctx) => Promise<IExpense> = () => null;

      Expenses.eventStoreInstanceCache[key] = EventStoreV1.GetEventStore(
        "expense",
        "ID",
        "Expenses",
        project,
        ctx as any,
      );
    }

    // @ts-expect-error TS2322
    return Expenses.eventStoreInstanceCache[key];
  }

  static createSetApproverEvent(expense: IExpense, approver: IUser, costCenter): any {
    const event = approver
      ? {
          ID: expense.ID,
          approver: {
            ID: approver.ID,
            fullName: `${approver.firstName} ${approver.lastName}`,
          },
          userID: expense.userID,
          userFullName: expense.userFullName,
        }
      : {
          ID: expense.ID,
          costCenter: {
            ID: costCenter.ID,
            name: costCenter.name,
          },
          userID: expense.userID,
          userFullName: expense.userFullName,
        };

    return event;
  }

  static async writeEvent({
    orgID,
    eventType,
    data,
    ctx,
  }: {
    ctx: IContext;
    data: unknown;
    eventType: string;
    orgID: string;
  }) {
    const eventStore = Expenses.getEventStore(ctx);
    const event = eventStore.createEvent(eventType, orgID, data);

    await eventStore.writeEvent(event, ctx as any);
  }

  static async getIDsByUserID({
    userID,
    ctx,
    statuses = null,
    limit = -1,
  }: {
    ctx: IContext;
    userID: string;
    limit?: number;
    statuses?: string[] | null;
  }): Promise<string[]> {
    const filter = `userID[eq]:${userID};`;
    const queryParams = { filter, limit, expenseidsonly: true, status: (statuses || []).join(",") };

    try {
      const expenses = await ExpensesServiceExports.searchExpensesPrivate(
        ctx,
        queryParams,
        ctx.user.orgID,
      );
      const ids = expenses.map((expense) => expense.ID);
      ctx.logger.verbose(`Retrieved ${expenses.length} expenses for user "${userID}"`);
      ctx.logger.verbose("expensesIDS", { ids });
      if (ids.filter((x) => !x).length) {
        ctx.logger.error(`${ids.filter((x) => !x).length} expense IDs returned as undefined`);
      }
      return ids;
    } catch (err) {
      ctx.logger.error(`Failed to get expenses for user ${userID}.`, { error: err });
      throw err;
    }
  }
}
