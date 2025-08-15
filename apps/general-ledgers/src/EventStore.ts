import type { IContext } from "@core/common";
import { EventStoreV1, type IDBEventItem } from "@core/dynamodb";

import { entityType } from "./consts";
import { GeneralLedgerProjector } from "./service";
import type { GeneralLedgerAccount } from "./types";

export class EventStore {
  static async project(
    snapshot: GeneralLedgerAccount,
    events: IDBEventItem[],
    ctx: IContext,
  ): Promise<GeneralLedgerAccount> {
    const glAccounts = await new GeneralLedgerProjector(ctx).project(
      { [snapshot.ID]: snapshot },
      events,
    );

    return glAccounts[snapshot.ID] ?? snapshot;
  }

  public static createEventStore(ctx?: IContext) {
    return new EventStoreV1(entityType, "ID", "GeneralLedger", this.project.bind(this), ctx);
  }
}
