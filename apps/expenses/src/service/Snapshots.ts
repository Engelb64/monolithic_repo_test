import type { IExpense } from "@core/center-sdk";
import type { IContext } from "@core/common";

import { AuditLogTrimmer } from "./AuditLogTrimmer";

export class Snapshots {
  static readonly AuditLogMaxLength = 25;

  static trimExpenseAuditLog(expense: Partial<IExpense>, ctx: IContext): Partial<IExpense> {
    if (expense?.events) {
      const toTrim = expense.events.length - Snapshots.AuditLogMaxLength;
      if (toTrim > 0) {
        ctx.logger.verbose(
          `dropping ${toTrim} events and keeping latest ${Snapshots.AuditLogMaxLength} before snapshot`,
        );
        expense.events = AuditLogTrimmer.instance.trim(expense.events, Snapshots.AuditLogMaxLength);
      }
    }
    return expense;
  }
}
