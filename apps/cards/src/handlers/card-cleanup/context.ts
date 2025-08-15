import { getEnvVar, getLogger } from "@core/cdc";
import { Env, getCtx, Services } from "@core/common";

export const getContext = () => {
  return getCtx(
    undefined,
    getLogger(),
    {
      region: getEnvVar("REGION"),
      env: Env[getEnvVar("ENV").toLowerCase()],
    },
    {
      LambdaServiceRequest: Services.LambdaServiceRequest,
    },
  );
};
