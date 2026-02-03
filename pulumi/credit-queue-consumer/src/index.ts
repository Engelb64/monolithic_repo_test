import * as aws from "@pulumi/aws";
import * as k8s from "@pulumi/kubernetes";
import * as kx from "@pulumi/kubernetesx";
import * as pulumi from "@pulumi/pulumi";
import { camelCase, startCase } from "lodash";

import { awsRegion, commitSha, ProjectName, requireOutputValue } from "@core/pulumi";

import { getIamPolicy } from "./iam-policy";

export = async () => {
  const config = new pulumi.Config();
  const env = config.require("env")!;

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

  const shaResult = commitSha({ short: true });

  // const cluster = new pulumi.StackReference(clusterStackReference);
  const provider = new k8s.Provider(`k8s-provider-${env}`, {
    cluster: clusterName,
    context: clusterName,
  });

  const types = ["transaction", "card"];

  for (const serviceType of types) {
    const serviceName = `${serviceType}-credit-queue-consumer-${env}`;

    const policy = getIamPolicy({ serviceName, env, configBucketArn });

    const user = new aws.iam.User(`cid-${serviceName}-user`, {
      name: `cid-${serviceName}-user`,
      permissionsBoundary: policy.arn,
      tags: {
        env,
        serviceName,
      },
    });

    new aws.iam.PolicyAttachment(`cid-${serviceName}-user-attach`, {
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
            { name: "AWS_DEFAULT_REGION", value: awsRegion },
            { name: "AWS_REGION", value: awsRegion },
            { name: "AWS_ACCESS_KEY_ID", value: accessKey.id },
            { name: "AWS_SECRET_ACCESS_KEY", value: accessKey.secret },
            { name: "CID_CONFIG_BUCKET", value: bucket },
            {
              name: "QUEUE_CONSUMER_VARIANT",
              value: startCase(camelCase(serviceType)).replace(/ /g, "") as string,
            },
          ],
          image: `563373298995.dkr.ecr.us-west-2.amazonaws.com/credit-queue-consumer:${shaResult}`,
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
      { provider, deleteBeforeReplace: true },
    );

    deployment.createService({
      selector: {
        app: serviceName,
      },
    });
  }
};
