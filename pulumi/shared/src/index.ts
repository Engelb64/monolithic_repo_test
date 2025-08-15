import * as pulumi from "@pulumi/pulumi";

import { createCDCResources } from "./cdc";
import { createMongoDBResources } from "./mongodb";
import { createNetworkResources } from "./network";
import { createS3Resources } from "./s3";
import { createSecurityGroupResources } from "./securityGroups";
import { createSnowflakeResources } from "./snowflake";

export = () => {
  const config = new pulumi.Config();

  const networkResources = createNetworkResources(config);

  const mongoDBResources = createMongoDBResources(config);

  const s3Resources = createS3Resources(config);

  const cdcResources = createCDCResources(config);

  const snowflakeResources = createSnowflakeResources({
    config,
    mongoDBResources,
    s3Resources,
  });

  const securityGroupResources = createSecurityGroupResources({ config, networkResources });

  /**
   * If this format changes, please don't forget to update TSharedResourcesOutputs in packages/pulumi
   */
  return {
    mongoDB: mongoDBResources,
    snowflake: snowflakeResources,
    s3: s3Resources,
    cdc: cdcResources,
    securityGroups: securityGroupResources,
    network: networkResources,
  };
};
