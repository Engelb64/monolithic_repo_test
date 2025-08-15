import * as aws from "@pulumi/aws";
import type * as pulumi from "@pulumi/pulumi";

import { createCDCTopic, type TSharedResourcesOutputs } from "@core/pulumi";

/**
 * Creates the SNS Topic resources for CDC (change data capture) streams. These technically
 * belong to the various service domains, but are handled in the shared library to avoid
 * circular references between services that subscribe to each other's topics.
 */
export const createCDCResources = (config: pulumi.Config): TSharedResourcesOutputs["cdc"] => {
  const { region } = aws.config;

  const environment = config.require("env");
  const accountId = config.require("accountId");

  const cdcCardsSNSTopic = createCDCTopic({
    accountId,
    region: region || "us-west-2",
    environment,
    name: "cards",
    description: `CDC events for the Cards_${environment} dynamodb table`,
  });

  const cdcCardTemplatesSNSTopic = createCDCTopic({
    accountId,
    region: region || "us-west-2",
    environment,
    name: "cardtemplates",
    description: `CDC events for the card-templates-CardTemplates_${environment} dynamodb table`,
  });

  const cdcUserInsertedSNSTopic = createCDCTopic({
    accountId,
    region: region || "us-west-2",
    environment,
    name: "userinserted",
    description: `CDC insert events for the UsersMappings_${environment} dynamodb table`,
  });

  const cdcUserModifiedSNSTopic = createCDCTopic({
    accountId,
    region: region || "us-west-2",
    environment,
    name: "usermodified",
    description: `CDC modify events for the UsersMappings_${environment} dynamodb table`,
  });

  const cdcUserRemovedSNSTopic = createCDCTopic({
    accountId,
    region: region || "us-west-2",
    environment,
    name: "userremoved",
    description: `CDC remove events for the UsersMappings_${environment} dynamodb table`,
  });

  // ENTITLEMENTS //
  const cdcEntitlementsInsertedSNSTopic = createCDCTopic({
    accountId,
    region: region || "us-west-2",
    environment,
    name: "entitlementsinserted",
    description: `CDC insert events for the Entitlements_${environment} dynamodb table`,
  });

  const cdcEntitlementsModifiedSNSTopic = createCDCTopic({
    accountId,
    region: region || "us-west-2",
    environment,
    name: "entitlementsmodified",
    description: `CDC modify events for the Entitlements_${environment} dynamodb table`,
  });

  const cdcEntitlementsRemovedSNSTopic = createCDCTopic({
    accountId,
    region: region || "us-west-2",
    environment,
    name: "entitlementsremoved",
    description: `CDC remove events for the Entitlements_${environment} dynamodb table`,
  });

  return {
    cdcCardsSNSTopic: { name: cdcCardsSNSTopic.name, arn: cdcCardsSNSTopic.arn },
    cdcCardTemplatesSNSTopic: {
      name: cdcCardTemplatesSNSTopic.name,
      arn: cdcCardTemplatesSNSTopic.arn,
    },
    cdcUserInsertedSNSTopic: {
      name: cdcUserInsertedSNSTopic.name,
      arn: cdcUserInsertedSNSTopic.arn,
    },
    cdcUserModifiedSNSTopic: {
      name: cdcUserModifiedSNSTopic.name,
      arn: cdcUserModifiedSNSTopic.arn,
    },
    cdcUserRemovedSNSTopic: {
      name: cdcUserRemovedSNSTopic.name,
      arn: cdcUserRemovedSNSTopic.arn,
    },
    cdcEntitlementsInsertedSNSTopic: {
      name: cdcEntitlementsInsertedSNSTopic.name,
      arn: cdcEntitlementsInsertedSNSTopic.arn,
    },
    cdcEntitlementsModifiedSNSTopic: {
      name: cdcEntitlementsModifiedSNSTopic.name,
      arn: cdcEntitlementsModifiedSNSTopic.arn,
    },
    cdcEntitlementsRemovedSNSTopic: {
      name: cdcEntitlementsRemovedSNSTopic.name,
      arn: cdcEntitlementsRemovedSNSTopic.arn,
    },
  };
};
