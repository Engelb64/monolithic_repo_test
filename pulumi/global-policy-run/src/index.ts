import * as aws from "@pulumi/aws";
import * as k8s from "@pulumi/kubernetes";
import * as kx from "@pulumi/kubernetesx";
import * as pulumi from "@pulumi/pulumi";

import { awsRegion, commitSha, ProjectName, requireOutputValue } from "@core/pulumi";

import { getIamPolicy, getSqsPolicyJson } from "./iam-policy";

export = async () => {
  const current = aws.getCallerIdentity({});
  const accountId = (await current.then((c) => c.accountId)) as string;

  const config = new pulumi.Config();
  const env = config.require("env");

  const serviceName = `global-policy-run-${env}`;

  const {
    eksCluster: { arn: clusterName },
  } = await requireOutputValue<{ eksCluster: { arn: string } }>(ProjectName.eksCluster, "cluster");
  const { core: coreNS } = await requireOutputValue<{ core: string }>(
    ProjectName.eksCluster,
    "namespaces",
  );
  const { arn: configBucketArn } = await requireOutputValue<{
    arn: string;
    bucket: string;
  }>(ProjectName.infraS3, "configBucket");

  const shaResult = commitSha({ short: true });

  const provider = new k8s.Provider(`k8s-provider-${env}`, {
    cluster: clusterName,
    context: clusterName,
  });

  const policy = getIamPolicy({ serviceName, env, accountId, configBucketArn });

  const user = new aws.iam.User(`cid-${serviceName}`, {
    name: `cid-global-policy-run-${env}`,
    permissionsBoundary: policy.arn,
    tags: {
      env,
      service: "global-policy-run",
    },
  });

  new aws.iam.PolicyAttachment(`cid-global-policy-run-user-attach-${env}`, {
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

  const queueName = `tsid-${env}-global-policy-run-queue-v3-e427e-8942-4485-b9cd`;
  const dlqName = `${queueName}-dlq`;

  const dlq = new aws.sqs.Queue(dlqName, { name: dlqName });
  const redrivePolicy = dlq.arn.apply((dlqArn) =>
    JSON.stringify({
      maxReceiveCount: 3,
      deadLetterTargetArn: dlqArn,
    }),
  );

  const globalPolicyRunQueue = new aws.sqs.Queue(
    queueName,
    {
      kmsDataKeyReusePeriodSeconds: 300,
      visibilityTimeoutSeconds: 360,
      name: queueName,
      redrivePolicy,
      policy: getSqsPolicyJson({ env, accountId }),
    },
    {
      protect: true,
    },
  );

  const TriggerGlobalPolicyRunSQS_prereview_expenses = new aws.cloudwatch.EventRule(
    `TriggerGlobalPolicyRunSQS_prereview_expenses_${env}`,
    {
      description: "Global policy rules evaluation for expenses with pre-review statuses",
      name: `TriggerGlobalPolicyRunSQS_prereview_expenses_${env}`,
      scheduleExpression: "cron(0 9 * * ? *)",
      state: "ENABLED",
    },
  );

  new aws.cloudwatch.EventTarget(`TriggerGlobalPolicyRunSQS_prereview_expenses_${env}`, {
    rule: TriggerGlobalPolicyRunSQS_prereview_expenses.name,
    arn: globalPolicyRunQueue.arn,
    input: JSON.stringify({
      type: "globalPolicyRun",
      days: 33,
      status: "pendingSettlement,unsubmitted,readyToSubmit,submitted",
      rules: ["approval", "flags", "mapping"],
      orgs: [],
    }),
  });

  const TriggerGlobalPolicyRunSQS_postreview_expenses = new aws.cloudwatch.EventRule(
    `TriggerGlobalPolicyRunSQS_postreview_expenses_${env}`,
    {
      description: "Global policy rules evaluation for expenses with post-review statuses",
      name: `TriggerGlobalPolicyRunSQS_postreview_expenses_${env}`,
      scheduleExpression: "cron(10 9 * * ? *)",
      state: "ENABLED",
    },
  );

  new aws.cloudwatch.EventTarget(`TriggerGlobalPolicyRunSQS_postreview_expenses_${env}`, {
    rule: TriggerGlobalPolicyRunSQS_postreview_expenses.name,
    arn: globalPolicyRunQueue.arn,
    input: JSON.stringify({
      type: "globalPolicyRun",
      days: 33,
      status: "approved,rejected,readyToPost",
      rules: ["mapping"],
      orgs: [],
    }),
  });

  const podBuilder = new kx.PodBuilder({
    containers: [
      {
        name: serviceName,
        env: [
          { name: "TSID_ENVIRONMENT", value: env },
          { name: "AWS_DEFAULT_REGION", value: awsRegion },
          { name: "AWS_ACCESS_KEY_ID", value: accessKey.id },
          { name: "AWS_SECRET_ACCESS_KEY", value: accessKey.secret },
        ],
        image: `563373298995.dkr.ecr.us-west-2.amazonaws.com/global-policy-run:${shaResult}`,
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
    replicas: env === "prod" ? 5 : 1,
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
        namespace: coreNS,
        labels: { app: serviceName },
      },
      spec: podBuilder.asDeploymentSpec(deploymentSpec),
    },
    { provider, deleteBeforeReplace: true },
  );

  deployment.createService({
    selector: {
      app: serviceName,
    },
  });

  return {};
};
