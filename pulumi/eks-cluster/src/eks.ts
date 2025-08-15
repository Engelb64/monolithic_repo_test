import * as aws from "@pulumi/aws";
import type { NodeGroup } from "@pulumi/aws/eks";
import type { Role } from "@pulumi/aws/iam";
import * as eks from "@pulumi/eks";
import { AccessEntryType, AuthenticationMode, type Cluster } from "@pulumi/eks";
import * as k8s from "@pulumi/kubernetes";
import * as certmanager from "@pulumi/kubernetes-cert-manager";
import type { CertManager } from "@pulumi/kubernetes-cert-manager";
import * as pulumi from "@pulumi/pulumi";
import type { Output } from "@pulumi/pulumi";

import { ProjectName, requireOutput, type TSharedResourcesOutputs } from "@core/pulumi";

import { configureDatadog } from "./datadog";
import { eksLoadBalancerControllerRolePolicy } from "./eksLoadBalancerControllerRole";

/** Helper function to create a role and attach policy ARNs */
const createRole = ({
  resourceName,
  service,
  policyArns,
}: {
  policyArns: string[];
  resourceName: string;
  service: string;
}) => {
  const role = new aws.iam.Role(
    resourceName,
    {
      assumeRolePolicy: aws.iam.assumeRolePolicyForPrincipal({
        Service: service,
      }),
    },
    { protect: true },
  );

  // Attach policies separately to prevent pulumi from having conflicts deleting/recreating the role itself
  for (const policyArn of policyArns) {
    const policyName = policyArn.split("/").slice(-1)?.[0] ?? "policyAttachment";
    new aws.iam.RolePolicyAttachment(`${resourceName}-${policyName}`, {
      policyArn,
      role,
    });
  }

  return role;
};

const attachElbControllerRole = ({
  roleResourceName,
  eksClusterRole,
}: {
  eksClusterRole: Role;
  roleResourceName: string;
}) => {
  const elbControllerPolicy = new aws.iam.Policy(`${roleResourceName}-elbControllerPolicy`, {
    policy: JSON.stringify(eksLoadBalancerControllerRolePolicy),
  });
  new aws.iam.RolePolicyAttachment(`${roleResourceName}-elbControllerPolicyAttachment`, {
    policyArn: elbControllerPolicy.arn,
    role: eksClusterRole,
  });
};

const configureCloudwatch = ({
  clusterName,
  cluster,
}: {
  cluster: Cluster;
  clusterName: string;
  nodeGroup: NodeGroup;
}) => {
  const cloudwatchAddOn = new aws.eks.Addon(`${clusterName}-cloudwatch-addon`, {
    clusterName: cluster.eksCluster.name,
    addonName: "amazon-cloudwatch-observability",
  });

  return { cloudwatchAddOn };
};

const configureCertManager = ({
  cluster,
  nodeGroup,
}: {
  cluster: Cluster;
  clusterName: string;
  nodeGroup: NodeGroup;
}) => {
  const certManagerNS = "cert-manager";

  const certManagerNamespace = new k8s.core.v1.Namespace(
    `${certManagerNS}-ns`,
    {
      metadata: {
        name: certManagerNS,
      },
    },
    {
      provider: cluster.provider,
      dependsOn: [nodeGroup],
      protect: true,
    },
  );

  const certManager = new certmanager.CertManager(
    certManagerNS,
    {
      installCRDs: true,
      helmOptions: {
        namespace: certManagerNS,
      },
    },
    {
      provider: cluster.provider,
      dependsOn: [certManagerNamespace],
      protect: true,
    },
  );

  return certManager;
};

const configureMetricsServer = ({
  cluster,
  nodeGroup,
}: {
  cluster: Cluster;
  clusterName: string;
  nodeGroup: NodeGroup;
}) => {
  const metricsServerNS = "metrics-server";

  const metricsServerNamespace = new k8s.core.v1.Namespace(
    `${metricsServerNS}-ns`,
    {
      metadata: {
        name: metricsServerNS,
        labels: {
          name: metricsServerNS,
        },
      },
    },
    {
      provider: cluster.provider,
      dependsOn: [nodeGroup],
    },
  );

  // https://docs.aws.amazon.com/eks/latest/userguide/lbc-helm.html
  const metricsServer = new k8s.helm.v3.Release(
    metricsServerNS,
    {
      // https://github.com/kubernetes-sigs/metrics-server/releases
      chart: "metrics-server",
      version: "3.12.2",
      namespace: metricsServerNS,
      repositoryOpts: {
        repo: "https://kubernetes-sigs.github.io/metrics-server",
      },
    },
    {
      provider: cluster.provider,
      dependsOn: [metricsServerNamespace],
    },
  );

  return { metricsServer };
};

/**
 * Allows pods to use the "worker" role configured in the cluster.
 */
const configurePodIdentityAgent = ({
  cluster,
  clusterName,
}: {
  cluster: Cluster;
  clusterName: string;
}) => {
  const awsPodIdentityAgent = new aws.eks.Addon(`${clusterName}-pod-identity-agent-addon`, {
    clusterName: cluster.eksCluster.name,
    addonName: "eks-pod-identity-agent",
  });
  return { awsPodIdentityAgent };
};

/** Creates the role and instance profiles for the worker group(s). */
const configureWorkerRole = ({ clusterName }: { clusterName: string }) => {
  const resourceName = `${clusterName}-worker-role`;
  const workerRole = createRole({
    resourceName,
    service: "ec2.amazonaws.com",
    policyArns: [
      "arn:aws:iam::aws:policy/AmazonEKSWorkerNodePolicy",
      "arn:aws:iam::aws:policy/AmazonEKS_CNI_Policy",
      "arn:aws:iam::aws:policy/AmazonEC2ContainerRegistryReadOnly",
      "arn:aws:iam::aws:policy/AmazonS3FullAccess",
      "arn:aws:iam::aws:policy/CloudWatchAgentServerPolicy",
    ],
  });

  attachElbControllerRole({ roleResourceName: resourceName, eksClusterRole: workerRole });

  return workerRole;
};

const configureHelmElbController = ({
  cluster,
  certManager,
  region,
  vpcId,
}: {
  certManager: CertManager;
  cluster: Cluster;
  region: string;
  vpcId: string | Output<string>;
}) => {
  // https://artifacthub.io/packages/helm/aws/aws-load-balancer-controller
  const helmChartVersion = "1.13.2";

  // Install Helm chart for AWS Load Balancer Controller
  new k8s.helm.v3.Release(
    "aws-load-balancer-controller-chart",
    {
      chart: "aws-load-balancer-controller",
      version: helmChartVersion,
      namespace: "kube-system",
      repositoryOpts: {
        repo: "https://aws.github.io/eks-charts",
      },
      values: {
        clusterName: cluster.eksCluster.name,
        enableconfigureELB: true,
        // Region and vpcId need to be explicitly provided (see https://docs.aws.amazon.com/eks/latest/userguide/lbc-helm.html#lbc-helm-install)
        region,
        vpcId,
      },
    },
    {
      provider: cluster.provider,
      dependsOn: [certManager],
    },
  );
};

/*
  We used to include this but I'm pretty sure we don't need support for EBS volumes.
  This method left intact as documentation in case we need to resume using awsEbsCsiDriver.

const configureEbsCsiDriver = ({
  clusterName,
  cluster,
  nodeGroup,
}: {
  cluster: Cluster;
  clusterName: string;
  nodeGroup: NodeGroup;
}) => {
  const awsEbsCsiDriver = new aws.eks.Addon('awsEbsCsiDriver', {
    clusterName: cluster.eksCluster.name,
    addonName: "aws-ebs-csi-driver",
  });
  return { awsEbsCsiDriver };
}
*/

export const createEksResources = async ({ config }: { config: pulumi.Config }) => {
  const current = aws.getCallerIdentity({});
  const accountId = (await current.then((c) => c.accountId)) as string;
  if (accountId !== "563373298995") {
    throw new Error(`Invalid/unrecognized accountID: ${accountId} != 563373298995`);
  }
  const { region } = aws.config;
  if (!region) {
    throw new Error("No region defined in AWS config");
  }
  const env = config.require("env");
  if (!["prod", "stage"].includes(env)) {
    // We used to have a single cluster shared by dev+stage. Many resource names in this
    // new configuration do not include the env, which will cause trouble if we ever
    // re-enable a dev environment. Though unlikely, if we ever do recreate the dev env,
    // almost all of the resources in this cluster will need to be skipped over.
    throw new Error(`Invalid env specified: ${env} should be either prod or stage`);
  }

  const clusterName = `${config.require("clusterName")}-${env}`;
  const eksVersion = config.require("eksVersion") as string;
  const nodeInstanceType = config.require("nodeInstanceType") as string;
  const nodeDiskSize = Number(config.require("nodeDiskSize"));
  const nodeDesiredSize = Number(config.require("nodeDesiredSize"));
  const nodeMinSize = Number(config.require("nodeMinSize"));
  const nodeMaxSize = Number(config.require("nodeMaxSize"));

  /**
   * All entries here should be ARNs for either users or roles, and will be
   * granted EKS/k8s admin privileges.
   */
  const adminAccessArns = {
    /** @deprecated In theory, this has been replaced by the github-action user/role */
    "cid-se": "arn:aws:iam::563373298995:user/cid-se",
    /** @deprecated Not sure how/why this is still used but we really should figure out how to stop it from accessing k8s */
    "cid-tools": `arn:aws:iam::563373298995:user/cid-tools-${env}`,
    /** Ideally, we should be using github-action-role but let's just get this working now with both */
    "github-action-core-gen2": "arn:aws:iam::563373298995:user/github-actions-core-gen2",
    "github-action-role": "arn:aws:iam::563373298995:role/github-actions-role",
    "prod-developer-admin":
      "arn:aws:iam::563373298995:role/aws-reserved/sso.amazonaws.com/us-west-2/AWSReservedSSO_prod-developer-admin_edd6922c44b17746",
    // Disabled here because it was auto-created by using prod-admin to create the cluster.
    // If we enable it, pulumi will receive "already exists" errors from AWS.
    // "prod-admin":"arn:aws:iam::563373298995:role/aws-reserved/sso.amazonaws.com/us-west-2/AWSReservedSSO_prod-admin_1c8ce178e1657648",
  };

  const { vpcId, publicSubnetIds, privateSubnetIds } = requireOutput<
    TSharedResourcesOutputs["network"]
  >(ProjectName.shared, "network");

  const eksClusterRole = createRole({
    resourceName: `${clusterName}-svc-role`,
    service: "eks.amazonaws.com",
    policyArns: [
      "arn:aws:iam::aws:policy/AmazonEKSClusterPolicy",
      "arn:aws:iam::aws:policy/AmazonEKSWorkerNodePolicy",
      "arn:aws:iam::aws:policy/AmazonEKSLoadBalancingPolicy",
      "arn:aws:iam::aws:policy/AmazonEC2ContainerRegistryReadOnly",
    ],
  });
  attachElbControllerRole({ roleResourceName: `${clusterName}-svc-role`, eksClusterRole });

  const workerRole = configureWorkerRole({ clusterName });

  const cluster = new eks.Cluster(
    clusterName,
    {
      name: clusterName,
      autoMode: { enabled: false },
      vpcId,
      endpointPrivateAccess: true,
      endpointPublicAccess: true,
      publicAccessCidrs: [
        // Full range of IPs used by github actions
        // This will fail because eks allows a max of 40 CIDR blocks
        // ...getGithubIPs(),
        // github action runner: core
        "4.151.255.0/28",
        "4.255.159.48/28",
        // github action runner: core-lg
        "20.185.107.88/29",
        "20.252.71.112/29",
        // TODO: Allow access to Amex VPN and/or proxy CIDR range(s)
      ],
      publicSubnetIds,
      privateSubnetIds,
      skipDefaultNodeGroup: true,
      authenticationMode: AuthenticationMode.Api,
      createOidcProvider: true,
      version: eksVersion,
      // serviceRole: eksClusterRole,
      instanceRole: eksClusterRole,
    },
    {
      protect: true,
    },
  );

  for (const [arnName, principalArn] of Object.entries(adminAccessArns)) {
    new aws.eks.AccessEntry(`accessEntry-${arnName}`, {
      clusterName: cluster.eksCluster.name,
      principalArn,
      type: AccessEntryType.Standard,
    });
    new aws.eks.AccessPolicyAssociation(`accessPolicyAssociation-${arnName}`, {
      clusterName: cluster.eksCluster.name,
      policyArn: "arn:aws:eks::aws:cluster-access-policy/AmazonEKSClusterAdminPolicy",
      principalArn,
      accessScope: {
        type: "cluster",
      },
    });
  }

  // Create a launch template with IMDSv2 enabled.
  // See this for some helpful info: https://github.com/kubernetes-sigs/aws-load-balancer-controller/issues/3955q
  const launchTemplate = new aws.ec2.LaunchTemplate(`${clusterName}-ng-launchtemplate`, {
    instanceType: nodeInstanceType,
    metadataOptions: {
      httpTokens: "required", // Enforces IMDSv2
      httpEndpoint: "enabled",
      httpPutResponseHopLimit: 3,
    },
    blockDeviceMappings: [
      {
        deviceName: "/dev/xvda",
        ebs: {
          volumeSize: nodeDiskSize,
          volumeType: "gp3",
        },
      },
    ],
  });

  // Establish the default Node Group
  const nodeGroup = new aws.eks.NodeGroup(
    `${clusterName}-ng`,
    {
      amiType: "AL2023_x86_64_STANDARD",
      capacityType: "ON_DEMAND",
      clusterName,
      // instanceTypes: [nodeInstanceType],
      nodeRoleArn: workerRole.arn,
      scalingConfig: {
        desiredSize: nodeDesiredSize,
        minSize: nodeMinSize,
        maxSize: nodeMaxSize,
      },
      subnetIds: pulumi.all([publicSubnetIds, privateSubnetIds]).apply(([a, b]) => [...a, ...b]),
      launchTemplate: {
        id: launchTemplate.id,
        version: launchTemplate.latestVersion.apply((version) => version.toString()),
      },
      updateConfig: {
        maxUnavailable: 1,
      },
      version: eksVersion,
    },
    {
      protect: true,
      dependsOn: [cluster],
    },
  );

  // namespace for core apps/services
  const coreNS = `core-${env}`;

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const coreNamespace = new k8s.core.v1.Namespace(
    `${coreNS}-ns`,
    {
      metadata: { name: coreNS },
    },
    {
      provider: cluster.provider,
      dependsOn: [nodeGroup],
    },
  );

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const clusterRoleBinding = new k8s.rbac.v1.ClusterRoleBinding(
    `${clusterName}-k8s-admin-binding`,
    {
      roleRef: {
        apiGroup: "rbac.authorization.k8s.io",
        kind: "ClusterRole",
        name: "cluster-admin",
      },
      subjects: Object.values(adminAccessArns).map((arn) => {
        return {
          kind: "User", // aws-iam-authenticator maps IAM roles to kind: User
          name: arn,
        };
      }),
    },
    {
      provider: cluster.provider,
      protect: true,
    },
  );

  configurePodIdentityAgent({ cluster, clusterName });

  const certManager = configureCertManager({ clusterName, cluster, nodeGroup });
  configureMetricsServer({ cluster, clusterName, nodeGroup });

  configureCloudwatch({ clusterName, cluster, nodeGroup });
  configureHelmElbController({ cluster, certManager, region, vpcId });

  configureDatadog({ clusterName, cluster });

  return {
    cluster: {
      clusterSecurityGroupId: cluster.clusterSecurityGroupId,
      eksCluster: { arn: cluster.eksCluster.arn, name: cluster.eksCluster.name },
    },
    namespaces: {
      core: coreNS,
    },
    // debug: {
    //   cluster,
    //   coreNamespace,
    //   certManager,
    // },
  };
};
