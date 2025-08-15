export type TMemoFieldSettings = {
  creditMemo: {
    delimiter: string;
    fieldIDs: string[];
  };
  debitMemo: {
    delimiter: string;
    fieldIDs: string[];
  };
};

export type IAllExportSettings<TExportSettings> = {
  businessExpenses: TExportSettings;
  personalExpenses: TExportSettings;
  reimbursableExpenses: TExportSettings;
  archiveExpenses?: boolean;
  customRecordFieldSettings?: Record<string, { scriptID: string }>;
  memoFieldSettings?: TMemoFieldSettings;
};

export type IBaseExportSettings = {
  possibleExportTypes: string[];
  accountTypeFilter?: string[];
};

export type IInstanceExportSettings = {
  accountToCredit: {
    code: string;
    externalID: string;
    name: string;
  };
  exportType: string;
  accountTypeFilter?: string[];
  // Status of journal entries sent to netsuite (https://centerid.atlassian.net/browse/CV3-23241)
  approved?: boolean;
  form?: {
    ID: number | string;
  };
};

export type IExportSettings = IBaseExportSettings & IInstanceExportSettings;
