import type { IUserCommunicationPreferences } from "@core/center-sdk";
import type { IContext } from "@core/common";
import { EventStoreV1, type IDBEventItem } from "@core/dynamodb";

import CommunicationPreferencesProjector from "../projector/CommunicationPreferencesProjector";

export default class EventStore {
  static async project(
    snapshot: IUserCommunicationPreferences,
    events: IDBEventItem[],
    ctx: IContext,
  ): Promise<IUserCommunicationPreferences> {
    const prefs = await new CommunicationPreferencesProjector(ctx).project(
      {
        [snapshot.userID]: snapshot,
      },
      events,
    );

    return prefs[snapshot.userID] ?? snapshot;
  }

  public static createEventStore(ctx?: IContext) {
    return new EventStoreV1(
      "communicationPreferences",
      "userID",
      "CommunicationPreferences",
      this.project.bind(this),
      ctx,
    );
  }
}
