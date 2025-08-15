import _ from "lodash";
import { beforeAll, describe, expect, it } from "vitest";

import { Utils } from "@core/common";
import { getDBClient, type IDBEventItem } from "@core/dynamodb";

import { BulkOperation } from "../jobTypes/genericBulkOperation";
import { JobUtils } from "../jobUtils";
import { BulkOperationStatus, JobStatus, type IJobRecord } from "../types";
import { createJob, ctx, setup } from "./setup-unit-tests";

type IJobRecordParam = {
  lastEventTimeStamp: Date;
  subType: string;
  timeStamp: Date;
  hasOperations?: boolean;
  isChild?: boolean;
  key?: string;
  orgID?: string;
  status?: JobStatus;
};

function getJobRecord({
  key,
  subType,
  isChild,
  status = JobStatus.active,
  orgID = "0000",
  lastEventTimeStamp,
  timeStamp,
  hasOperations,
}: IJobRecordParam): IJobRecord {
  const type = "genericbulkoperation";
  const jobRecord = {
    key: key ?? Utils.newID(),
    childJobKey: `genericbulkoperation-${isChild ? "child-1" : "parent"}`,
    compositeKey: JobUtils.getCompositeKey(status, type, subType),
    data: {
      user: {
        cards: [],
        emailStatus: "unknown",
        ID: "JOBS_SERVICE",
        integrationInfo: {},
        loginID: "jobs-service@centerid.com",
        orgID,
        roles: ["CR"],
        toggles: [],
      },
    },
    expiryDate: 0,
    isDeleted: false,
    lastEventTimeStamp: lastEventTimeStamp.toISOString(),
    orgID,
    requestedByUser: "TEST_JOBS_SERVICE",
    requestID: Utils.newID(),
    status,
    subType,
    timeStamp: timeStamp.toISOString(),
    type,
  } as IJobRecord;
  if (hasOperations) {
    jobRecord.data.operations = [
      {
        data: {
          someData: "SomeData-Completed",
        },
        ID: Utils.newID(),
        status: BulkOperationStatus.completed,
        requestTimeStamp: "2025-04-04T13:50:43.814Z",
        responseTimeStamp: "2025-04-04T13:50:44.671Z",
      },
      {
        data: {
          someData: "SomeData-In-Progress",
        },
        ID: Utils.newID(),
        status: BulkOperationStatus.active,
        requestTimeStamp: lastEventTimeStamp.toISOString(),
      },
    ];
  }
  return jobRecord;
}

function getDBEvent(jobRecord: IJobRecord, data: any): IDBEventItem {
  return {
    entityType: "job",
    alias: "stable",
    eventType: "update",
    key: jobRecord.orgID || ctx.user.orgID,
    timeStamp: "this-field-is-not-checked",
    data,
  };
}

function getUpdateStatusEvent(jobRecord: IJobRecord): IDBEventItem {
  return getDBEvent(jobRecord, {
    childJobKey: jobRecord.childJobKey,
    ID: jobRecord.key,
    status: jobRecord.status,
  });
}

function matchFields(obj1, obj2, fields: any[]): boolean {
  const pickedObj1 = _.pick(obj1, fields);
  const pickedObj2 = _.pick(obj2, fields);
  return _.isEqual(pickedObj1, pickedObj2);
}

describe("BulkOperation checkActiveJobsHealth Unit Tests", () => {
  beforeAll(setup);

  it("should perform checkActiveJobsHealth for different jobs", async () => {
    const now = Date.now();
    const oneMinute = 1000 * 60;
    const sixteenMinutes = oneMinute * 16;

    // 1 - parent active
    const activeParentJob = getJobRecord({
      subType: "dimensionSync",
      timeStamp: new Date(now - oneMinute),
      lastEventTimeStamp: new Date(now),
      hasOperations: true,
    });

    // 2 - parent with 1 child, active and ok
    const activeParentWithChildJob = getJobRecord({
      subType: "notificationCheck",
      timeStamp: new Date(now - oneMinute),
      lastEventTimeStamp: new Date(now),
    });
    const activeChildrenJob = getJobRecord({
      key: activeParentWithChildJob.key,
      isChild: true,
      subType: "notificationCheck",
      timeStamp: new Date(now - oneMinute),
      lastEventTimeStamp: new Date(now),
      hasOperations: true,
    });

    // 3 - parent with 1 child, active, but unhealthy
    const activeUnhealthyParentWithChildJob = getJobRecord({
      subType: "notificationCheck",
      timeStamp: new Date(now - oneMinute),
      lastEventTimeStamp: new Date(now),
    });
    const activeChildrenOfParentUnhealthyJob = getJobRecord({
      key: activeUnhealthyParentWithChildJob.key,
      isChild: true,
      subType: "notificationCheck",
      timeStamp: new Date(now - oneMinute),
      lastEventTimeStamp: new Date(now),
      hasOperations: true,
    });
    activeChildrenOfParentUnhealthyJob.data.operations[1].status = BulkOperationStatus.pending;

    // 4 - Job completed
    const completedParentJob = getJobRecord({
      subType: "notificationCheck",
      status: JobStatus.complete,
      timeStamp: new Date(now - oneMinute),
      lastEventTimeStamp: new Date(now),
      hasOperations: true,
    });
    completedParentJob.data.operations[1].status = BulkOperationStatus.completed;

    // 5 - job failed
    const failedParentJob = getJobRecord({
      subType: "notificationCheck",
      status: JobStatus.failed,
      timeStamp: new Date(now - oneMinute),
      lastEventTimeStamp: new Date(now),
      hasOperations: true,
    });

    // 6 - job with operation timedout
    const timedOutJob = getJobRecord({
      subType: "dimensionSync",
      timeStamp: new Date(now - sixteenMinutes),
      lastEventTimeStamp: new Date(now - sixteenMinutes),
      hasOperations: true,
    });

    // 7 - not-old job with no active operations
    const noActiveOperationsJob = getJobRecord({
      subType: "dimensionSync",
      timeStamp: new Date(now - oneMinute),
      lastEventTimeStamp: new Date(now - oneMinute),
      hasOperations: true,
    });
    noActiveOperationsJob.data.operations[1].status = BulkOperationStatus.pending;

    // 8 - old job with no active operations
    const noActiveOperationsOldJob = getJobRecord({
      subType: "dimensionSync",
      timeStamp: new Date(now - sixteenMinutes),
      lastEventTimeStamp: new Date(now - sixteenMinutes),
      hasOperations: true,
    });
    noActiveOperationsOldJob.data.operations[1].status = BulkOperationStatus.pending;

    const jobRecords = [
      activeParentJob,
      activeParentWithChildJob,
      activeChildrenJob,
      activeUnhealthyParentWithChildJob,
      activeChildrenOfParentUnhealthyJob,
      completedParentJob,
      failedParentJob,
      timedOutJob,
      noActiveOperationsJob,
      noActiveOperationsOldJob,
    ];
    for (const jobRecord of jobRecords) {
      await createJob(jobRecord);
    }

    // Perform the call to checkActiveJobsHealth
    const allParentActiveJobs = await BulkOperation.checkActiveJobsHealth(ctx);

    timedOutJob.data.operations[1].error = "Operation timed out.";
    timedOutJob.data.operations[1].status = BulkOperationStatus.failed;

    const expectedParentActiveJobs: IJobRecord[] = [
      activeParentJob,
      activeParentWithChildJob,
      activeUnhealthyParentWithChildJob,
      timedOutJob,
      noActiveOperationsJob,
      noActiveOperationsOldJob,
    ];
    expect(allParentActiveJobs.length).to.eq(
      expectedParentActiveJobs.length,
      `Length expected didn't match: got ${JSON.stringify(
        allParentActiveJobs,
      )}, expected ${JSON.stringify(expectedParentActiveJobs)}`,
    );

    for (const expectedJob of expectedParentActiveJobs) {
      const matchFound = allParentActiveJobs.some((parentActiveJob) =>
        matchFields(parentActiveJob, expectedJob, [
          "key",
          "childJobKey",
          "compositeKey",
          "requestID",
          "status",
          "data",
        ]),
      );
      expect(matchFound).toBe(true);
    }

    const jobsDB: IJobRecord[] = await getDBClient(ctx).read("Jobs", {});

    expect(jobsDB.length).toBe(jobRecords.length);

    // update to expected values
    noActiveOperationsOldJob.error = "Job timed out.";
    noActiveOperationsOldJob.status = JobStatus.failed;
    noActiveOperationsOldJob.compositeKey = JobUtils.getCompositeKey(
      noActiveOperationsOldJob.status,
      noActiveOperationsOldJob.type,
      noActiveOperationsOldJob.subType,
    );

    for (const jobRecord of jobRecords) {
      const jobDB = jobsDB.find(
        (jobDBRecord) =>
          jobDBRecord.key === jobRecord.key && jobDBRecord.childJobKey === jobRecord.childJobKey,
      );
      expect(jobDB).toBeTruthy();
      const match = matchFields(jobRecord, jobDB, [
        "key",
        "childJobKey",
        "type",
        "subType",
        "compositeKey",
        "requestID",
        "data",
        "status",
        "timeStamp",
        "isDeleted",
        "orgID",
        "expiryDate",
      ]);
      expect(match).toBe(true);
    }

    const eventsDB: IDBEventItem[] = await getDBClient(ctx).read("EventStore");

    const expectedEvents: IDBEventItem[] = [
      getUpdateStatusEvent(activeChildrenOfParentUnhealthyJob),
      getDBEvent(timedOutJob, {
        data: {
          operations: [
            {
              error: timedOutJob.data.operations[1].error,
              ID: timedOutJob.data.operations[1].ID,
              status: timedOutJob.data.operations[1].status,
            },
          ],
        },
        ID: timedOutJob.key,
      }),
      getUpdateStatusEvent(noActiveOperationsJob),
      getDBEvent(noActiveOperationsOldJob, {
        error: noActiveOperationsOldJob.error,
        ID: noActiveOperationsOldJob.key,
        status: noActiveOperationsOldJob.status,
      }),
    ];

    expect(eventsDB.length).toBe(expectedEvents.length);
    for (const expectedEvent of expectedEvents) {
      const eventDB = eventsDB.find((eventRecord) => eventRecord.data.ID === expectedEvent.data.ID);
      expect(eventDB).toBeTruthy();
      const match = matchFields(expectedEvent, eventDB, [
        "entityType",
        "eventType",
        "alias",
        "data",
      ]);
      expect(match).toBe(true);
    }
  });
});
