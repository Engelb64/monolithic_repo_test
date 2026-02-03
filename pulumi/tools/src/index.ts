import * as aws from "@pulumi/aws";
import * as apigateway from "@pulumi/aws-apigateway";
import type { AccessKey } from "@pulumi/aws/iam";
import * as k8s from "@pulumi/kubernetes";
import * as kx from "@pulumi/kubernetesx";
import * as pulumi from "@pulumi/pulumi";
import AWS from "aws-sdk";

import { awsRegion, commitSha, ProjectName, requireOutputValue } from "@core/pulumi";

import { getIamPolicy } from "./iam-policy";

/**
 * There are certain errors from which pulumi can't self-recover, specifically related
 * to async problems tied to deployment.createService(). To debug the issue, you will
 * need to look at the logs. The most common of these errors during testing was a blank
 * hostname from the service resource, which results from problems with subnet/VPC
 * config. To debug it, you would access the logs via:
 *
 *   kubectl logs -n kube-system service/aws-load-balancer-webhook-service
 *
 * After you have identified the issue, recovery follows the following steps:
 *
 * - fix the issue that caused the problem
 *   - e.g. if the subnets were not correctly tagged with the cluster name, ensure they
 *     include tags like (key=kubernetes.io/cluster/core-k8s-stage, value=shared)
 * - set SKIP_K8S_RESOURCES=true
 * - run `pulumi up` to delete all of the k8s resources
 * - set SKIP_K8S_RESOURCES=false
 * - run `pulumi up` to re-create the resources
 */
const SKIP_K8S_RESOURCES = false;

const configureK8sDeployment = ({
  accessKey,
  accountId,
  bucket,
  clusterName,
  cognitoUserPoolName,
  coreNS,
  domainName,
  env,
  serviceName,
  shaResult,
}: {
  accessKey: AccessKey;
  accountId: string;
  bucket: string;
  clusterName: string;
  cognitoUserPoolName: string;
  coreNS: string;
  domainName: string;
  env: string;
  serviceName: string;
  shaResult: string;
}) => {
  if (SKIP_K8S_RESOURCES) {
    return {};
  }

  const podBuilder = new kx.PodBuilder({
    containers: [
      {
        name: serviceName,
        env: [
          { name: "TSID_ENVIRONMENT", value: env },
          { name: "AWS_DEFAULT_REGION", value: awsRegion },
          { name: "AWS_ACCESS_KEY_ID", value: accessKey.id },
          { name: "AWS_SECRET_ACCESS_KEY", value: accessKey.secret },
          { name: "CID_CONFIG_BUCKET", value: bucket },
        ],
        image: `563373298995.dkr.ecr.us-west-2.amazonaws.com/tools:${shaResult}`,
        imagePullPolicy: "Always",
        ports: [
          { containerPort: 80, protocol: "TCP" },
          { containerPort: 8080, protocol: "TCP" },
        ],
        resources: {
          limits: { cpu: "900m", memory: "1Gi" },
          requests: { cpu: "200m", memory: "256Mi" },
        },
        terminationMessagePath: "/dev/termination-log",
        terminationMessagePolicy: "File",
        securityContext: {
          seccompProfile: { type: "RuntimeDefault" },
          runAsNonRoot: true,
          runAsUser: 1337,
          readOnlyRootFilesystem: true,
          allowPrivilegeEscalation: false,
        },
      },
    ],
    dnsPolicy: "ClusterFirst",
    restartPolicy: "Always",
    schedulerName: "default-scheduler",
    terminationGracePeriodSeconds: 30,
  });

  const deploymentSpec: kx.types.PodBuilderDeploymentSpec = {
    progressDeadlineSeconds: 800,
    replicas: 1,
    revisionHistoryLimit: 10,
    strategy: {
      rollingUpdate: { maxSurge: "25%", maxUnavailable: "25%" },
      type: "RollingUpdate",
    },
  };

  const provider = new k8s.Provider(`k8s-provider-${env}`, {
    cluster: clusterName,
    context: clusterName,
  });

  const deployment = new kx.Deployment(
    serviceName,
    {
      apiVersion: "apps/v1",
      metadata: {
        name: serviceName,
        namespace: coreNS,
        labels: { app: serviceName },
      },
      spec: podBuilder.asDeploymentSpec(deploymentSpec),
    },
    {
      provider,
      deleteBeforeReplace: true,
    },
  );

  const service = deployment.createService({
    type: "LoadBalancer",
    ports: [{ port: 80, targetPort: 8080 }],
    selector: { app: serviceName },
  });

  // Note: the ingress data structure includes an ip, but this is for a different kind of
  // load balancer and will always be undefined for ours.
  const targetArn = service.status.loadBalancer.ingress[0]!.hostname.apply(async (hostname) => {
    void pulumi.log.info(`loadBalancer hostname: ${hostname}`);
    if (!hostname) {
      throw new Error(
        "service hostname is blank! Recovery instructions are documented with SKIP_K8S_RESOURCES constant.",
      );
    }

    // The hostname needs to be split into parts to find the ARN. It may contain several
    // parts separated by dashes but we only want to turn the final dash into a slash.
    const hostnameArnParts = hostname.split(".")[0]!.replace(/-([^-]+)$/, "/$1");

    // Pulumi's aws.elb.getLoadBalancer() won't work with this kind of load balancer, nor
    // does it include the state, so we need to look this up using the AWS SDK. The ELB
    // name is only the first part of the hostname, so split off the additional section.
    const elbv2 = new AWS.ELBv2();
    const elbName = hostnameArnParts.split("/")[0]!;
    for (;;) {
      const data = await elbv2.describeLoadBalancers({ Names: [elbName] }).promise();
      const lbState = data?.LoadBalancers?.[0]?.State?.Code;
      if (lbState != "active") {
        // If not yet active, wait a few seconds and try again.
        await new Promise((resolve) => setTimeout(resolve, 10 * 1000));
        continue;
      }
      break;
    }

    // It's safe to return the targetArn now that we know the ELB is in an active state
    const arn = `arn:aws:elasticloadbalancing:us-west-2:${accountId}:loadbalancer/net/${hostnameArnParts}`;
    void pulumi.log.info(`targetArn: ${arn}`);
    return arn;
  });

  const vpcLink = new aws.apigateway.VpcLink(
    `${serviceName}-vpc-link`,
    {
      targetArn,
    },
    {
      dependsOn: [service, deployment],
      deleteBeforeReplace: true,
    },
  );

  vpcLink.id.apply((id) => {
    void pulumi.log.info(`vpcLink id: ${id}`);
  });

  const api = new apigateway.RestAPI(
    `${serviceName}-api`,
    {
      stageName: "stable",
      routes: [
        {
          path: "/v3.0",
          method: "ANY",
          // Define an authorizer which uses Cognito to validate the token from the Authorization header
          authorizers: [
            {
              parameterName: "Authorization",
              identitySource: ["method.request.header.Authorization"],
              providerARNs: [
                `arn:aws:cognito-idp:us-west-2:563373298995:userpool/${cognitoUserPoolName}`,
              ],
            },
          ],
          target: {
            type: "http_proxy",
            uri: service.status.loadBalancer.ingress[0]!.hostname.apply(
              (hostname) => `http://${hostname}`,
            ),
            connectionType: "VPC_LINK",
            connectionId: vpcLink.id,
          },
        },
      ],
    },
    {
      dependsOn: [vpcLink, service, deployment],
    },
  );

  new aws.apigateway.BasePathMapping(
    `${serviceName}-api-domain-mapping`,
    {
      restApi: api.api.id,
      stageName: api.stage.stageName,
      domainName,
      basePath: "tools",
    },
    { dependsOn: [api] },
  );

  return {
    vpcLink,
    api,
  };
};

export = async () => {
  const current = aws.getCallerIdentity({});
  const accountId = (await current.then((c) => c.accountId)) as string;

  const config = new pulumi.Config();
  const env = config.require("env") as string; // dev/stage/prod will be same across prod or new accounts
  const domainName = config.require("domainName") as string;

  const serviceName = `tools-${env}`;

  const {
    eksCluster: { arn: clusterName },
  } = await requireOutputValue<{ eksCluster: { arn: string } }>(ProjectName.eksCluster, "cluster");
  const { core: coreNS } = await requireOutputValue<{ core: string }>(
    ProjectName.eksCluster,
    "namespaces",
  );
  const { bucket, arn: configBucketArn } = await requireOutputValue<{
    arn: string;
    bucket: string;
  }>(ProjectName.infraS3, "configBucket");
  const cognitoUserPoolName = await requireOutputValue<string>(
    ProjectName.infraCognito,
    "userPoolName",
  );

  const shaResult = commitSha({ short: true });

  void pulumi.log.info(`account: ${accountId}`);
  void pulumi.log.info(`clusterName: ${clusterName}`);
  void pulumi.log.info(`cognitoUserPoolName: ${cognitoUserPoolName}`);
  void pulumi.log.info(`commitSha: ${shaResult}`);

  const policy = getIamPolicy({ serviceName, env, configBucketArn });

  new aws.dynamodb.Table(
    `ToolsJobs_${env}`,
    {
      name: `ToolsJobs_${env}`,
      attributes: [
        {
          name: "id",
          type: "S",
        },
        {
          name: "type",
          type: "S",
        },
        {
          name: "status",
          type: "S",
        },
      ],
      billingMode: "PAY_PER_REQUEST",
      globalSecondaryIndexes: [
        {
          hashKey: "type",
          name: "type-status-index",
          projectionType: "ALL",
          rangeKey: "status",
        },
      ],
      hashKey: "id",
      ttl: {
        attributeName: "ttl",
        enabled: true,
      },
    },
    {
      protect: true,
    },
  );

  const user = new aws.iam.User(
    `cid-${serviceName}`,
    {
      name: `cid-${serviceName}`,
      permissionsBoundary: policy.arn,
      tags: {
        env,
        service: "tools",
      },
    },
    { dependsOn: policy },
  );

  new aws.iam.PolicyAttachment(
    `cid-${serviceName}-user-attach`,
    {
      users: [user.name],
      roles: [],
      groups: [],
      policyArn: policy.arn,
    },
    { dependsOn: [user, policy] },
  );

  /**
   * Amex security requires that keys rotate at least every 90 days. There isn't
   * a way to do this automatically but we can trick pulumi into doing so by
   * embedding YYMM in the resource name.
   *
   * Note: AWS limits us to 2 AccessKeys per user. If the stack update fails,
   * pulumi will NOT clean up a newly-created AccessKey so you will have to
   * delete the unused key via the AWS console before trying to redeploy. We
   * can't just use deleteBeforeReplace because that would delete an in-use key
   * and potentially leave a running service without a key.
   */
  const accessKey = new aws.iam.AccessKey(
    `${serviceName}-access-key-${new Date().toISOString().slice(2, 7)}`,
    { user: user.name },
    { dependsOn: user },
  );

  const { vpcLink, api } = configureK8sDeployment({
    accessKey,
    accountId,
    bucket,
    clusterName,
    cognitoUserPoolName,
    coreNS,
    domainName,
    env,
    serviceName,
    shaResult,
  });

  return {
    vpcLinkIdName: vpcLink?.id,
    url: api?.url,
  };
};
