import { getEnvVar, getLogger } from "@core/cdc";
import { Env, getCtx, Services, Utils, type ILambdaContext } from "@core/common";
import { DynamoDBClient } from "@core/dynamodb";

export const getContext = (lambdaContext: ILambdaContext) => {
  const lambdaDetails = Utils.parseARN(lambdaContext.invokedFunctionArn);

  const ctx = getCtx(
    undefined,
    getLogger(),
    {
      region: getEnvVar("REGION"),
      env: Env[getEnvVar("ENV").toLowerCase()],
    },
    {
      LambdaServiceRequest: Services.LambdaServiceRequest,
      dbClient: new DynamoDBClient(),
    },
  );

  ctx.accountID = lambdaDetails.accountID;

  return ctx;
};
