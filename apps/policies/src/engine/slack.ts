import axios from "axios";
import _ from "lodash";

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

    const sendRequest: {
      body: { channel: string | null; text: string | null };
      json: boolean;
      method: string;
      url: string;
    } = {
      body: { channel: null, text: null },
      method: "POST",
      url: slackURL,
      json: true,
    };

    if (channel) sendRequest.body.channel = channel;
    if (message) sendRequest.body.text = message;

    await send(sendRequest);
    return ActionExecutionStatus.acted;
  },
  getText: (ruleActionParams) => {
    const channel = _.get(ruleActionParams, "channel");

    return `Send message to Slack channel ${channel}.`;
  },
};

async function send(params) {
  return axios({ ...params, validateStatus: (status) => status < 500 });
}
