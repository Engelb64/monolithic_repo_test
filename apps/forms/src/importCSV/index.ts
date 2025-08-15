import ImportExpenseTypes from "./ImportExpenseTypes";
import ImportListItems from "./ImportListItems";
import type {
  ExportListItemsInput,
  ExportListItemsResult,
  ImportCSV,
  ImportListItemsInput,
  ImportListItemsResult,
  VerifyImportFileInput,
} from "./Types";

export class ImportProvider implements ImportCSV {
  private readonly import: ImportCSV;

  constructor(isExpenseTypeImport: boolean) {
    this.import = isExpenseTypeImport ? new ImportExpenseTypes() : new ImportListItems();
  }

  async importItems(input: ImportListItemsInput): Promise<ImportListItemsResult> {
    return await this.import.importItems(input);
  }

  async verifyFile(input: VerifyImportFileInput): Promise<void> {
    return await this.import.verifyFile(input);
  }

  async exportItems(input: ExportListItemsInput): Promise<ExportListItemsResult> {
    return await this.import.exportItems(input);
  }
}
