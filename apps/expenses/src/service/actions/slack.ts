import axios from "axios";

import type { IBatchEvent, IExpense } from "@core/center-sdk";
import type { IContext } from "@core/common";

export const sendToSlack = {
  ID: "sendToSlack",
  text: "send message to Slack channel",
  execute: async (
    ctx: IContext,
    {
      action,
    }: {
      action: unknown;
      changes: IBatchEvent;
      entity: IExpense;
      orgID: string;
    },
  ) => {
    const { channel, slackURL, message } = action as unknown as {
      channel: string;
      message: string;
      slackURL: string;
    };

    if (!slackURL) throw new Error("Missing slackURL.");
    if (!message) throw new Error("Missing message.");

    await axios({
      method: "POST",
      url: slackURL,
      data: {
        channel: !channel.startsWith("#") && !channel.startsWith("@") ? `#${channel}` : channel,
        text: message,
      },
    });
  },
  getText: (action) => {
    const { channel } = action;
    return `Send message to Slack channel ${channel}.`;
  },
};
