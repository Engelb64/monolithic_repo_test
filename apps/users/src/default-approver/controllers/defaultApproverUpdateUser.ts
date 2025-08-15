import isEqual from "lodash/isEqual";
import isNil from "lodash/isNil";

import { Jobs, NOT_REVIEWED_STATUSES, type DefaultApprover } from "@core/center-sdk";
import {
  RoleCode,
  Time,
  type IContext,
  type IDefaultApprover,
  type IUser,
  type IUserEventData,
} from "@core/common";
import type { DefaultApproverSchedule } from "@core/common/src/interfaces/User";
import type { ILogger } from "@core/logger";

import { Expenses } from "../../../../policies/src/Expenses";
import { Utils as LocalUtils } from "../../../../policies/src/utils";
import { UserUtilities } from "../../service/utils";
import type { Schedule } from "../domain/defaultApprover";
import type { DefaultApproverController } from "./base";

/**
 * Factory function to create a handler for updating User after default approver change in dynamo.
 *
 * This function returns a higher-order function that encapsulates the `DefaultApproverController` instance.
 * The returned function is specifically tailored to handle `DefaultApprover` objects, which
 * are expected to carry all necessary information to perform an update operation on Default Approver.
 *
 * @param controller - An instance of the `DefaultApproverController` that encapsulates
 *                                             the dependencies and functionalities required to update the
 *                                             Default Approver, including access to the appropriate
 *                                             database repository methods.
 * @returns A function that accepts a `DefaultApprover` object as a parameter and
 *                     returns a Promise, which resolves to void upon successful execution of the update
 *                     operation or throws an error if the update fails.
 */
export const defaultApproverUpdateUserFunc =
  (controller: DefaultApproverController) =>
  async (defaultApprover: DefaultApprover): Promise<void> => {
    if (!controller.ctx) {
      controller.logger.error("Context not defined");
      throw new Error("Context not defined");
    }

    const isEffectiveDefaultApproverEnabled =
      await controller.ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: defaultApprover.orgId },
        },
        "release-effective-approver",
      );

    const isSpotnanaDefaultApproverEnabled =
      await controller.ctx.params?.featureFlags?.getFlagValue(
        {
          organization: { key: defaultApprover.orgId },
        },
        "release-spotnana-default-approver",
      );

    if (!isEffectiveDefaultApproverEnabled) {
      controller.logger.info("No 'release-effective-approver' feature flag");
      throw new Error("Feature Flag 'release-effective-approver' is not enabled");
    }
    // update user when new record is created/updated (if status from PENDING to PROCESSED)

    // current default approver as of now for user
    const currentDefaultApprover = await controller.dbRepository.getCurrentDefaultApproverRecord({
      orgID: defaultApprover.orgId,
      userID: defaultApprover.userId,
    });

    if (!currentDefaultApprover) {
      controller.logger.info("No current default approver record found.");
    }

    // all pending schedules to be added to user
    const existingScheduleDefaultApproverRecords =
      await controller.dbRepository.getPendingScheduleDefaultApproverRecords({
        orgID: defaultApprover.orgId,
        userID: defaultApprover.userId,
      });

    // check current user and remove ALL pending schedules if they aren't found or are archived
    // throws at the end
    const { user: currentUser } = await CheckUser({
      ctx: controller.ctx,
      controller,
      orgID: defaultApprover.orgId,
      pendingSchedules: existingScheduleDefaultApproverRecords,
      userID: defaultApprover.userId,
    });

    if (!defaultApprover?.id) {
      controller.logger.error(
        "default approver record id not populated. should not be possible",
        defaultApprover,
      );
      throw new Error("default approver record id not populated. should not be possible");
    }

    // check new approver user and remove pending schedule if needed
    const { schedules: remainingSchedules, defaultApproverUser: newDefaultApproverUser } =
      await CheckApproverUser({
        ctx: controller.ctx,
        controller,
        defaultApproverRecord: defaultApprover,
        orgID: defaultApprover.orgId,
        approverID: defaultApprover.approverId,
        defaultApproverRecordID: defaultApprover.id,
        pendingSchedules: existingScheduleDefaultApproverRecords,
      });

    // format pending schedules for stamping on user
    // order dates with the next date first in the array (ASC)
    const schedules: Schedule[] = remainingSchedules
      ?.map(({ effectiveDate, fromEffectiveDate, approverId, id }) => {
        if (!effectiveDate) {
          controller.logger.error("Schedule with no effectiveDate found. This should not happen.");
          throw new Error("Schedule with no effectiveDate found. This should not happen.");
        }

        return {
          ID: id,
          effectiveDate,
          fromEffectiveDate,
          defaultApproverID: approverId,
        };
      })
      .sort((a, b) => {
        // ISO Date format YYYY-MM-DD guarantees correct default order
        return a.effectiveDate.localeCompare(b.effectiveDate);
      });

    if (!defaultApprover?.updatedAt) {
      throw new Error("Incoming record has no 'updatedAt' value");
    }

    const parsedPassedInUpdatedAt = Time.parseDateTime(defaultApprover.updatedAt);
    const parsedCurrentUpdatedAt = Time.parseDateTime(currentDefaultApprover?.updatedAt);

    // if incoming record is older than the current approver record (by updatedAt) OR
    // the incoming record has a status of PENDING
    // keep record as current
    // else set to incoming record
    // NOTE: if record updatedAt is updated, then it will show up as the later record and be set as approver
    // if we decide we need to update records from the past, then perhaps we need another field (perhaps processedAt)
    // to keep track of status changes and when they happened
    const validDefaultApprover =
      !parsedPassedInUpdatedAt ||
      !parsedCurrentUpdatedAt ||
      parsedPassedInUpdatedAt < parsedCurrentUpdatedAt ||
      defaultApprover.status === "PENDING"
        ? (currentDefaultApprover?.approverId ?? null)
        : (defaultApprover.approverId ?? null);

    // object to be stamped on user
    const userUpdates = {
      defaultApproverSchedule: schedules,
      defaultApprover: {
        ID: validDefaultApprover,
      },
    };

    // update user
    await AddUpdateUserEvent(controller, {
      currentUser,
      newDefaultApproverUser,
      userUpdates,
      isSpotnanaDefaultApproverEnabled,
    });

    // should be conditional based on default approver changing
    // Reevaluate Expense Policies after approver change
    await ExpensePolicyRun({
      ctx: controller.ctx,
      logger: controller.logger,
      orgID: defaultApprover.orgId,
      userID: defaultApprover.userId,
    });

    return;
  };

// CheckUser determines if user exists and is active (not archived)
// sets all pending schedules to cancelled and updates user object's schedules if found, but archived
// errors at the end if user is not active OR not found
async function CheckUser({
  ctx,
  controller,
  orgID,
  pendingSchedules,
  userID,
}: {
  controller: DefaultApproverController;
  ctx: IContext;
  orgID: string;
  pendingSchedules: DefaultApprover[];
  userID: string;
}): Promise<{ user: IUser }> {
  try {
    const { user: foundUser } = await UserUtilities.getUserProjection(ctx, {
      orgID,
      userID,
    });

    if (!foundUser || foundUser.archived) {
      controller.logger.error(
        "User was not found or has already been archived. Setting scheduled default approver changes to CANCELLED and deleting pending scheduled events",
      );

      // set status of all schedules to CANCELLED
      pendingSchedules?.forEach((sched) => {
        sched.status = "CANCELLED";
        controller.dbRepository.transactionPut(sched);
      });

      // write to db
      await controller.dbRepository.transactionWrite();

      // cancel all schedules now that schedules in db are cancelled
      await Promise.all(
        pendingSchedules?.map(async (sched) => {
          await controller.schedulerGateway.deleteScheduleEvent(sched);
        }),
      );

      // update user schedule if they were found.
      if (foundUser) {
        const event: Record<string, any> = {};
        event.orgID = orgID;
        event.loginID = foundUser.loginID ?? foundUser.loginID;
        event.ID = foundUser.ID;
        event.changes = ["defaultApproverSchedule"];

        // TODO: should this be empty array, undefined, or null?
        event.defaultApproverSchedule = null;

        await UserUtilities.addUserEvent(ctx, {
          param: event,
          eventType: "update",
          skipEvent: false,
        });
      }

      throw new Error(
        "User has already been archived. Set scheduled default approver changes to CANCELLED and deleted pending scheduled events",
      );
    }

    return { user: foundUser };
  } catch (err) {
    controller.logger.error("error validating user: ", err);
    throw err;
  }
}

// CheckApproverUser determines if approver user exists and is active (archived)
// modifies schedules based on check
async function CheckApproverUser({
  ctx,
  controller,
  defaultApproverRecord,
  orgID,
  approverID,
  defaultApproverRecordID,
  pendingSchedules,
}: {
  approverID: string | null;
  controller: DefaultApproverController;
  ctx: IContext;
  defaultApproverRecord: DefaultApprover;
  defaultApproverRecordID: string;
  orgID: string;
  pendingSchedules: DefaultApprover[];
}): Promise<{ defaultApproverUser: IUser | undefined; schedules: DefaultApprover[] }> {
  let remainingSchedules = pendingSchedules;

  let newDefaultApproverUser: IUser | undefined = undefined;

  // check if default approver is found/archived. remove schedule if user not found or is archived
  if (approverID) {
    try {
      const { user: defaultApproverUser } = await UserUtilities.getUserProjection(ctx, {
        orgID,
        userID: approverID,
      });

      if (!defaultApproverUser || defaultApproverUser.archived) {
        controller.logger.error(
          "Default approver user has already been archived. Setting scheduled default approver changes to CANCELLED and deleting pending scheduled events",
        );

        if (defaultApproverRecord?.type === "SCHEDULED") {
          // cancel schedule related to this user since they are no longer active
          const cancelledSchedule = pendingSchedules?.find(
            (sched) => sched.id === defaultApproverRecordID,
          );

          if (!cancelledSchedule) {
            controller.logger.error(
              "Could not find matching schedule when trying to cancel due to missing or archived default approver user",
            );
            throw new Error(
              "Could not find matching schedule when trying to cancel due to missing or archived default approver user",
            );
          }

          cancelledSchedule.status = "CANCELLED";
          controller.dbRepository.transactionPut(cancelledSchedule);

          // write to db
          await controller.dbRepository.transactionWrite();

          // cancel scheduled event now that relevant schedule is cancelled in db
          await controller.schedulerGateway.deleteScheduleEvent(cancelledSchedule);

          // filter out cancelled schedule so we can still update user with remaining schedules
          remainingSchedules = pendingSchedules?.filter((sched) => {
            return sched.id !== defaultApproverRecordID;
          });
        }
      } else {
        newDefaultApproverUser = defaultApproverUser;

        // update default approver user with EA roles if they don't already have it
        if (!defaultApproverUser.roles.includes(RoleCode.EA)) {
          const userData: IUserEventData = {
            roles: [...defaultApproverUser.roles, RoleCode.EA],
          };

          // create UPSERT record in DB
          // orgID and loginID are always required - even though they do not change
          userData.orgID = defaultApproverUser.orgID;
          userData.loginID = defaultApproverUser.loginID;
          userData.ID = defaultApproverUser.ID;
          userData.changes = ["roles"];

          await UserUtilities.addUserEvent(ctx, {
            param: userData,
            eventType: "update",
          });
        }
      }
    } catch (error) {
      controller.logger.error("error validating default approver user.", error);
      throw error;
    }
  }

  return { schedules: remainingSchedules, defaultApproverUser: newDefaultApproverUser };
}

type AddUserEventDataInput = {
  currentUser: IUser;
  newDefaultApproverUser: IUser | undefined;
  userUpdates: {
    defaultApprover: {
      ID: string | null;
    };
    defaultApproverSchedule: Schedule[];
  };
  isSpotnanaDefaultApproverEnabled?: boolean;
};

// AddUpdateUserEvent takes in the current user to be updated, the default approver user, and the data updates to be done
// Will check if changes are needed to schedules and/or default approver
async function AddUpdateUserEvent(
  controller: DefaultApproverController,
  {
    currentUser,
    newDefaultApproverUser,
    userUpdates,
    isSpotnanaDefaultApproverEnabled,
  }: AddUserEventDataInput,
) {
  if (!controller.ctx) {
    throw new Error("Context not defined");
  }

  // make the modifications to the user record
  const current: IUser = currentUser;
  const delta: IUserEventData = {}; // actual field changes to merge into an existing user record
  const changes: string[] = []; // list of changed fields - to aid consumers to understand what changed

  let updated = false;

  const dbSchedulesToUserSchedules: DefaultApproverSchedule[] =
    userUpdates.defaultApproverSchedule.map(
      ({ ID, defaultApproverID, effectiveDate, fromEffectiveDate }) => {
        const scheduleToUserSchedule: DefaultApproverSchedule = {
          ID,
          defaultApproverID,
          effectiveDate,
          fromEffectiveDate,
        };

        return scheduleToUserSchedule;
      },
    );

  // check if schedule has been set and schedule has changed for user
  if (
    !isNil(userUpdates.defaultApproverSchedule) &&
    !isEqual(current.defaultApproverSchedule, dbSchedulesToUserSchedules)
  ) {
    updated = true;
    changes.push("defaultApproverSchedule");
    delta.defaultApproverSchedule = dbSchedulesToUserSchedules;
  }

  // check if default approver has been set and value has changed for user.
  if (
    !isNil(userUpdates.defaultApprover) &&
    !isEqual(current.defaultApprover?.ID, userUpdates.defaultApprover.ID)
  ) {
    updated = true;
    changes.push("defaultApprover");

    const name = newDefaultApproverUser
      ? `${newDefaultApproverUser?.firstName} ${newDefaultApproverUser.lastName}`
      : null;

    let defaultApproverDelta: IDefaultApprover | null = {
      // passed in value of null should be changed to undefined on User default approver
      ID: userUpdates.defaultApprover?.ID ?? null,
      name: userUpdates.defaultApprover?.ID ? name : null,
    };

    if (userUpdates.defaultApprover.ID) {
      defaultApproverDelta.ID = userUpdates.defaultApprover.ID;
      delta.defaultApproverID = userUpdates.defaultApprover.ID;
      if (isSpotnanaDefaultApproverEnabled) {
        changes.push("syncDefaultApproverId");
        delta.syncDefaultApproverId = userUpdates.defaultApprover.ID;
      }
    } else {
      // set defaultApprover to null on user if approverID is null
      defaultApproverDelta = null;
      if (isSpotnanaDefaultApproverEnabled) {
        changes.push("syncDefaultApproverId");
      }
    }

    delta.defaultApprover = defaultApproverDelta;
  }

  if (updated) {
    try {
      const event = delta;

      event.orgID = current.orgID;
      event.loginID = current.loginID ?? current.loginID;
      event.ID = current.ID;
      event.changes = changes;

      await UserUtilities.addUserEvent(controller.ctx, {
        param: event,
        eventType: "update",
        skipEvent: false,
      });
    } catch (error) {
      controller.logger.error("addUserEvent failed: ", error);
      throw error;
    }
  }
}

async function ExpensePolicyRun({
  ctx,
  logger,
  orgID,
  userID,
}: {
  ctx: IContext;
  logger: ILogger;
  orgID: string;
  userID: string;
}) {
  // add orgID from default approver to ctx. needed by calls below.
  ctx.user.orgID = orgID;

  try {
    const expenses = await Expenses.getIDsByUserID({
      userID,
      ctx,
      statuses: NOT_REVIEWED_STATUSES,
    });
    if (expenses.length > 0) {
      LocalUtils.clearUsersCache(orgID);
      logger.verbose("Will trigger the policyrun for expenses to update.");
      await Jobs.startExpensePolicyRunJob(expenses, ctx, true);
    }
  } catch (error) {
    logger.error("error running expense policy run", error);
  }
}
