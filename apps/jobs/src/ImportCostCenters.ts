import { Utils, type IContext } from "@core/common";

type ImportCostCentersInput = {
  fileName: string;
  bucket?: string;
  deactivateExistingItems?: boolean;
};

export class CostCenters {
  static async verifyCostCentersFile(
    ctx: IContext,
    filename: string,
    bucket?: string,
  ): Promise<any> {
    const request: any = Utils.getLambdaServiceRequest(
      "costcenters",
      3,
      0,
      "GET",
      "/v3.0/verifyfile/{filename}",
      ctx as IContext,
    );
    request.options = { httpOptions: { timeout: 300000 } };
    request.pathParams = { filename };
    request.queryParams = { bucket };
    const verifyCostCentersFile = await request.send();
    ctx.logger.verbose("Verify cost centers response: ", { verifyCostCentersFile });
    return verifyCostCentersFile;
  }

  static async importCostCenters(
    ctx: IContext,
    { fileName, deactivateExistingItems, bucket }: ImportCostCentersInput,
  ): Promise<any> {
    const request: any = Utils.getLambdaServiceRequest(
      "costcenters",
      3,
      0,
      "PUT",
      "/v3.0/import",
      ctx as IContext,
    );
    request.options = { httpOptions: { timeout: 300000 } };
    const params: {
      fileName: string;
      bucket?: string;
      deactivateExistingItems?: boolean;
    } = {
      fileName,
      deactivateExistingItems,
    };
    if (bucket) {
      params.bucket = bucket;
    }
    request.body = params;
    const importCostCentersResponse = await request.send();
    ctx.logger.verbose("Import cost centers response: ", { importCostCentersResponse });
    return importCostCentersResponse;
  }
}
