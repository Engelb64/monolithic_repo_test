import assert from "assert";

import type {
  IAllExportSettings,
  IExportSettings,
  TMemoFieldSettings,
} from "./IImportExportSettings";

export class ExportSettings {
  allExportSettings: IAllExportSettings<IExportSettings>;

  constructor(allExportSettings: IAllExportSettings<IExportSettings>) {
    assert(allExportSettings, "Missing allExportSettings.");

    for (const section of ["businessExpenses", "personalExpenses", "reimbursableExpenses"]) {
      const exportSettings = allExportSettings[section];

      const { accountToCredit, exportType, possibleExportTypes } = exportSettings;

      if (!accountToCredit)
        throw new Error(`Missing accountToCredit in exportSettings.${section}.`);
      if (!possibleExportTypes.includes(exportType))
        throw new Error(`Invalid exportType '${exportType}'.`);
    }

    //Everything checks out.
    this.allExportSettings = allExportSettings;
  }

  getExportSettings(settingType: string): IExportSettings {
    assert(settingType, "Missing settingType.");

    if (settingType === "personal") {
      return this.allExportSettings?.personalExpenses;
    } else if (settingType === "reimbursable") {
      return this.allExportSettings?.reimbursableExpenses;
    } else {
      return this.allExportSettings?.businessExpenses;
    }
  }

  getMemoFieldSettings(): TMemoFieldSettings | undefined {
    return this.allExportSettings?.memoFieldSettings;
  }

  getCustomRecordFieldSettings() {
    return this.allExportSettings?.customRecordFieldSettings;
  }
}
