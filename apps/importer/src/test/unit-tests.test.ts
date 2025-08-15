import _ from "lodash";
import { afterAll, describe, expect } from "vitest";

import { getEventStore } from "@core/dynamodb";

import { JobStatus, ScheduledJobType } from "../validators";
import { Worker } from "../worker";
import { beforeEach, it, setup, teardown } from "./setup-unit-tests";
import { getMockedJob } from "./utils";

describe("Importer", { timeout: 20000 }, () => {
  beforeEach(setup);
  afterAll(teardown);

  it("test sqs ", async ({
    receiveSQSMessage,
    sendSQSMessage,
    fileToS3,
    ctx,
    deleteSQSMessage,
  }) => {
    let data = await receiveSQSMessage({});
    expect(data?.Messages).to.be.an("array");
    expect(data.Messages.length).to.equal(0);

    const sendingResponse = (await sendSQSMessage({
      MessageBody: JSON.stringify(getMockedJob(ctx, fileToS3)),
    })) as any;
    expect(sendingResponse).to.exist;
    expect(sendingResponse.MessageID).to.equal("someID");
    data = await receiveSQSMessage({});
    expect(data.Messages.length).to.equal(1);

    const mes = data.Messages?.[0];
    const importJob = JSON.parse(mes.Body);
    const worker = new Worker(ctx);
    await worker.processMessage({ removeFromQueue: deleteSQSMessage }, mes);
    data = await receiveSQSMessage({});
    expect(data.Messages.length).to.equal(0);

    const events = await getEventStore(ctx).getEvents(ctx.user.orgID, ctx);

    const finishJobState = _.cloneDeep(importJob);

    events?.forEach((event) => {
      const updates = event.data;
      if (
        event.entityType === "job" &&
        event.eventType === "update" &&
        updates.key === importJob.key &&
        updates.orgID === ctx.user.orgID
      ) {
        finishJobState.status = updates.status ?? finishJobState.status;
        finishJobState.data = {
          ...finishJobState.data,
          ...updates.data,
        };
      }
    });

    expect(finishJobState.key).to.equal(importJob.key);
    expect(finishJobState.requestedByUser).to.equal(ctx.user.ID);
    expect(finishJobState.type).to.equal(ScheduledJobType.importUsers);
    expect(finishJobState.status).to.equal(JobStatus.complete);

    expect(finishJobState.data?.operations).to.be.an("array");
    finishJobState.data.operations.forEach((operation) => {
      expect(operation.status).to.equal(JobStatus.complete);
    });
  });
});
