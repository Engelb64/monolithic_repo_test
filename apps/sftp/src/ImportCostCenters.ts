import { Utils, type IContext } from "@core/common";

export const CostCenters = {
  async verify({
    ctx,
    fileName,
    bucket,
    orgID,
    eventTime,
  }: {
    bucket: string;
    ctx: IContext;
    eventTime: string;
    fileName: string;
    orgID: string;
  }): Promise<unknown> {
    ctx.user.orgID = orgID;

    ctx.logger.info("SFTP verify cost centers orgID:", orgID);

    const request = Utils.getLambdaServiceRequest(
      "jobs",
      3,
      0,
      "POST",
      "/v3.0/costcenters/import",
      ctx,
    );
    request.body = { fileName, bucket, sftp: true, type: "verify", eventTime };
    const verifyCostCentersFile: unknown = await request.send();
    ctx.logger.info("Verify cost centers response: ", verifyCostCentersFile);
    return verifyCostCentersFile;
  },

  async import({
    ctx,
    fileName,
    bucket,
    orgID,
    eventTime,
  }: {
    bucket: string;
    ctx: IContext;
    eventTime: string;
    fileName: string;
    orgID: string;
  }): Promise<unknown> {
    ctx.user.orgID = orgID;
    ctx.logger.info("SFTP import cost centers orgID:", orgID);
    const request = Utils.getLambdaServiceRequest(
      "jobs",
      3,
      0,
      "POST",
      "/v3.0/costcenters/import",
      ctx,
    );
    request.body = {
      fileName,
      deactivateExistingItems: false,
      bucket,
      sftp: true,
      type: "importCostCenters",
      eventTime,
    };
    const importCostCentersResponse: unknown = await request.send();
    ctx.logger.info("Import cost centers response: ", importCostCentersResponse);
    return importCostCentersResponse;
  },
};
