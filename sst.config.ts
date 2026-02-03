import { bootstrap } from "global-agent";
import { SSTConfig } from "sst";

import { Stacks } from "./stacks";
import { env } from "./stacks/packages/environments";

const proxy =
  process.env.HTTP_PROXY ||
  process.env.http_proxy ||
  process.env.HTTPS_PROXY ||
  process.env.https_proxy;

if (typeof proxy === "string" && proxy.startsWith("http:")) {
  process.env.GLOBAL_AGENT_HTTP_PROXY = proxy;
  bootstrap();
} else {
  console.log("Skipping global-agent bootstrap, no valid http proxy set");
}

export default {
  config(_input) {
    return {
      profile: env.AWS_PROFILE,
      name: "core",
      region: "us-west-2",
      stage: env.SST_STAGE,
    };
  },
  stacks: (app) => Stacks(app),
} satisfies SSTConfig;
