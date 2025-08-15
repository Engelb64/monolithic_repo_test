import * as AWS from "aws-sdk";

import type { IContext } from "@core/common";

import type {
  PublishCompletedCostCentersImportInput,
  PublishCompletedCustomListImportInput,
  PublishCompletedImportMappingRulesInput,
  PublishCompletedUsersImportInput,
  PublishFailedCostCentersFileVerificationInput,
  PublishFailedCustomListImportInput,
  PublishFailedMappingRulesFileVerificationInput,
  PublishFailedUsersFileVerificationInput,
  PublishStartCostCentersImportInput,
  PublishStartCustomListImportInput,
  PublishStartImportMappingRulesInput,
  PublishStartUsersImportInput,
} from "./types";

export class SNSPublisher {
  private readonly snsPublisher: AWS.SNS;
  static baseSnsUrl = "arn:aws:sns:us-west-2:563373298995:eventbus-sftp-event";
  static instance: SNSPublisher | null = null;

  static getInstance() {
    if (!SNSPublisher.instance) {
      SNSPublisher.instance = new SNSPublisher();
    }

    return SNSPublisher.instance;
  }

  constructor() {
    this.snsPublisher = new AWS.SNS({
      region: "us-west-2",
      apiVersion: "2010-03-31",
    });
  }

  static async publishStartCustomListImport(
    ctx: IContext,
    {
      fileName,
      bucket,
      orgID,
      fieldID,
      eventTime,
      importListItemsWithVisibilityRules,
      deactivateExistingItems = false,
    }: PublishStartCustomListImportInput,
  ) {
    const snsPublisher = SNSPublisher.getInstance();
    const message = JSON.stringify({
      key: orgID,
      action: "importCustomList",
      fileName,
      bucket,
      fieldID,
      eventTime,
      importListItemsWithVisibilityRules,
      deactivateExistingItems,
    });
    await snsPublisher.publish(message, `${SNSPublisher.baseSnsUrl}-${ctx.env}`, ctx);
  }

  static async publishFailedCustomListImport(
    ctx: IContext,
    {
      fileName,
      bucket,
      orgID,
      eventTime,
      importListItemsWithVisibilityRules = false,
      deactivateExistingItems = false,
    }: PublishFailedCustomListImportInput,
  ) {
    const snsPublisher = SNSPublisher.getInstance();
    const message = JSON.stringify({
      key: orgID,
      action: "importCustomListFailed",
      fileName,
      bucket,
      eventTime,
      importListItemsWithVisibilityRules,
      deactivateExistingItems,
    });
    await snsPublisher.publish(message, `${SNSPublisher.baseSnsUrl}-${ctx.env}`, ctx);
  }

  static async publishCompletedCustomListImport(
    ctx: IContext,
    {
      fileName,
      bucket,
      orgID,
      eventTime,
      deactivateExistingItems = false,
    }: PublishCompletedCustomListImportInput,
  ) {
    const snsPublisher = SNSPublisher.getInstance();
    const message = JSON.stringify({
      key: orgID,
      action: "importCustomListCompleted",
      fileName,
      bucket,
      eventTime,
      deactivateExistingItems,
    });
    await snsPublisher.publish(message, `${SNSPublisher.baseSnsUrl}-${ctx.env}`, ctx);
  }

  static async publishStartUsersImport(
    ctx: IContext,
    { fileName, bucket, orgID, removeErrorFile = false, eventTime }: PublishStartUsersImportInput,
  ) {
    const snsPublisher = SNSPublisher.getInstance();
    const message = JSON.stringify({
      key: orgID,
      action: "importUsers",
      fileName,
      bucket,
      removeErrorFile,
      eventTime,
    });
    await snsPublisher.publish(message, `${SNSPublisher.baseSnsUrl}-${ctx.env}`, ctx);
  }

  static async publishFailedUsersFileVerification(
    ctx: IContext,
    { fileName, bucket, orgID, eventTime }: PublishFailedUsersFileVerificationInput,
  ) {
    const snsPublisher = SNSPublisher.getInstance();
    const message = JSON.stringify({
      key: orgID,
      action: "importUsersFailed",
      fileName,
      bucket,
      eventTime,
    });
    await snsPublisher.publish(message, `${SNSPublisher.baseSnsUrl}-${ctx.env}`, ctx);
  }

  static async publishCompletedUsersImport(
    ctx: IContext,
    { fileName, bucket, status, orgID, eventTime, cardResponse }: PublishCompletedUsersImportInput,
  ) {
    const snsPublisher = SNSPublisher.getInstance();
    const message = JSON.stringify({
      key: orgID,
      action: "importUsersCompleted",
      fileName,
      bucket,
      status,
      eventTime,
      cardErrorFileExist: cardResponse,
    });
    await snsPublisher.publish(message, `${SNSPublisher.baseSnsUrl}-${ctx.env}`, ctx);
  }

  static async publishStartImportMappingRules(
    ctx: IContext,
    {
      fileName,
      bucket,
      orgID,
      ruleID,
      removeErrorFile = false,
      eventTime,
      deactivateExistingItems = false,
    }: PublishStartImportMappingRulesInput,
  ) {
    const snsPublisher = SNSPublisher.getInstance();
    const message = JSON.stringify({
      key: orgID,
      action: "importMappingRules",
      fileName,
      bucket,
      removeErrorFile,
      eventTime,
      ruleID,
      deactivateExistingItems,
    });

    await snsPublisher.publish(message, `${SNSPublisher.baseSnsUrl}-${ctx.env}`, ctx);
  }

  static async publishFailedMappingRulesFileVerification(
    ctx: IContext,
    { fileName, bucket, orgID, ruleID, eventTime }: PublishFailedMappingRulesFileVerificationInput,
  ) {
    const snsPublisher = SNSPublisher.getInstance();
    const message = JSON.stringify({
      key: orgID,
      action: "importMappingRulesFailed",
      fileName,
      bucket,
      eventTime,
      ruleID,
    });
    await snsPublisher.publish(message, `${SNSPublisher.baseSnsUrl}-${ctx.env}`, ctx);
  }

  static async publishCompletedImportMappingRules(
    ctx: IContext,
    { fileName, bucket, status, orgID, ruleID, eventTime }: PublishCompletedImportMappingRulesInput,
  ) {
    const snsPublisher = SNSPublisher.getInstance();
    const message = JSON.stringify({
      key: orgID,
      action: "importMappingRulesCompleted",
      fileName,
      bucket,
      status,
      eventTime,
      ruleID,
    });
    await snsPublisher.publish(message, `${SNSPublisher.baseSnsUrl}-${ctx.env}`, ctx);
  }

  static async publishStartCostCentersImport(
    ctx: IContext,
    { fileName, bucket, orgID, eventTime }: PublishStartCostCentersImportInput,
  ) {
    const snsPublisher = SNSPublisher.getInstance();
    const message = JSON.stringify({
      key: orgID,
      action: "importCostCenters",
      fileName,
      bucket,
      eventTime,
    });
    await snsPublisher.publish(message, `${SNSPublisher.baseSnsUrl}-${ctx.env}`, ctx);
  }

  static async publishFailedCostCentersFileVerification(
    ctx: IContext,
    { fileName, bucket, orgID, eventTime }: PublishFailedCostCentersFileVerificationInput,
  ) {
    const snsPublisher = SNSPublisher.getInstance();
    const message = JSON.stringify({
      key: orgID,
      action: "importCostCentersFailed",
      fileName,
      bucket,
      eventTime,
    });
    await snsPublisher.publish(message, `${SNSPublisher.baseSnsUrl}-${ctx.env}`, ctx);
  }

  static async publishCompletedCostCentersImport(
    ctx: IContext,
    { fileName, bucket, status, orgID, eventTime }: PublishCompletedCostCentersImportInput,
  ) {
    const snsPublisher = SNSPublisher.getInstance();
    const message = JSON.stringify({
      key: orgID,
      action: "importCostCentersCompleted",
      fileName,
      bucket,
      status,
      eventTime,
    });
    await snsPublisher.publish(message, `${SNSPublisher.baseSnsUrl}-${ctx.env}`, ctx);
  }

  public async publish(message: string, topicARN: string, ctx: IContext): Promise<void> {
    if (this.snsPublisher) {
      await this.snsPublisher
        .publish({
          Message: message,
          MessageAttributes: {
            slot: {
              DataType: "String",
              StringValue: ctx.alias || "stable",
            },
          },
          TargetArn: topicARN,
        })
        .promise();
    }
  }
}
