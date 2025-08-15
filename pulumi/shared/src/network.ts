import type * as pulumi from "@pulumi/pulumi";

/**
 * If this changes, please don't forget to update TSharedResourcesOutputs in @core/pulumi
 */
export type TNetworkResources = {
  privateSubnetIds: string[];
  publicSubnetIds: string[];
  vpcId: string;
};

export const createNetworkResources = (_config: pulumi.Config): TNetworkResources => {
  /*
   * These values are currently owned by the aws-global-networking stack accessed
   * in the se-aws-infrastructure repo:
   *
   *   https://app.pulumi.com/center/aws-global-networking/prod
   *
   * TODO: After decoupling from k8s stacks, move ownership of these resources
   * to _this_ file and establish separate values for prod and stage environments.
   */

  return {
    privateSubnetIds: [
      "subnet-005f02fa5be7dd700",
      "subnet-01a054feee62b1fd5",
      "subnet-0816b45ae074bc6e5",
    ],
    publicSubnetIds: [
      "subnet-03a2af2defcc1a134",
      "subnet-025795a46cf76c0b6",
      "subnet-0d043cce376e2c802",
    ],
    /**
     * This is prod-eks-cluster/VPC but is actually used for almost all prod and stage networking.
     */
    vpcId: "vpc-013f287c877ac86fd",
  };
};
