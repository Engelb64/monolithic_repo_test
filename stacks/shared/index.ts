import { execSync } from "child_process";
import { type StackContext } from "sst/constructs";

import { APIGWV1BaseStack } from "./api";
import { Buckets } from "./s3";
import { Secrets } from "./secrets";
import { Topics } from "./topics";

export const SharedStack = (ctx: StackContext) => {
  return {
    topics: Topics(ctx),
    baseApi: APIGWV1BaseStack(ctx),
    buckets: Buckets(ctx),
    secrets: Secrets(ctx),
  };
};

export const getGitVersion = () => execSync("git rev-parse HEAD").toString().trim();
