import * as aws from "@pulumi/aws";
import * as mongodbatlas from "@pulumi/mongodbatlas";
import type {
  ClusterAdvancedConfiguration,
  ClusterReplicationSpec,
} from "@pulumi/mongodbatlas/types/input";
import type * as pulumi from "@pulumi/pulumi";

import type { TOutputResourceRefs, TSharedResourcesOutputs } from "@core/pulumi";

/**
 * If this changes, please don't forget to update TSharedResourcesOutputs in packages/pulumi
 */
export type TMongoDBResources = {
  atlasClusterID: pulumi.Output<TSharedResourcesOutputs["mongoDB"]["atlasClusterID"]>;
  atlasProjectID: pulumi.Output<TSharedResourcesOutputs["mongoDB"]["atlasProjectID"]>;
  federatedDataBucket: TOutputResourceRefs;
};

export const createMongoDBResources = (config: pulumi.Config): TMongoDBResources => {
  const env = config.require("env");
  const {
    orgId,
    projectName,
    federatedBucketName,
    clusterName,
    majorVersion: mongoDbMajorVersion,
    clusterType,
    providerInstanceSizeName,
    numShards,
    diskSizeGb,
    advancedConfiguration,
    replicationSpecs,
  } = config.requireObject<{
    advancedConfiguration: ClusterAdvancedConfiguration;
    clusterName: string;
    clusterType: string;
    diskSizeGb: number;
    federatedBucketName: string;
    majorVersion: string;
    numShards: number;
    orgId: string;
    projectName: string;
    providerInstanceSizeName: string;
    replicationSpecs: ClusterReplicationSpec[];
  }>("mongodb");

  const federatedDataBucket = new aws.s3.Bucket(
    federatedBucketName,
    {
      arn: `arn:aws:s3:::${federatedBucketName}`,
      bucket: federatedBucketName,
      hostedZoneId: "Z3BJ6K6RIION7M",
      requestPayer: "BucketOwner",
      serverSideEncryptionConfiguration: {
        rule: {
          applyServerSideEncryptionByDefault: {
            sseAlgorithm: "AES256",
          },
          bucketKeyEnabled: true,
        },
      },
    },
    {
      protect: true,
    },
  );

  const project = new mongodbatlas.Project(
    "project",
    {
      isCollectDatabaseSpecificsStatisticsEnabled: true,
      isDataExplorerEnabled: true,
      isPerformanceAdvisorEnabled: true,
      isRealtimePerformancePanelEnabled: true,
      isSchemaAdvisorEnabled: true,
      name: projectName,
      orgId,
    },
    {
      protect: true,
    },
  );

  const atlasCluster = new mongodbatlas.Cluster(
    `cluster-${env}`,
    {
      advancedConfiguration,
      autoScalingDiskGbEnabled: true,
      biConnectorConfig: {
        readPreference: "secondary",
      },
      cloudBackup: true,
      clusterType,
      diskSizeGb,
      encryptionAtRestProvider: "NONE",
      mongoDbMajorVersion,
      name: clusterName,
      numShards,
      pitEnabled: true,
      projectId: project.id,
      providerDiskIops: 3000,
      providerInstanceSizeName,
      providerName: "AWS",
      providerRegionName: "US_WEST_2",
      providerVolumeType: "STANDARD",
      replicationFactor: 3,
      replicationSpecs,
      terminationProtectionEnabled: true,
      versionReleaseSystem: "LTS",
    },
    {
      protect: true,
      retainOnDelete: true,
    },
  );

  const cloudProviderAccessSetup = new mongodbatlas.CloudProviderAccessSetup(
    "atlas-aws-access-setup",
    {
      projectId: project.id,
      providerName: "AWS",
    },
  );

  // Use the `awsConfigs` property to access the atlasAssumedRoleExternalId and atlasAwsAccountArn
  const awsConfigs = cloudProviderAccessSetup.awsConfigs.apply((configs) => {
    const [awsConfig] = configs; // Assuming there's at least one config
    return {
      atlasAssumedRoleExternalId: awsConfig!.atlasAssumedRoleExternalId,
      atlasAwsAccountArn: awsConfig!.atlasAwsAccountArn,
    };
  });

  // Create an IAM role with the retrieved AWS configs.
  const atlasRole = new aws.iam.Role(`mongodb-AtlasRole-${env}`, {
    assumeRolePolicy: awsConfigs.apply((configs) =>
      JSON.stringify({
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Principal: {
              AWS: configs.atlasAwsAccountArn,
            },
            Action: "sts:AssumeRole",
            Condition: {
              StringEquals: {
                "sts:ExternalId": configs.atlasAssumedRoleExternalId,
              },
            },
          },
        ],
      }),
    ),
  });

  // Grant access to specific actions.
  new aws.iam.RolePolicy(`federated-atlas-s3-access-${env}`, {
    role: atlasRole.id,
    policy: JSON.stringify({
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:ListBucket", "s3:GetObject", "s3:GetObjectVersion", "s3:GetBucketLocation"],
          Resource: [
            `arn:aws:s3:::${federatedBucketName}`,
            `arn:aws:s3:::${federatedBucketName}/*`,
          ],
        },
        {
          Effect: "Allow",
          Action: ["s3:PutObject", "s3:DeleteObject"],
          Resource: [
            `arn:aws:s3:::${federatedBucketName}`,
            `arn:aws:s3:::${federatedBucketName}/*`,
          ],
        },
      ],
    }),
  });

  // Authorize the MongoDB Atlas Cloud Provider Access with the IAM role ARN
  new mongodbatlas.CloudProviderAccessAuthorization("atlas-aws-access-authorization", {
    projectId: project.id,
    roleId: cloudProviderAccessSetup.roleId, // Use the roleId from the cloudProviderAccess resource
    aws: {
      iamAssumedRoleArn: atlasRole.arn, // The ARN of the IAM role that Atlas will assume
    },
  });

  /**
   * TODO:
   *
   * Pulumi does not yet fully support federated database instances, or trigger functions (though it does
   * support the triggers/schedules themselves). We will want to eventually get all of this config added here.
   */

  return {
    federatedDataBucket: { id: federatedDataBucket.id, arn: federatedDataBucket.arn },
    atlasProjectID: project.id,
    atlasClusterID: atlasCluster.id,
  };
};
