import { Rule, type Schedule } from "aws-cdk-lib/aws-events";
import { ServicePrincipal } from "aws-cdk-lib/aws-iam";
import { type Function, type StackContext } from "sst/constructs";

import { isProd } from "../../environments";

type RuleLambdaMacro = {
  ctx: StackContext;
  // The Function type is expected by the aws-cdk-lib package
  // eslint-disable-next-line @typescript-eslint/ban-types
  lambda: Function;
  name: string;
  schedule: Schedule;
  description?: string;
};

export const RuleLambdaMacro = ({ ctx, lambda, name, schedule, description }: RuleLambdaMacro) => {
  const rule = new Rule(ctx.stack, name, {
    enabled: isProd(ctx.stack),
    description,
    schedule,
  });
  lambda.addPermission(name, {
    principal: new ServicePrincipal("events.amazonaws.com"),
    action: "lambda:InvokeFunction",
    sourceArn: rule.ruleArn,
  });

  return {
    rule,
  };
};
