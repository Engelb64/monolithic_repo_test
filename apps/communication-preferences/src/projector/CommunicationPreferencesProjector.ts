import type { IContext } from "@core/common";
import { EventProjector } from "@core/dynamodb";

import { entityType } from "../config";
import type { CommunicationPreferences } from "../model";

export default class CommunicationPreferencesProjector extends EventProjector<
  Record<string, CommunicationPreferences>
> {
  constructor(ctx: IContext) {
    super(ctx);

    this.on(entityType, "UPSERT", this.upsert);
    this.on(entityType, "DELETE", this.delete);
  }

  upsert = (data: Partial<CommunicationPreferences> & Pick<CommunicationPreferences, "userID">) => {
    // If a DELETE is followed by an UPSERT then the object was resurrected or replaced
    if (!this.projection) {
      this.projection = {};
    }

    this.projection[data.userID] = {
      ...this.projection[data.userID],
      ...data,
    } as CommunicationPreferences;
  };

  delete = (data: Partial<CommunicationPreferences> & Pick<CommunicationPreferences, "userID">) => {
    if (this.projection?.[data.userID]) {
      delete this.projection[data.userID];
    }
  };
}
