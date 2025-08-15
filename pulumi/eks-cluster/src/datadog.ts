import * as aws from "@pulumi/aws";
import type { Cluster } from "@pulumi/eks";
import * as k8s from "@pulumi/kubernetes";

import { DATADOG_SITE, env } from "@core/pulumi";

/**
 * We subscribe to the dd-agent here:
 *   https://aws.amazon.com/marketplace/pp/prodview-wedp6r37fkufe
 *
 * See instructions:
 *   https://docs.datadoghq.com/containers/guide/operator-eks-addon/
 *
 * For add-on details:
 *   https://aws.amazon.com/marketplace/pp/prodview-wedp6r37fkufe
 */
export const configureDatadog = ({
  cluster,
  clusterName,
}: {
  cluster: Cluster;
  clusterName: string;
}) => {
  // Configure the agent add-on.
  const datadogAddOn = new aws.eks.Addon(`${clusterName}-datadog-addon`, {
    clusterName: cluster.eksCluster.name,
    addonName: "datadog_operator",
  });

  // Namespace needs to match what the instructions say:
  const ddNamespace = "datadog-agent";

  // kubectl create secret generic datadog-secret --from-literal api-key=<DATADOG_API_KEY> --from-literal app-key=<DATADOG_APP_KEY>
  const ddSecretName = "datadog-secret";
  const ddSecret = new k8s.core.v1.Secret(
    ddSecretName,
    {
      metadata: {
        name: ddSecretName,
        namespace: ddNamespace,
      },
      stringData: {
        "api-key": env.DATADOG_API_KEY,
        "app-key": env.DATADOG_APP_KEY,
      },
    },
    {
      provider: cluster.provider,
      dependsOn: [datadogAddOn],
    },
  );

  const datadogAgent = new k8s.yaml.ConfigGroup(
    "datadog-agent",
    {
      objs: [
        {
          apiVersion: "datadoghq.com/v2alpha1",
          kind: "DatadogAgent",
          metadata: {
            name: "datadog",
          },
          spec: {
            global: {
              clusterName,
              site: DATADOG_SITE,
              credentials: {
                apiSecret: {
                  secretName: ddSecretName,
                  keyName: "api-key",
                },
                appSecret: {
                  secretName: ddSecretName,
                  keyName: "app-key",
                },
              },
            },
            // We should be ok with the default settings.
            // See https://github.com/DataDog/datadog-operator/blob/main/docs/configuration.v2alpha1.md
            // features: {
            //   apm: {
            //     enabled: true,
            //   },
            //   logCollection: {
            //     enabled: false,
            //   },
            // },
          },
        },
      ],
    },
    {
      provider: cluster.provider,
      dependsOn: [datadogAddOn],
    },
  );

  return { datadogAddOn, ddSecret, datadogAgent };
};
