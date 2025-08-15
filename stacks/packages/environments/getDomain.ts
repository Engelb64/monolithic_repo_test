import type { Stack } from "sst/constructs";

import { isProd } from "./isProd";

export const getDomainName = (stack: Stack) => (isProd(stack) ? "app-center.com" : "center.sh");

export const getAPIDomainName = (stack: Stack) =>
  isProd(stack) ? `api.${getDomainName(stack)}` : `api-${stack.stage}.${getDomainName(stack)}`;
