import { Utils, type IContext } from "@core/common";

export const UsersImport = {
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

    ctx.logger.info("SFTP verify users orgID:", orgID);

    const request = Utils.getLambdaServiceRequest("jobs", 3, 0, "POST", "/v3.0/users/import", ctx);
    request.body = {
      fileName,
      bucket,
      type: "verify",
      sftp: true,
      eventTime,
      deactivateExistingItems: false,
    };
    const verifyListItems: unknown = await request.send();
    return verifyListItems;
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

    ctx.logger.info("SFTP import users orgID:", orgID);

    const request = Utils.getLambdaServiceRequest("jobs", 3, 0, "POST", "/v3.0/users/import", ctx);

    request.body = {
      fileName,
      bucket,
      type: "importUsers",
      sftp: true,
      deactivateExistingItems: false,
      eventTime,
    };
    const importResponse: unknown = await request.send();
    return importResponse;
  },
};
