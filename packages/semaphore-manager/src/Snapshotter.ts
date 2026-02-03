import type { IContext } from "@core/common";

import type { Snapshot } from "./Types";

export class Snapshotter {
  //IO operation. Skip coverage.
  /* istanbul ignore next */
  /**
   * Returns an empty snapshot.
   * @param orgID ID of the organization
   * @param ctx Center cloud context
   * @returns an empty snapshot
   */
  static async get(orgID: string, ctx: IContext): Promise<Snapshot> {
    //NOTE: We discussed whether to create snapshots or not. Ultimately it became too DB I/O intensive,
    //and for little benefit. By returning a time-constrained set of semaphore events, we can quickly
    //project them in memory, and older semaphores naturally fall off, thus achieving an auto-unlock effect.
    //
    //I'm leaving this code here to preserve the pattern, and so it can be more easily modified in the future
    //should anyone decide we need persistent snapshots, however they will be stored.
    //
    return {
      lockedEntities: [],
      dateTimestamp: new Date().toString(), //TODO: If the snapshot were persisted, we would store that timestamp here.
    };
  }
}
