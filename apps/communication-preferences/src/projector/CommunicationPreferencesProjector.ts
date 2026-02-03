import { type IUserCommunicationPreferences } from "@core/center-sdk";
import type { IContext } from "@core/common";
import { EventProjector } from "@core/dynamodb";

import { entityType } from "../config";

export default class CommunicationPreferencesProjector extends EventProjector<
  Record<string, IUserCommunicationPreferences>
> {
  constructor(ctx: IContext) {
    super(ctx);

    this.on(entityType, "UPSERT", this.upsert);
    this.on(entityType, "DELETE", this.delete);
  }

  upsert = (
    data: Partial<IUserCommunicationPreferences> & Pick<IUserCommunicationPreferences, "userID">,
  ) => {
    // If a DELETE is followed by an UPSERT then the object was resurrected or replaced
    if (!this.projection) {
      this.projection = {};
    }

    this.projection[data.userID] = {
      ...this.projection[data.userID],
      ...data,
    } as IUserCommunicationPreferences;
  };

  delete = (
    data: Partial<IUserCommunicationPreferences> & Pick<IUserCommunicationPreferences, "userID">,
  ) => {
    if (this.projection?.[data.userID]) {
      delete this.projection[data.userID];
    }
  };
}
