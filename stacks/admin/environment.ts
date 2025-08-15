import { type StackContext } from "sst/constructs";

import { env } from "../packages/environments";
import { getGitVersion } from "../shared";

export const getEnvironment = (_: StackContext) => {
  const environment: Environment = {
    REACT_APP_BUILD_API: env.REACT_APP_BUILD_API,
    REACT_APP_VERSION: getGitVersion(),
  };
  return environment;
};

export type Environment = {
  REACT_APP_BUILD_API: string;
  REACT_APP_VERSION: string;
};
