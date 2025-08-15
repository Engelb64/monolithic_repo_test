import _ from "lodash";

import { Time, Utils, type IContext } from "@core/common";

import { FormFieldItemType, Snapshots } from "./Snapshots";
import type { IMessage, IMessageRecord } from "./Types";

export class Messages {
  static async getByOrgID({
    ctx,
    orgID,
    showDeleted = false,
    showCenterManagedFields = false,
  }: {
    ctx: IContext;
    orgID: string;
    showCenterManagedFields: boolean;
    showDeleted: boolean;
  }): Promise<IMessage[]> {
    const snapshotsResult = await Snapshots.getAllBy({
      orgID,
      includeDeletedFields: showDeleted,
      includeCenterManagedFields: showCenterManagedFields,
      ctx,
    });

    const messages = (snapshotsResult[FormFieldItemType.MESSAGE] as IMessageRecord[]) || [];

    ctx.logger.verbose(`Found ${messages.length} fields in orgID ${orgID}`);
    return messages;
  }

  static async create(
    ctx: IContext,
    orgID: string,
    message: IMessageRecord,
  ): Promise<IMessageRecord> {
    if (!message.ID) {
      message.ID = Utils.newID();
    }
    message.creatorID = ctx.user.ID;
    message.orgID = orgID;
    message.createdDateTime = Time.now();

    await Snapshots.writeEventAndSnapshot({
      orgID: message.orgID,
      entityType: "message",
      eventType: "create",
      item: message,
      // @ts-expect-error TS2345
      snapshot: null,
      ctx,
    });

    return message;
  }

  static async update({
    ctx,
    orgID,
    message,
    updates,
    eventType,
  }: {
    ctx: IContext;
    eventType: string;
    message: IMessageRecord;
    orgID: string;
    updates: Record<string, any>;
  }): Promise<IMessageRecord> {
    let snapshot: IMessageRecord = _.cloneDeep(message);

    snapshot = {
      ...snapshot,
      ...updates,
    };

    ctx.logger.verbose("Updating message: ", { messageID: message.ID });
    //Finally, write the event to the event store.
    await Snapshots.writeEventAndSnapshot({
      orgID,
      entityType: "message",
      eventType,
      item: message as IMessageRecord,
      snapshot,
      ctx,
    });

    return snapshot;
  }

  static async remove(message: IMessageRecord, ctx: IContext) {
    return Snapshots.deleteRecord(message, ctx);
  }
}
