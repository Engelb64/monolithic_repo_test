import _ from "lodash";

import { HttpClient } from "@core/common";

import { ActionExecutionStatus, type IActionHandler } from "./Types";

export const slackAction: IActionHandler = {
  ID: "sendToSlack",
  text: "send message to Slack channel",
  execute: async (ruleActionParams) => {
    const slackURL = _.get(ruleActionParams, "slackURL");
    if (!slackURL) throw new Error("Missing slackURL.");

    let channel: string = _.get(ruleActionParams, "channel", "");
    if (!channel?.startsWith("#") && !channel?.startsWith("@")) channel = `#${channel}`;

    const message = _.get(ruleActionParams, "message");
    if (!message) throw new Error("Missing message.");

    const httpClient = new HttpClient({ validateStatus: (status) => status < 500 });
    await httpClient.post(slackURL, {
      channel: channel ?? null,
      text: message ?? null,
    });
    return ActionExecutionStatus.acted;
  },
  getText: (ruleActionParams) => {
    const channel = _.get(ruleActionParams, "channel");

    return `Send message to Slack channel ${channel}.`;
  },
};
