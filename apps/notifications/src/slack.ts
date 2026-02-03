import { getHttpClient, type IContext } from "@core/common";

import type { SlackMessage } from "./types";

export class Slack {
  public static async notifyError(ctx: IContext, message: SlackMessage): Promise<void> {
    if (!process.env.CID_SLACK_ERR_HOOK) {
      throw new Error("CID_SLACK_ERR_HOOK environment variable is not set!");
    }
    try {
      const headers = {
        "Content-Type": "application/json",
      };

      await getHttpClient(ctx).post(process.env.CID_SLACK_ERR_HOOK, message, { headers });
    } catch (err) {
      ctx.logger.error("Something went wrong slack notify:", { error: err });
      throw err;
    }
  }
}
