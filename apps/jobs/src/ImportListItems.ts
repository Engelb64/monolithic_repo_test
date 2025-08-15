import { Utils, type IContext } from "@core/common";

type VerifyListItemsFileInput = {
  fileName: string;
  bucket?: string;
  expenseTypesImport?: boolean;
};

type ImportListItemsInput = {
  fieldID: string;
  fileName: string;
  bucket?: string;
  deactivateExistingItems?: boolean;
  deactivateVisibilityRules?: boolean;
  expenseTypesImport?: boolean;
  importListItemsWithVisibilityRules?: boolean;
};

export class ListItems {
  static async verifyListItemsFile(
    ctx: IContext,
    { fileName, bucket, expenseTypesImport = false }: VerifyListItemsFileInput,
  ): Promise<any> {
    const request: any = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "GET",
      "/v3.0/fields/values/verifyfile",
      ctx as IContext,
    );
    request.options = { httpOptions: { timeout: 300000 } };
    request.queryParams = { filename: fileName, bucket, expensetypesimport: expenseTypesImport };
    const verifyListItems = await request.send();
    ctx.logger.verbose("Verify list items response: ", { verifyListItems });
    return verifyListItems;
  }

  static async importListItems(
    ctx: IContext,
    {
      fileName,
      fieldID,
      deactivateExistingItems,
      bucket,
      expenseTypesImport = false,
      importListItemsWithVisibilityRules = false,
      deactivateVisibilityRules,
    }: ImportListItemsInput,
  ): Promise<any> {
    const request: any = Utils.getLambdaServiceRequest(
      "forms",
      3,
      0,
      "PUT",
      "/v3.0/fields/{fieldID}/values/importlistitems",
      ctx as IContext,
    );
    request.options = { httpOptions: { timeout: 600000 } };
    request.pathParams = { fieldID };
    request.body = {
      fileName,
      deactivateExistingItems,
      bucket,
      expenseTypesImport,
      importListItemsWithVisibilityRules,
      deactivateVisibilityRules,
    };
    const importResponse = await request.send();
    ctx.logger.verbose("Import list items response: ", { importResponse });
    return importResponse;
  }
}
