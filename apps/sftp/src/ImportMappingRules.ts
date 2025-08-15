import { Utils, type IContext } from "@core/common";

export const ImportMappingRules = {
  async verify({
    ctx,
    fileName,
    bucket,
    orgID,
    ruleID,
    eventTime,
    deactivateExistingItems = false,
  }: {
    bucket: string;

    ctx: IContext;
    deactivateExistingItems: boolean;
    eventTime: string;
    fileName: string;

    orgID: string;
    ruleID: string;
  }): Promise<unknown> {
    ctx.user.orgID = orgID;

    ctx.logger.info(
      `SFTP verify mapping rules with deactivateExistingItems ${deactivateExistingItems} orgID:`,
      orgID,
    );

    const request = Utils.getLambdaServiceRequest(
      "jobs",
      3,
      0,
      "POST",
      "/v3.0/policies/import",
      ctx,
    );
    request.body = {
      fileName,
      bucket,
      type: "verify",
      sftp: true,
      ruleID,
      eventTime,
      deactivateExistingItems,
    };
    const res: unknown = await request.send();
    return res;
  },

  async import({
    ctx,
    fileName,
    bucket,
    orgID,
    ruleID,
    eventTime,
    deactivateExistingItems = false,
  }: {
    bucket: string;
    ctx: IContext;
    deactivateExistingItems: boolean;
    eventTime: string;
    fileName: string;
    orgID: string;
    ruleID: string;
  }): Promise<unknown> {
    ctx.user.orgID = orgID;

    ctx.logger.info(
      `SFTP import mapping rules with deactivateExistingItems ${deactivateExistingItems} orgID:`,
      orgID,
    );

    const request = Utils.getLambdaServiceRequest(
      "jobs",
      3,
      0,
      "POST",
      "/v3.0/policies/import",
      ctx,
    );
    request.body = {
      fileName,
      bucket,
      type: "importMappingRules",
      sftp: true,
      ruleID,
      eventTime,
      deactivateExistingItems,
    };

    const importResponse: unknown = await request.send();
    return importResponse;
  },
};
