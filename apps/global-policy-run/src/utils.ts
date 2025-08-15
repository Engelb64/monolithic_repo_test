import { InvokeCommand, type LambdaClient } from "@aws-sdk/client-lambda";

import { Utils, type IContext, type IUser } from "@core/common";

import type { RunExpensePolicyInput } from "./types";

export const getServiceUser = () =>
  ({
    ID: "GLOBAL_POLICY_RUN_SERVICE",
    loginID: "global-policy-run@centerid.com",
  }) as IUser;

export const executePolicyRun = async (
  ctx: IContext,
  client: LambdaClient,
  { expenseID, ruleTypes }: RunExpensePolicyInput,
) => {
  try {
    const request = Utils.getLambdaServiceRequest(
      "expenses",
      3,
      0,
      "POST",
      "/v3.0/{expenseID}/policyrun",
      ctx,
    );

    request.pathParams = { expenseID };

    if (Array.isArray(ruleTypes) && ruleTypes.length > 0) {
      request.queryParams = { ruletypes: ruleTypes.join(",") };
    }

    request.timeout = 300000;

    const lambdaEvent = request.lambdaEvent?.();
    const command = new InvokeCommand({
      FunctionName: request.lambdaFunctionName,
      Payload: JSON.stringify(lambdaEvent),
    });

    await client.send(command);
  } catch (error) {
    ctx.logger.error("Error running expense policy", { error });
    throw error;
  }
};
