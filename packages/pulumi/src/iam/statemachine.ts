import * as aws from "@pulumi/aws";
import type * as pulumi from "@pulumi/pulumi";

import type { CloudLambda } from "../lambda/cloudlambda";
import { AWS_API_VERSION, type AttachmentFunc } from "../shared";
import type { CloudStateMachine } from "../stepfunction";
import { POLICY_EFFECT_ALLOW, type PolicyEffect } from "./shared";

export const STATE_MACHINE_ACTION_START_EXECUTION = "states:StartExecution";

export const STATE_MACHINE_EXECUTION_ACTION_STOP = "states:StopExecution";

export const DEFAULT_STATE_MACHINE_ACTIONS = [STATE_MACHINE_ACTION_START_EXECUTION];

export const DEFAULT_STATE_MACHINE_EXECUTION_ACTIONS = [STATE_MACHINE_EXECUTION_ACTION_STOP];

export type StateMachineExecutionPermissionProps = {
  policyName: string;
  roleId: pulumi.Output<string>;
  stateMachineArn: string;
  actions?: string[];
  effect?: PolicyEffect;
  executionActions?: string[];
};

/**
 * Creates an IAM role policy in AWS that allows a specified role to execute a specified state machine in Step Functions.
 *
 * @param props - An object containing the following properties:
 *   - @policyName (string): The name of the IAM role policy.
 *   - @roleId (object): The ID of IAM role that will be granted permission to execute the state machine.
 *   - @stateMachineArn (string): The ARN of the state machine that the role will be granted permission to execute.
 *   - @actions (array, optional): An array of actions that the role is allowed to perform on the state machine. If not provided, defaults to states:StartExecution
 *   - @executionActions (array, optional): An array of actions that the role is allowed to perform on the state machine execution. If not provided, defaults to states:StopExecution
 *   - @effect (string, optional): The effect of the policy. Can be either "Allow" or "Deny". If not provided, "Allow" will be used.
 * @returns None. The function only creates an IAM role policy in AWS.
 */
export const stateMachineExecutionPermission = (props: StateMachineExecutionPermissionProps) => {
  const {
    policyName,
    roleId,
    stateMachineArn,
    actions = DEFAULT_STATE_MACHINE_ACTIONS,
    executionActions = DEFAULT_STATE_MACHINE_EXECUTION_ACTIONS,
    effect = POLICY_EFFECT_ALLOW,
  } = props;

  const executionArn = `${stateMachineArn.replace(":stateMachine:", ":execution:")}:*`;

  new aws.iam.RolePolicy(policyName, {
    role: roleId,
    policy: {
      Version: AWS_API_VERSION,
      Statement: [
        {
          Effect: effect,
          Action: actions,
          Resource: stateMachineArn,
        },
        {
          Effect: effect,
          Action: executionActions,
          Resource: executionArn,
        },
      ],
    },
  });
};

/**
 * Grants permission to a CloudLambda function to execute a specified CloudStateMachine.
 * Returns a function that grants a specified Lambda function permission to execute a specified Step Function state machine.
 * @param sm - The Step Function state machine to grant permission to.
 * @returns A function that takes a Lambda function and grants it permission to execute the specified Step Function state machine.
 */
export const lambdaStateMachineExecutionPermission = (
  sm: CloudStateMachine,
): AttachmentFunc<CloudLambda> => {
  return (lambda: CloudLambda) => {
    stateMachineExecutionPermission({
      stateMachineArn: sm.arn,
      policyName: `${lambda.shortName}-${sm.shortName}-stepfunction-execution`,
      roleId: lambda.role.id,
    });
  };
};
