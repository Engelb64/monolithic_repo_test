import type { IExpenseEvent } from "@core/center-sdk";

export class AuditLogTrimmer {
  private static _instance: AuditLogTrimmer;
  public static get instance(): AuditLogTrimmer {
    if (!AuditLogTrimmer._instance) {
      AuditLogTrimmer._instance = new AuditLogTrimmer();
    }

    return AuditLogTrimmer._instance;
  }

  private static keepEventTypes: string[] = [
    "create",
    "addComment",
    "sendBack",
    "approve",
    "settle",
    "deny",
    "reject",
    "submit",
  ];

  public trim(events: IExpenseEvent[], maxItems: number): IExpenseEvent[] {
    // If it's already short enough then we're done
    if (events.length <= maxItems) {
      return events;
    }
    // Let's scan through the events and delete what we can
    let removeCount = events.length - maxItems;
    for (let i = 0; removeCount > 0 && i < events.length; i++) {
      const event = events[i];
      // @ts-expect-error TS18048
      if (!AuditLogTrimmer.keepEventTypes.includes(event.type)) {
        events.splice(i, 1);
        removeCount--;
        i--;
      }
    }
    return events;
  }
}
