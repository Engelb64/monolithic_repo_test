import { Utils, type IContext } from "@core/common";

import type { HeartbeatService } from "./types";

const defaultTimeoutMs = 86400000; // 24 hours in ms

const msToHours = (ms: number) => ms / 3600000;

export const initHeartbeatService = (ctx: IContext): HeartbeatService => {
  const timeoutMs = (ctx.config?.["jobRunner"]?.heartBeatTimeout as number) ?? defaultTimeoutMs;

  let lastBeat = Date.now();

  const start = async () => {
    let sinceLastBeat: number | undefined;

    while (!sinceLastBeat || sinceLastBeat < timeoutMs) {
      if (sinceLastBeat) {
        ctx.logger.info(
          `Waiting for heartbeat. Last heartbeat was ${msToHours(sinceLastBeat)} hours ago.`,
        );
      }

      await Utils.wait(timeoutMs);

      sinceLastBeat = Date.now() - lastBeat;
    }

    ctx.logger.error(`Heartbeat timeout of ${msToHours(timeoutMs)} hours exceeded. Exiting...`);

    throw new Error("Heartbeat timeout exceeded");
  };

  const beat = () => {
    lastBeat = Date.now();
  };

  return {
    start,
    beat,
  };
};
