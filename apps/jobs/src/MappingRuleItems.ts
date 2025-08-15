import { Utils, type IContext } from "@core/common";

type VerifyMappingRuleItemsFileInput = {
  fileName: string;
  ruleID: string;
  bucket?: string;
};

type ImportMappingRuleItemsInput = {
  fileName: string;
  ruleID: string;
  bucket?: string;
  deactivateExistingItems?: boolean;
};

export class MappingRules {
  static async verifyMappingRuleItemsFile(
    ctx: IContext,
    { fileName, ruleID, bucket }: VerifyMappingRuleItemsFileInput,
  ): Promise<any> {
    const request: any = Utils.getLambdaServiceRequest(
      "policies",
      3,
      0,
      "GET",
      "/v3.0/rules/{ruleID}/items/verifyfile",
      ctx as IContext,
    );
    request.options = { httpOptions: { timeout: 300000 } };
    request.queryParams = { filename: fileName, bucket };
    request.pathParams = { ruleID };
    const verifyMappingResponse = await request.send();
    ctx.logger.verbose("Verify mapping rules response: ", { verifyMappingResponse });
    return verifyMappingResponse;
  }

  static async importMappingRuleItems(
    ctx: IContext,
    { fileName, ruleID, deactivateExistingItems, bucket }: ImportMappingRuleItemsInput,
  ): Promise<any> {
    const request: any = Utils.getLambdaServiceRequest(
      "policies",
      3,
      0,
      "PUT",
      "/v3.0/rules/{ruleID}/items/import",
      ctx as IContext,
    );
    request.options = { httpOptions: { timeout: 300000 } };
    request.pathParams = { ruleID };
    request.body = { fileName, deactivateExistingItems, bucket };
    const importResponse = await request.send();
    ctx.logger.verbose("Import mapping rules response: ", { importResponse });
    return importResponse;
  }

  static async exportRuleItems(ctx: IContext, ruleID: string): Promise<any> {
    const request: any = Utils.getLambdaServiceRequest(
      "policies",
      3,
      0,
      "GET",
      "/v3.0/rules/{ruleID}/export",
      ctx as IContext,
    );
    request.pathParams = { ruleID };
    request.options = { httpOptions: { timeout: 300000 } };
    const response = await request.send();
    ctx.logger.verbose("Export mapping rule items response: ", { response });
    return response;
  }
}
