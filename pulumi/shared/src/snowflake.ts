import * as aws from "@pulumi/aws";
import * as pulumi from "@pulumi/pulumi";

import type { TOutputResourceRefs } from "@core/pulumi";

import type { TMongoDBResources } from "./mongodb";
import type { TS3Resources } from "./s3";

export const createSnowflakeResources = ({
  config,
  mongoDBResources,
  s3Resources,
}: {
  config: pulumi.Config;
  mongoDBResources: TMongoDBResources;
  s3Resources: TS3Resources;
}): { snowflakeRole: TOutputResourceRefs } => {
  const env = config.require("env");

  // This role exists to allow snowflake to sync the dynamodb and mongodb federated parquet files in S3
  const snowflakeRole = new aws.iam.Role(
    `snowflake-role-${env}`,
    {
      assumeRolePolicy: JSON.stringify({
        Statement: [
          {
            Effect: "Allow",
            Principal: { AWS: "arn:aws:iam::061719734476:user/6wf20000-s" },
            Action: "sts:AssumeRole",
            Condition: {
              StringEquals: {
                "sts:ExternalId": "FMB38752_SFCRole=2_abSroeRGAvF3aV+y0vwdlVoW4GY=",
              },
            },
          },
        ],
        Version: "2012-10-17",
      }),
      name: `snowflake-role-${env}`,
    },
    {
      protect: true,
    },
  );

  // Grant access to specific actions.
  new aws.iam.RolePolicy(`snowflake-role-federated-atlas-s3-access-${env}`, {
    role: snowflakeRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:ListBucket", "s3:GetObject", "s3:GetObjectVersion"],
          Resource: [
            mongoDBResources.federatedDataBucket.arn,
            pulumi.interpolate`${mongoDBResources.federatedDataBucket.arn}/*`,
          ],
        },
      ],
    },
  });

  new aws.iam.RolePolicy(`snowflake-s3-access-cdc-data-bucket-${env}`, {
    role: snowflakeRole.id,
    policy: {
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Action: ["s3:GetObject", "s3:GetObjectVersion", "s3:ListBucket"],
          Resource: [
            s3Resources.cdcDataBucket.arn,
            pulumi.interpolate`${s3Resources.cdcDataBucket.arn}/*`,
          ],
        },
      ],
    },
  });

  /**
   * If this changes, please don't forget to update TSharedResourcesOutputs in packages/pulumi
   */
  return { snowflakeRole: { arn: snowflakeRole.arn, id: snowflakeRole.id } };
};
