import { Utils, type IContext } from "@core/common";

export const CustomListItems = {
  async verifyListItemsFile({
    bucket,
    ctx,
    eventTime,
    fileName,
    fieldID,
    orgID,
    deactivateExistingItems = false,
  }: {
    bucket: string;
    ctx: IContext;
    deactivateExistingItems: boolean;
    eventTime: string;
    fieldID: string;
    fileName: string;
    orgID: string;
  }): Promise<unknown> {
    ctx.user.orgID = orgID;

    ctx.logger.info(
      `SFTP verify list items with deactivateExistingItems ${deactivateExistingItems} for orgID: ${orgID}`,
    );

    const request = Utils.getLambdaServiceRequest(
      "jobs",
      3,
      0,
      "POST",
      "/v3.0/forms/values/import",
      ctx,
    );
    request.body = {
      fileName,
      fieldID,
      bucket,
      sftp: true,
      type: "verify",
      eventTime,
      deactivateExistingItems,
    };
    const verifyListItems: unknown = await request.send();
    return verifyListItems;
  },

  async importListItems({
    ctx,
    fileName,
    fieldID,
    orgID,
    bucket,
    eventTime,
    importListItemsWithVisibilityRules = false,
    deactivateExistingItems = false,
  }: {
    bucket: string;
    ctx: IContext;
    deactivateExistingItems: boolean;
    eventTime: string;
    fieldID: string;
    fileName: string;
    importListItemsWithVisibilityRules: boolean;
    orgID: string;
  }): Promise<unknown> {
    ctx.user.orgID = orgID;

    ctx.logger.info(
      `SFTP import list items with deactivateExistingItems ${deactivateExistingItems} for orgID: ${orgID}`,
    );

    const request = Utils.getLambdaServiceRequest(
      "jobs",
      3,
      0,
      "POST",
      "/v3.0/forms/values/import",
      ctx,
    );

    request.body = {
      fileName,
      deactivateExistingItems,
      fieldID,
      type: "import",
      sftp: true,
      bucket,
      eventTime,
      importListItemsWithVisibilityRules,
    };
    const importResponse: unknown = await request.send();
    return importResponse;
  },
};
