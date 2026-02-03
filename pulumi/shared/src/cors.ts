import * as aws from "@pulumi/aws";
import type * as pulumi from "@pulumi/pulumi";
import type { Output } from "@pulumi/pulumi";

import {
  ProjectName,
  requireOutput,
  type TOutputResourceRefs,
  type TSharedResourcesOutputs,
} from "@core/pulumi";

import type { TNetworkResources } from "./network";

/**
 * This AMI is maintained by hand and its value should be updated
 * only when a new version is created and we need to sync that to
 * the running instances.
 */
const corsProxyAMI = "ami-03dac68ff6f077aad"; // 2026-01-28-cors-proxy

/** Key maintained outside of pulumi */
const corsProxyKeyName = "cors-proxy-prod";

/**
 * Network setup for the CORS proxies limits us to 2 specific subnets.
 * Please don't add us-west-2c to this unless you also add a proxy in
 * that subnet. The load balancer is set up for round robbin across
 * subnets but won't skip a subnet if there are no active hosts.
 */
const Subnet = {
  a: "subnet-03a2af2defcc1a134", // us-west-2a
  b: "subnet-025795a46cf76c0b6", // us-west-2b
} as const;

type TAllowedSubnets = (typeof Subnet)[keyof typeof Subnet];

/**
 * If this changes, please don't forget to update TSharedResourcesOutputs in @core/pulumi
 */
export type TCORSResources = {
  elb: TOutputResourceRefs;
  proxy1: TOutputResourceRefs["id"];
  proxy2: TOutputResourceRefs["id"];
};

const createRebootSchedule = ({
  number,
  instance,
  schedule,
  roleArn,
}: {
  instance: aws.ec2.Instance;
  number: string;
  roleArn: string | Output<string>;
  schedule: string;
}) => {
  new aws.scheduler.Schedule(
    `cors-proxy-${number}-daily-reboot-schedule`,
    {
      groupName: "default",
      name: `cors-proxy-${number}-daily-reboot-schedule`,
      state: "ENABLED",
      scheduleExpression: schedule,
      scheduleExpressionTimezone: "America/Los_Angeles",
      flexibleTimeWindow: {
        mode: "OFF",
      },
      target: {
        arn: "arn:aws:scheduler:::aws-sdk:ec2:rebootInstances",
        roleArn,
        retryPolicy: {
          maximumRetryAttempts: 0,
        },
        input: instance.id.apply((v) =>
          JSON.stringify({
            InstanceIds: [v],
          }),
        ),
      },
    },
    {
      protect: true,
    },
  );
};

const createCorsProxyInstance = ({
  number,
  availabilityZone,
  instanceProfile,
  sgId,
  subnetId,
  targetGroupArn,
}: {
  availabilityZone: string;
  instanceProfile: string | Output<string>;
  number: "1" | "2";
  sgId: string | Output<string>;
  subnetId: TAllowedSubnets;
  targetGroupArn: string | Output<string>;
}) => {
  const instance = new aws.ec2.Instance(
    `cors-proxy-${number}`,
    {
      ami: corsProxyAMI,
      associatePublicIpAddress: true,
      availabilityZone,
      capacityReservationSpecification: {
        capacityReservationPreference: "open",
      },
      cpuOptions: {
        coreCount: 1,
        threadsPerCore: 2,
      },
      creditSpecification: {
        cpuCredits: "unlimited",
      },
      ebsOptimized: true,
      iamInstanceProfile: instanceProfile,
      instanceInitiatedShutdownBehavior: "stop",
      instanceType: aws.ec2.InstanceType.T3_Small,
      keyName: corsProxyKeyName,
      maintenanceOptions: {
        autoRecovery: "default",
      },
      metadataOptions: {
        httpEndpoint: "enabled",
        httpProtocolIpv6: "disabled",
        httpPutResponseHopLimit: 2,
        httpTokens: "required",
        instanceMetadataTags: "disabled",
      },
      privateDnsNameOptions: {
        hostnameType: "ip-name",
      },
      rootBlockDevice: {
        iops: 3000,
        throughput: 125,
        volumeSize: 24,
        volumeType: "gp3",
      },
      subnetId,
      tags: {
        Name: `cors-proxy-${number}`,
      },
      tenancy: aws.ec2.Tenancy.Default,
      vpcSecurityGroupIds: [sgId],
    },
    {
      // These will be recreated when the AMI changes, so we can't mark them as protected.
      // protect: true,
    },
  );

  new aws.lb.TargetGroupAttachment(`cors-proxy-${number}-attachment`, {
    targetGroupArn,
    targetId: instance.id,
    port: 8080,
  });

  return instance;
};

export const createCorsProxyResources = ({
  config,
  networkResources,
}: {
  config: pulumi.Config;
  networkResources: TNetworkResources;
}): TCORSResources => {
  const env = config.require("env");

  /**
   * The production env owns all of the CORS resources.
   * Just mirror these to all other env outputs.
   */
  if (env !== "prod") {
    return requireOutput<TSharedResourcesOutputs["cors"]>(ProjectName.shared, "cors", {
      stackEnv: "prod",
    });
  }

  const corsProxyRole = new aws.iam.Role(
    "cors-proxy-role",
    {
      assumeRolePolicy: JSON.stringify({
        Statement: [
          {
            Action: "sts:AssumeRole",
            Effect: "Allow",
            Principal: { Service: "ec2.amazonaws.com" },
            Sid: "",
          },
        ],
        Version: "2012-10-17",
      }),
      description:
        "Role for CORS proxy servers that allows access to AWS services like CloudWatch and Systems Manager.",
      managedPolicyArns: ["arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"],
      name: "cors-proxy-role",
    },
    {
      protect: true,
    },
  );

  const corsProxyInstanceProfile = new aws.iam.InstanceProfile(
    "cors-proxy-role-instance-profile",
    {
      name: "cors-proxy-role",
      role: corsProxyRole.name,
    },
    {
      protect: true,
    },
  );

  const corsProxyElbSgProd = new aws.ec2.SecurityGroup(
    "cors-proxy-elb-prod",
    {
      description: "Public access to CORS proxy ELB",
      egress: [
        {
          cidrBlocks: ["0.0.0.0/0"],
          fromPort: 0,
          protocol: "-1",
          toPort: 0,
        },
      ],
      ingress: [
        {
          cidrBlocks: ["0.0.0.0/0"],
          fromPort: 443,
          protocol: "tcp",
          toPort: 443,
        },
      ],
      name: "cors-proxy-elb-prod",
      vpcId: networkResources.vpcId,
    },
    {
      protect: true,
    },
  );

  const corsProxyProdSg = new aws.ec2.SecurityGroup(
    "cors-proxy-prod",
    {
      description: "Used for CORS proxy servers",
      egress: [
        {
          cidrBlocks: ["0.0.0.0/0"],
          fromPort: 0,
          protocol: "-1",
          toPort: 0,
        },
      ],
      ingress: [
        {
          fromPort: 8080,
          protocol: "tcp",
          securityGroups: [corsProxyElbSgProd.id],
          toPort: 8080,
        },
      ],
      name: "cors-proxy-prod",
      vpcId: networkResources.vpcId,
    },
    {
      protect: true,
    },
  );

  const corsProxyELB = new aws.lb.LoadBalancer(
    "cors-proxy",
    {
      accessLogs: {
        bucket: "",
      },
      connectionLogs: {
        bucket: "",
      },
      subnets: Object.values(Subnet),
      enableCrossZoneLoadBalancing: true,
      ipAddressType: "ipv4",
      loadBalancerType: "application",
      name: "cors-proxy",
      securityGroups: [corsProxyElbSgProd.id],
    },
    {
      protect: true,
    },
  );

  const corsTargetGroup = new aws.alb.TargetGroup(
    "cors-proxy",
    {
      deregistrationDelay: 300,
      healthCheck: {
        matcher: "200",
        path: "/",
        protocol: "HTTP",
        timeout: 5,
        unhealthyThreshold: 2,
      },
      ipAddressType: "ipv4",
      loadBalancingAlgorithmType: "round_robin",
      loadBalancingAnomalyMitigation: "off",
      loadBalancingCrossZoneEnabled: "use_load_balancer_configuration",
      name: "cors-proxy",
      port: 8080,
      protocol: "HTTP",
      protocolVersion: "HTTP1",
      stickiness: {
        enabled: false,
        type: "lb_cookie",
      },
      targetGroupHealth: {
        unhealthyStateRouting: {
          minimumHealthyTargetsCount: 1,
          minimumHealthyTargetsPercentage: "off",
        },
        dnsFailover: {
          minimumHealthyTargetsCount: "1",
        },
      },
      targetType: "instance",
      vpcId: networkResources.vpcId,
    },
    {
      protect: true,
    },
  );

  const corsProxy1 = createCorsProxyInstance({
    number: "1",
    availabilityZone: "us-west-2a",
    instanceProfile: corsProxyInstanceProfile.name,
    sgId: corsProxyProdSg.id,
    subnetId: Subnet.a,
    targetGroupArn: corsTargetGroup.arn,
  });

  const corsProxy2 = createCorsProxyInstance({
    number: "2",
    availabilityZone: "us-west-2b",
    instanceProfile: corsProxyInstanceProfile.name,
    sgId: corsProxyProdSg.id,
    subnetId: Subnet.b,
    targetGroupArn: corsTargetGroup.arn,
  });

  const eventSchedulerRole = new aws.iam.Role(
    `event-scheduler-allow-cors-proxy-reboot-role-${env}`,
    {
      assumeRolePolicy: aws.iam.assumeRolePolicyForPrincipal({
        Service: ["events.amazonaws.com", "scheduler.amazonaws.com"],
      }),
    },
  );

  new aws.iam.RolePolicy(`event-scheduler-allow-cors-proxy-reboot-policy-${env}`, {
    role: eventSchedulerRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["ec2:RebootInstances"],
          Resource: [corsProxy1.arn, corsProxy2.arn],
        },
      ],
    },
  });

  // These two schedules are staggered 15 minutes apart
  createRebootSchedule({
    number: "1",
    instance: corsProxy1,
    schedule: "cron(30 2 * * ? *)",
    roleArn: eventSchedulerRole.arn,
  });
  createRebootSchedule({
    number: "2",
    instance: corsProxy2,
    schedule: "cron(45 2 * * ? *)",
    roleArn: eventSchedulerRole.arn,
  });

  return {
    elb: { id: corsProxyELB.id, arn: corsProxyELB.arn },
    proxy1: corsProxy1.id,
    proxy2: corsProxy2.id,
  };
};
