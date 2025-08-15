import { SQSSeeker } from "@core/sqs";

import { getContext } from "./Context";
import { initHeartbeatService } from "./Heartbeat";
import initQueueConsumer from "./QueueConsumer";

// eslint-disable-next-line unicorn/prefer-top-level-await
void (async () => {
  try {
    const ctx = await getContext();
    // @ts-expect-error TS18048
    const sqs = new ctx.params.SQS({ region: ctx.config.region });
    const queueConsumer = initQueueConsumer(ctx);
    const heartbeatService = initHeartbeatService(ctx);

    const sqsSeeker = new SQSSeeker({
      ctx,
      config: {
        // @ts-expect-error TS18048
        QUEUE_URL: ctx.config.queues.cardsSync,
        maxMessagesPerPoll: ctx.config["maxMessagesPerPoll"],
        visibilityTimeoutSeconds: ctx.config["visibilityTimeoutSeconds"],
        waitTimeoutSeconds: ctx.config["waitTimeoutSeconds"],
      },
      queueService: sqs,
      messageProcessingService: queueConsumer,
      onFinish: heartbeatService.beat,
    });

    await Promise.all([heartbeatService.start(), sqsSeeker.start()]);
  } catch (err) {
    console.error(err);
    // eslint-disable-next-line unicorn/no-process-exit
    process.exit(1);
  }
})();
