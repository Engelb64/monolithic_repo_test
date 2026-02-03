import * as aws from "@pulumi/aws";
import * as k8s from "@pulumi/kubernetes";
import * as kx from "@pulumi/kubernetesx";
import * as pulumi from "@pulumi/pulumi";

import { awsRegion, commitSha, dopplerValue, ProjectName, requireOutputValue } from "@core/pulumi";

import { getIamPolicy } from "./iam-policy";

export = async () => {
  const FEATURE_FLAGS_SDK_KEY = dopplerValue("FEATURE_FLAGS_SDK_KEY");

  const current = aws.getCallerIdentity({});
  const accountId = (await current.then((c) => c.accountId)) as string;

  const config = new pulumi.Config();
  const env = config.require("env");
  const isTriggerEnabled = config.require("is-trigger-enabled") === "true";

  // app - cards-sync
  const serviceName = `cards-sync-${env}`;

  const {
    eksCluster: { arn: clusterName },
  } = await requireOutputValue<{ eksCluster: { arn: string } }>(ProjectName.eksCluster, "cluster");
  const { core: codeNS } = await requireOutputValue<{ core: string }>(
    ProjectName.eksCluster,
    "namespaces",
  );

  const shaResult = commitSha({ short: true });

  const provider = new k8s.Provider(`k8s-provider-${env}`, {
    cluster: clusterName,
    context: clusterName,
  });

  const cardsSyncQueue = new aws.sqs.Queue(`tsid-${env}-cards-sync-queue`, {
    name: `tsid-${env}-cards-sync-queue-e68013cb-0a4e-4024-82c9-3f2aa0ad0513`,
    contentBasedDeduplication: false,
    fifoQueue: false,
    visibilityTimeoutSeconds: 30,
    receiveWaitTimeSeconds: 0,
    sqsManagedSseEnabled: false,
    tags: { env },
    delaySeconds: 0,
    kmsDataKeyReusePeriodSeconds: 300,
    maxMessageSize: 262144,
    messageRetentionSeconds: 345600,
  });

  const triggerCardsSyncSQSRule = new aws.cloudwatch.EventRule(`TriggerCardsSyncSQS_${env}`, {
    description: `Cards sync execution for ${env} by sending SQS message`,
    eventBusName: "default",
    name: `TriggerCardsSyncSQS_${env}`,
    scheduleExpression: "rate(1 day)",
    roleArn: "",
    tags: { env },
    state: isTriggerEnabled ? "ENABLED" : "DISABLED",
  });

  new aws.cloudwatch.EventTarget(`TriggerCardsSyncTarget_${env}`, {
    rule: triggerCardsSyncSQSRule.name,
    arn: cardsSyncQueue.arn,
    input: JSON.stringify({ orgs: null }),
  });

  const policy = getIamPolicy({
    serviceName,
    env,
    sqsQueueArns: [
      cardsSyncQueue.arn as unknown as string,
      `arn:aws:sqs:us-west-2:${accountId}:notifications-processor_${env}`,
      `arn:aws:sqs:us-west-2:${accountId}:emails-processor_${env}`,
    ],
  });

  const user = new aws.iam.User(`cid-${serviceName}`, {
    name: `cid-cards-sync-${env}`,
    permissionsBoundary: policy.arn,
    tags: {
      env,
      service: "cards-sync",
    },
  });

  new aws.iam.PolicyAttachment(`cid-cards-sync-user-attach-${env}`, {
    users: [user.name],
    roles: [],
    groups: [],
    policyArn: policy.arn,
  });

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

  const podBuilder = new kx.PodBuilder({
    containers: [
      {
        name: serviceName,
        env: [
          { name: "TSID_ENVIRONMENT", value: env },
          { name: "CID_LOG_LEVEL", value: "verbose" },
          { name: "AWS_DEFAULT_REGION", value: awsRegion },
          { name: "AWS_ACCESS_KEY_ID", value: accessKey.id },
          { name: "AWS_SECRET_ACCESS_KEY", value: accessKey.secret },
          { name: "FEATURE_FLAGS_SDK_KEY", value: FEATURE_FLAGS_SDK_KEY },
        ],
        image: `563373298995.dkr.ecr.us-west-2.amazonaws.com/cards-sync:${shaResult}`,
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
    progressDeadlineSeconds: 600,
    replicas: 1,
    revisionHistoryLimit: 10,
    strategy: {
      rollingUpdate: { maxSurge: "25%", maxUnavailable: "25%" },
      type: "RollingUpdate",
    },
  };

  const deployment = new kx.Deployment(
    serviceName,
    {
      // asDeploymentSpec() takes parameters corresponding
      // to a DeploymentSpec (e.g., replicas).
      apiVersion: "apps/v1",
      metadata: {
        name: serviceName,
        namespace: codeNS,
        labels: { app: serviceName },
      },
      spec: podBuilder.asDeploymentSpec(deploymentSpec),
    },
    { provider },
  );

  deployment.createService({
    selector: {
      app: serviceName,
    },
  });

  return {
    cardsSyncQueue: {
      id: cardsSyncQueue.id,
      arn: cardsSyncQueue.arn,
    },
    // TODO: decide on some outputs
  };
};
