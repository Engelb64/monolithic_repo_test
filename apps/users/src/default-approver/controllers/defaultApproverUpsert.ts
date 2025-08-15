import { type DefaultApprover } from "@core/center-sdk";
import { DateTime, Time, type IContext } from "@core/common";

import { UserUtilities } from "../../service/utils";
import type { DefaultApproverUpsertRequest, UserDefaultApprover } from "../domain/defaultApprover";
import type { DefaultApproverController } from "./base";

/**
 * Factory function to create a handler for updating Default Approver.
 *
 * This function returns a higher-order function that encapsulates the `DefaultApproverController` instance.
 * The returned function is specifically tailored to handle `DefaultApproverUpsertRequest` objects, which
 * are expected to carry all necessary information to perform an update operation on Default Approver.
 *
 * @param controller - An instance of the `DefaultApproverController` that encapsulates
 *                                             the dependencies and functionalities required to update the
 *                                             Default Approver, including access to the appropriate
 *                                             database repository methods.
 * @returns A function that accepts a `DefaultApproverUpsertRequest` object as a parameter and
 *                     returns a Promise, which resolves to void upon successful execution of the update
 *                     operation or throws an error if the update fails.
 */
export const defaultApproverUpsertFunc =
  (controller: DefaultApproverController) =>
  async (request: DefaultApproverUpsertRequest): Promise<UserDefaultApprover> => {
    const { defaultApproverID } = request.defaultApprover;
    const { schedule } = request.defaultApprover;
    const { orgID, userID } = request;

    const result: UserDefaultApprover = {
      userID,
      defaultApproverID,
    };

    const currentDefaultApprover = await controller.dbRepository.getCurrentDefaultApproverRecord({
      orgID,
      userID,
    });

    // create manual default approver record if current default approver has been changed OR this is user creation and no currentDefaultApprover record exists
    if (
      (currentDefaultApprover && currentDefaultApprover.approverId !== defaultApproverID) ||
      !currentDefaultApprover
    ) {
      const manualDefaultApprover: DefaultApprover = {
        orgId: orgID,
        userId: userID,
        approverId: defaultApproverID,
        fromEffectiveDate: false,
        effectiveDate: null,
        status: "PROCESSED",
        type: "MANUAL",
      };
      controller.dbRepository.transactionPut(manualDefaultApprover);

      // get approver name for result if changed
      result.approverName = await getApproverName(
        orgID,
        manualDefaultApprover.approverId,
        controller.ctx,
      );
    } else {
      // get approver name for result if unchanged
      result.approverName = await getApproverName(orgID, defaultApproverID, controller.ctx);
    }

    // existing schedules can be length 0

    // request schedules can be length 0

    const recordsToPersist: Record<string, DefaultApprover> = {
      // "APPROVERID#EFFECTIVEDATE#FROMEFFECTIVEDATE": { ... },
    };

    const existingScheduleDefaultApproverRecords =
      await controller.dbRepository.getPendingScheduleDefaultApproverRecords({ orgID, userID });

    // populate object with existing scheduled records
    // assume all need to be cancelled
    // if item found in second loop (request schedules)
    // cancelled record will be removed as it matches and nothing needs to be done for that one
    await Promise.all(
      existingScheduleDefaultApproverRecords?.map(async (record) => {
        // being explicit that schedule of undefined means to ignore wiping out schedules on user
        // schedule of empty array [] or null means the caller wants to clear out the schedules for this user
        if (schedule === undefined) {
          result.schedule ??= [];

          if (!record.effectiveDate) {
            throw "No effective date returned when retrieving existing scheduled record";
          }

          const approverName = await getApproverName(orgID, record.approverId, controller.ctx);

          // populating return data
          result.schedule.push({
            ID: record.id,
            defaultApproverID: record.approverId,
            effectiveDate: record.effectiveDate,
            fromEffectiveDate: record.fromEffectiveDate,
            approverName,
          });

          return;
        }

        const { approverId, effectiveDate, fromEffectiveDate } = record;
        const scheduleEffectiveDate = parseEffectiveDate(effectiveDate);

        const propertyName = `${approverId}${scheduleEffectiveDate}${fromEffectiveDate}`;
        if (Object.keys(recordsToPersist).includes(propertyName)) {
          // should we set this to cancelled as well. somehow we have a duplicate record that isn't allowed
          // however, this record would need to be added to the object separately
          // or directly added to the transaction
          throw "Duplicate existing scheduled record";
        } else {
          record.status = "CANCELLED";
          recordsToPersist[propertyName] = record;
        }
      }),
    );

    if (schedule) {
      // find an remove matching existing records
      // format effectiveDate
      // add new records and check if they are in the past
      await Promise.all(
        schedule.map(
          async ({ ID, defaultApproverID: approverId, effectiveDate, fromEffectiveDate }) => {
            const scheduleEffectiveDate = parseEffectiveDate(effectiveDate);

            const propertyName = `${approverId}${scheduleEffectiveDate}${fromEffectiveDate}`;
            if (Object.keys(recordsToPersist).includes(propertyName)) {
              // Need to add schedule to return 'result' before deleting from persistence object
              // return only schedules with "PENDING"
              const currentRecord = recordsToPersist[propertyName];
              if (currentRecord) {
                result.schedule ??= [];

                if (!currentRecord.effectiveDate) {
                  throw "No effective date returned when creating scheduled record";
                }

                const approverName = await getApproverName(
                  orgID,
                  currentRecord.approverId,
                  controller.ctx,
                );

                // populating return data
                result.schedule.push({
                  ID: currentRecord.id,
                  defaultApproverID: currentRecord.approverId,
                  effectiveDate: currentRecord.effectiveDate,
                  fromEffectiveDate: currentRecord.fromEffectiveDate,
                  approverName,
                });
              }

              delete recordsToPersist[propertyName]; // remove schedule record because its a duplicate from existing records
            } else {
              const newScheduledDefaultApprover: DefaultApprover = {
                id: ID,
                orgId: orgID,
                userId: userID,
                approverId,
                fromEffectiveDate: false,
                effectiveDate: scheduleEffectiveDate,
                status: "PENDING",
                type: "SCHEDULED",
              };

              if (fromEffectiveDate) {
                newScheduledDefaultApprover.fromEffectiveDate = fromEffectiveDate;
              }

              const parsedEffectiveDateTime = Time.parseDateTime(effectiveDate);
              const now = DateTime.now().setZone("America/Chicago");

              // check if scheduled effective date is in the past
              // if so, change status to PROCESSED
              if (
                newScheduledDefaultApprover.effectiveDate &&
                parsedEffectiveDateTime &&
                parsedEffectiveDateTime < now
              ) {
                newScheduledDefaultApprover.status = "PROCESSED";
              }

              recordsToPersist[propertyName] = newScheduledDefaultApprover;
            }
          },
        ),
      );
    }

    // if schedule in the past with fromEffectiveDate and NO manual change, return schedule default approver as DEFAULT APPROVER
    // if schedule in the past with NO fromEffectiveDate and NO manual change, return schedule default approver as DEFAULT APPROVER

    // if schedule in the past with fromEffectiveDate and WITH manual change, return manual change as DEFAULT APPROVER
    // if schedule in the past with NO fromEffectiveDate and WITH manual change, return manual change as DEFAULT APPROVER

    let latestEffectiveDate: string | undefined = undefined;
    // add all records to transaction
    for (const record of Object.values(recordsToPersist)) {
      const { id } = controller.dbRepository.transactionPut(record);

      if (!record.effectiveDate) {
        throw "No effective date returned when creating scheduled record";
      }

      // ensures return result passes back the correct default approver when a passed in schedule(s) effectiveDate is in the past
      // grabs latestEffectiveDate among schedules in the past as that is the most relevant going forward
      if (
        record.type === "SCHEDULED" &&
        record.status === "PROCESSED" &&
        (!latestEffectiveDate || record.effectiveDate > latestEffectiveDate)
      ) {
        latestEffectiveDate = record.effectiveDate;
        result.defaultApproverID = record.approverId;

        // get approver name for result if changed to scheduled approver in the past
        result.approverName = await getApproverName(orgID, record.approverId, controller.ctx);
      }

      // return only schedules with "PENDING"
      if (record.status === "PENDING") {
        result.schedule ??= [];

        const approverName = await getApproverName(orgID, record.approverId, controller.ctx);

        // populating return data
        result.schedule.push({
          ID: id,
          defaultApproverID: record.approverId,
          effectiveDate: record.effectiveDate,
          fromEffectiveDate: record.fromEffectiveDate,
          approverName,
        });
      }
    }

    try {
      await controller.dbRepository.transactionWrite();
    } catch (error) {
      controller.logger.error(prefixLogMessage("error updating record"), { error });
      throw error;
    }

    return result;
  };

function prefixLogMessage(message: string): string {
  return `defaultApproverUpsert: ${message}`;
}

// parses effectiveDate to yyyy-MM-dd format
export function parseEffectiveDate(effectiveDate: string | null) {
  if (!effectiveDate) return null;

  const parsedEffectiveDateTime = Time.parseDateTime(effectiveDate);
  const scheduleEffectiveDate = parsedEffectiveDateTime
    ? parsedEffectiveDateTime.toFormat("yyyy-MM-dd")
    : null;

  return scheduleEffectiveDate;
}

async function getApproverName(orgID: string, approverID: string | null, ctx?: IContext) {
  if (!ctx) {
    throw "No ctx provided in defaultApproverUpsert";
  }

  let approverName: string | undefined = undefined;
  if (approverID) {
    const { user: defaultApproverUser } = await UserUtilities.getUserProjection(ctx, {
      orgID,
      userID: approverID,
    });

    approverName = `${defaultApproverUser?.firstName} ${defaultApproverUser?.lastName}`;
  }

  return approverName;
}
