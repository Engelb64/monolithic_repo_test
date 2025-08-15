import axios from "axios";

import type { IContext } from "@core/common";

import type { SlackMessage } from "./types";

export class Slack {
  public static async notifyError(ctx: IContext, message: SlackMessage): Promise<void> {
    try {
      const headers = {
        "Content-Type": "application/json",
      };

      // @ts-expect-error this needs to be looked at
      await axios.post(process.env.CID_SLACK_ERR_HOOK, message, { headers });
    } catch (err) {
      ctx.logger.error("Something went wrong slack notify:", { error: err });
      throw err;
    }
  }
}
