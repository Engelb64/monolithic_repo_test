import { SSTConfig } from "sst";

import { Stacks } from "./stacks";
import { env } from "./stacks/packages/environments";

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
