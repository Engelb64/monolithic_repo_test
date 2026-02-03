import * as aws from "@pulumi/aws";
import type * as pulumi from "@pulumi/pulumi";

import type { TOutputResourceRefs } from "@core/pulumi";

import type { TNetworkResources } from "./network";

/**
 * If this changes, please don't forget to update TSharedResourcesOutputs in @core/pulumi
 */
export type TSecurityGroupResources = {
  /**
   * This security group is used to grant network access from bastion-host
   */
  sgBastionAccess: TOutputResourceRefs;
  /**
   * This security group is used to grant network access to/from lambdas
   */
  sgLambdaAccess: TOutputResourceRefs;
};

export const createSecurityGroupResources = ({
  config,
  networkResources,
}: {
  config: pulumi.Config;
  networkResources: TNetworkResources;
}): TSecurityGroupResources => {
  const env = config.require("env");

  const sgBastionAccess = new aws.ec2.SecurityGroup(`bastion-host-access-${env}`, {
    vpcId: networkResources.vpcId,
    description: "Allows traffic from bastion-host",
    ingress: [
      {
        description: "Allow all inbound traffic from the bastion-host security group",
        protocol: "-1",
        fromPort: 0,
        toPort: 0,
        // TODO: load bastion-host and its SG into pulumi
        securityGroups: ["sg-0e5682507cbaa4bba"],
      },
    ],
  });

  /*
   * Ideally, we'd set up each lambda stack with its own security group via cloudlambda#createSecurityGroupID
   * and its equivalent in servicelambda#createServiceLambdaResources but there are a couple of Pulumi issues
   * that make this unfeasible for now:
   *
   *  - https://github.com/pulumi/pulumi-aws/issues/2642
   *  - https://github.com/pulumi/pulumi-aws/issues/3966
   *
   * TLDR: Pulumi can't detach/delete some lambda security groups.
   */
  const sgLambdaAccess = new aws.ec2.SecurityGroup(`lambda-access-${env}`, {
    vpcId: networkResources.vpcId,
    description: "Allows traffic in/out of lambdas",
    ingress: [
      {
        description: "Allow all inbound traffic (inbound is also restricted by the VPC)",
        protocol: "tcp",
        fromPort: 0,
        toPort: 0,
        cidrBlocks: ["0.0.0.0/0"],
      },
    ],
    egress: [
      {
        description: "Allow all outbound traffic",
        protocol: "-1",
        fromPort: 0,
        toPort: 0,
        cidrBlocks: ["0.0.0.0/0"],
      },
    ],
  });

  // TODO: k8s access security group

  // Export the security group ID
  return {
    sgLambdaAccess: {
      id: sgLambdaAccess.id,
      arn: sgLambdaAccess.arn,
    },
    sgBastionAccess: {
      id: sgBastionAccess.id,
      arn: sgBastionAccess.arn,
    },
  };
};
