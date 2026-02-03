import * as pulumi from "@pulumi/pulumi";

import { createCDCResources } from "./cdc";
import { createCorsProxyResources } from "./cors";
import { createLambdaLayerResources } from "./lambdaLayers";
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

  const lambdaLayerResources = createLambdaLayerResources(config);

  const corsProxyResources = createCorsProxyResources({ config, networkResources });

  /**
   * If this format changes, please don't forget to update TSharedResourcesOutputs in packages/pulumi
   */
  return {
    cdc: cdcResources,
    cors: corsProxyResources,
    mongoDB: mongoDBResources,
    network: networkResources,
    s3: s3Resources,
    securityGroups: securityGroupResources,
    lambdaLayers: lambdaLayerResources,
    snowflake: snowflakeResources,
  };
};
