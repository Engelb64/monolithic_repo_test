import type { Stack } from "sst/constructs";

export const isProd = ({ stage }: Stack) => stage === "prod";
