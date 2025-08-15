import type { IContext } from "@core/common";
import { EventStoreV1, type IDBEventItem } from "@core/dynamodb";

import { ToggleProjector, type IFeatureToggleMap } from "./toggleProjector";

export default class EventStore {
  static async project(snapshot: IFeatureToggleMap, events: IDBEventItem[], ctx: IContext) {
    const prefs = (await new ToggleProjector(ctx).asyncProject(events, snapshot)) as any;
    return prefs.length > 0 ? prefs[0] : null;
  }

  public static createEventStore(ctx?: IContext) {
    return new EventStoreV1(
      "toggle",
      "patch",
      "feature-toggles",
      this.project.bind(EventStore),
      ctx,
    );
  }
}
