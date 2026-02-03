import * as aws from "@pulumi/aws";
import { Subnet } from "@pulumi/aws/ec2";
import type * as pulumi from "@pulumi/pulumi";
import { Output } from "@pulumi/pulumi";

import {
  awsRegion,
  ProjectName,
  requireOutput,
  TSharedResourcesOutputs,
} from "@core/pulumi/src/shared";

/**
 * If this changes, please don't forget to update TSharedResourcesOutputs in @core/pulumi
 */
export type TNetworkResources =
  | {
      privateSubnetIds: Output<string>[];
      publicSubnetIds: Output<string>[];
      vpcId: Output<string>;
    }
  | Output<TSharedResourcesOutputs["network"]>;

// This should be renamed to something more appropriate, but not sure what that would break.
const subnetPrefix = "eksctl-doge-cluster";

/**
 * Config for the public subnets.
 * DO NOT MODIFY!
 */
const publicSubnetConfig = {
  // subnet-03a2af2defcc1a134
  "public-a": {
    availabilityZone: "us-west-2a",
    name: "SubnetPublicUSWEST2A",
    availabilityZoneId: "usw2-az2",
    cidrBlock: "192.168.32.0/19",
    routeTable: "PublicRouteTable",
  },
  // subnet-025795a46cf76c0b6
  "public-b": {
    availabilityZone: "us-west-2b",
    name: "SubnetPublicUSWEST2B",
    availabilityZoneId: "usw2-az1",
    cidrBlock: "192.168.0.0/19",
    routeTable: "PublicRouteTable",
  },
  // subnet-0d043cce376e2c802
  "public-c": {
    availabilityZone: "us-west-2c",
    name: "SubnetPublicUSWEST2C",
    availabilityZoneId: "usw2-az3",
    cidrBlock: "192.168.64.0/19",
    routeTable: "PublicRouteTable",
  },
};

/**
 * Config for the private subnets.
 * DO NOT MODIFY!
 */
const privateSubnetConfig = {
  // subnet-005f02fa5be7dd700
  "private-a": {
    availabilityZone: "us-west-2a",
    name: "SubnetPrivateUSWEST2A",
    availabilityZoneId: "usw2-az2",
    cidrBlock: "192.168.128.0/19",
    routeTable: "PrivateRouteTableUSWEST2A",
  },
  // subnet-01a054feee62b1fd5
  "private-b": {
    availabilityZone: "us-west-2b",
    name: "SubnetPrivateUSWEST2B",
    availabilityZoneId: "usw2-az1",
    cidrBlock: "192.168.96.0/19",
    routeTable: "PrivateRouteTableUSWEST2B",
  },
  // subnet-0816b45ae074bc6e5
  "private-c": {
    availabilityZone: "us-west-2c",
    name: "SubnetPrivateUSWEST2C",
    availabilityZoneId: "usw2-az3",
    cidrBlock: "192.168.160.0/19",
    routeTable: "PrivateRouteTableUSWEST2C",
  },
};

export const createNetworkResources = (config: pulumi.Config): TNetworkResources => {
  const env = config.require("env");

  /**
   * The production env owns all of the shared network resources.
   * Just mirror these to all other env outputs.
   */
  if (env !== "prod") {
    return requireOutput<TSharedResourcesOutputs["network"]>(ProjectName.shared, "network", {
      stackEnv: "prod",
    });
  }

  const subnets: Record<
    keyof typeof privateSubnetConfig & keyof typeof publicSubnetConfig,
    Subnet
  > = {};
  const publicSubnetIds: Output<string>[] = [];
  const privateSubnetIds: Output<string>[] = [];

  const vpc = new aws.ec2.Vpc(
    "sharedStageProdVPC",
    {
      cidrBlock: "192.168.0.0/16",
      enableDnsHostnames: true,
      enableDnsSupport: true,

      instanceTenancy: "default",
      tags: {
        // This should be renamed this to something more appropriate, but not sure what that would break.
        Name: "prod-eks-cluster/VPC",
      },
    },
    {
      protect: true,
    },
  );

  for (const [subnetName, subnetConf] of Object.entries(publicSubnetConfig)) {
    const subnet = new aws.ec2.Subnet(
      `subnet-${subnetName}`,
      {
        availabilityZone: subnetConf.availabilityZone,
        cidrBlock: subnetConf.cidrBlock,
        mapPublicIpOnLaunch: true,
        privateDnsHostnameTypeOnLaunch: "ip-name",
        tags: {
          Name: `${subnetPrefix}/${subnetConf.name}`,
          "kubernetes.io/role/elb": "1",
          // These will need to be watched, as they're added/maintained by EKS
          "kubernetes.io/cluster/core-k8s-prod": "shared",
          "kubernetes.io/cluster/core-k8s-stage": "shared",
        },
        vpcId: vpc.id,
      },
      {
        protect: true,
      },
    );
    publicSubnetIds.push(subnet.id);
    subnets[subnetName] = subnet;
  }

  for (const [subnetName, subnetConf] of Object.entries(privateSubnetConfig)) {
    const subnet = new aws.ec2.Subnet(
      `subnet-${subnetName}`,
      {
        availabilityZone: subnetConf.availabilityZone,
        cidrBlock: subnetConf.cidrBlock,
        mapPublicIpOnLaunch: true,
        privateDnsHostnameTypeOnLaunch: "ip-name",
        tags: {
          Name: `${subnetPrefix}/${subnetConf.name}`,
          "kubernetes.io/role/internal-elb": "1",
          // These will need to be watched, as they're added/maintained by EKS
          "kubernetes.io/cluster/core-k8s-prod": "shared",
          "kubernetes.io/cluster/core-k8s-stage": "shared",
        },
        vpcId: vpc.id,
      },
      {
        protect: true,
      },
    );
    privateSubnetIds.push(subnet.id);
    subnets[subnetName] = subnet;
  }

  const natGatewayEipProd = new aws.ec2.Eip(
    "natgateway-eip-prod",
    {
      domain: "vpc",
      networkBorderGroup: awsRegion,
      publicIpv4Pool: "amazon",
    },
    {
      protect: true,
    },
  );

  const natGateway = new aws.ec2.NatGateway(
    "nat-gateway-prod",
    {
      allocationId: natGatewayEipProd.id,
      connectivityType: "public",
      privateIp: "192.168.17.181",
      subnetId: subnets["public-b"].id, // I don't know why this is hard-coded to SubnetPublicUSWEST2B. Randomly picked?
      tags: {
        Name: `${subnetPrefix}/NATGateway`,
      },
    },
    {
      protect: true,
    },
  );

  const internetGatewayProd = new aws.ec2.InternetGateway(
    "internetgateway-prod",
    {
      tags: {
        Name: `${subnetPrefix}/InternetGateway`,
      },
      vpcId: vpc.id,
    },
    {
      protect: true,
    },
  );

  /**
   * This resource is probably safe to delete, but even safer to wait until this entire project is decommissioned in 2026.
   * @deprecated
   */
  const dev_eks_to_dev_opensearch = new aws.ec2.VpcPeeringConnection(
    "dev-eks-to-dev-opensearch",
    {
      peerRegion: awsRegion,
      peerVpcId: vpc.id,
      tags: {
        Name: "dev-eks-to-dev-opensearch",
      },
      // This ID refers to cid-dev-facing-2022-vpc, which is deprecated and not managed via pulumi.
      vpcId: "vpc-0076c6fb1e53e868b",
    },
    {
      protect: true,
    },
  );

  // rtb-0e247bd9520ac61ec
  const rtPublic = new aws.ec2.RouteTable(
    "rt-public-prod",
    {
      routes: [
        {
          cidrBlock: "0.0.0.0/0",
          gatewayId: internetGatewayProd.id,
        },
        {
          cidrBlock: "10.0.0.0/16",
          vpcPeeringConnectionId: dev_eks_to_dev_opensearch.id,
        },
      ],
      tags: {
        Name: `${subnetPrefix}/PublicRouteTable`,
      },
      vpcId: vpc.id,
    },
    {
      protect: true,
    },
  );

  // rtb-001c2b0c811e288c6
  const rtPrivateA = new aws.ec2.RouteTable(
    "rt-private-prod-a",
    {
      routes: [
        {
          cidrBlock: "0.0.0.0/0",
          natGatewayId: natGateway.id,
        },
      ],
      tags: {
        Name: `${subnetPrefix}/PrivateRouteTableUSWEST2A`,
      },
      vpcId: vpc.id,
    },
    {
      protect: true,
    },
  );

  // rtb-06ad283fe0c5ca635
  const rtPrivateB = new aws.ec2.RouteTable(
    "rt-private-prod-b",
    {
      routes: [
        {
          cidrBlock: "0.0.0.0/0",
          natGatewayId: natGateway.id,
        },
      ],
      tags: {
        Name: `${subnetPrefix}/PrivateRouteTableUSWEST2B`,
      },
      vpcId: vpc.id,
    },
    {
      protect: true,
    },
  );

  // rtb-06d8e9e54dda9d559
  const rtPrivateC = new aws.ec2.RouteTable(
    "rt-private-prod-c",
    {
      routes: [
        {
          cidrBlock: "0.0.0.0/0",
          natGatewayId: natGateway.id,
        },
      ],
      tags: {
        Name: `${subnetPrefix}/PrivateRouteTableUSWEST2C`,
      },
      vpcId: vpc.id,
    },
    {
      protect: true,
    },
  );

  const rtbassocPublic1 = new aws.ec2.RouteTableAssociation(
    "rtbassoc-public1",
    {
      routeTableId: rtPublic.id,
      subnetId: subnets["public-a"],
    },
    {
      protect: true,
    },
  );

  const rtbassocPublic2 = new aws.ec2.RouteTableAssociation(
    "rtbassoc-public2",
    {
      routeTableId: rtPublic.id,
      subnetId: subnets["public-b"].id,
    },
    {
      protect: true,
    },
  );

  const rtbassocPublic3 = new aws.ec2.RouteTableAssociation(
    "rtbassoc-public3",
    {
      routeTableId: rtPublic.id,
      subnetId: subnets["public-c"].id,
    },
    {
      protect: true,
    },
  );

  const rtbassocPrivateA = new aws.ec2.RouteTableAssociation(
    "rtbassoc-private1",
    {
      routeTableId: rtPrivateA.id,
      subnetId: subnets["private-a"].id,
    },
    {
      protect: true,
    },
  );

  const rtbassocPrivateB = new aws.ec2.RouteTableAssociation(
    "rtbassoc-private2",
    {
      routeTableId: rtPrivateB.id,
      subnetId: subnets["private-b"].id,
    },
    {
      protect: true,
    },
  );
  const rtbassocPrivateC = new aws.ec2.RouteTableAssociation(
    "rtbassoc-private3",
    {
      routeTableId: rtPrivateC.id,
      subnetId: subnets["private-c"].id,
    },
    {
      protect: true,
    },
  );

  const vpcEndpointPolicy = JSON.stringify({
    Statement: [{ Action: "*", Effect: "Allow", Principal: "*", Resource: "*" }],
    Version: "2008-10-17",
  });

  const vpceS3Prod = new aws.ec2.VpcEndpoint(
    "vpce-s3-prod",
    {
      policy: vpcEndpointPolicy,
      routeTableIds: [rtPrivateA.id, rtPrivateB.id, rtPrivateC.id],
      serviceName: `com.amazonaws.${aws.config.region}.s3`,
      vpcEndpointType: "Gateway",
      vpcId: vpc.id,
      privateDnsEnabled: false,
    },
    {
      protect: true,
    },
  );

  const vpceDynamodbProd = new aws.ec2.VpcEndpoint(
    "vpce-dynamodb-prod",
    {
      policy: vpcEndpointPolicy,
      routeTableIds: [rtPrivateA.id, rtPrivateB.id, rtPrivateC.id],
      serviceName: `com.amazonaws.${aws.config.region}.dynamodb`,
      vpcEndpointType: "Gateway",
      vpcId: vpc.id,
      privateDnsEnabled: false,
    },
    {
      protect: true,
    },
  );

  return {
    vpcId: vpc.id,
    publicSubnetIds,
    privateSubnetIds,
  };
};
