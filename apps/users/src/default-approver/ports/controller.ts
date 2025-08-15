import { type DefaultApprover } from "@core/center-sdk";

import type { DbEventName } from "../domain";
import type { DefaultApproverUpsertRequest, UserDefaultApprover } from "../domain/defaultApprover";

/**
 * `IController` interface represents the primary contract for controllers
 * handling various actions related to `DefaultApprover`.
 */
export type IController = {
  /**
   * creates event bridge event `DefaultApprover` using provided data in the cdc message.
   *
   * @param {DefaultApprover} event - The DefaultApprover from sqs message.
   * @returns {Promise<void>} A promise which resolves once processing is complete.
   */
  defaultApproverCreateEventBridge: (defaultApprover: DefaultApprover) => Promise<void>;

  /**
   * Processes changes in the `DefaultApprover` database stream.
   *
   * @param {DbEventName} event - The type of event that can occur (ex. 'INSERT').
   * @param {DefaultApprover} newImage - The new image of the `DefaultApprover` after the change.
   * @param {DefaultApprover} oldImage - The old image of the `DefaultApprover` before the change.
   * @returns {Promise<void>} A promise which resolves once processing is complete.
   */
  defaultApproverDBStream: (
    event: DbEventName,
    newImage?: DefaultApprover,
    oldImage?: DefaultApprover,
  ) => Promise<void>;

  /**
   * Updates `DefaultApprover` status to pending using provided data from schedule event.
   *
   * @param {DefaultApprover} defaultApprover - The Default Approver from scheduler event.
   * @returns {Promise<void>} A promise which resolves once processing is complete.
   */
  defaultApproverUpdateRecordByScheduleEvent: (defaultApprover: DefaultApprover) => Promise<void>;

  /**
   * Updates default approver and schedule on user using provided default approver.
   *
   * @param {DefaultApproverUpsertRequest} event - The DefaultApprover used to update user.
   * @returns {Promise<void>} A promise which resolves once processing is complete.
   */
  defaultApproverUpdateUser: (defaultApprover: DefaultApprover) => Promise<void>;

  /**
   * Updates `DefaultApprover` using provided data in the event.
   *
   * @param {DefaultApproverUpsertRequest} event - The DefaultApprover update request.
   * @returns {Promise<void>} A promise which resolves once processing is complete.
   */
  defaultApproverUpsert: (request: DefaultApproverUpsertRequest) => Promise<UserDefaultApprover>;
};
