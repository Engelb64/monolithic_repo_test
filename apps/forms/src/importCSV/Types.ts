import type { IContext } from "@core/common";

import type { IFieldRecord } from "../Types";

export type ExportListItemsInput = {
  ctx: IContext;
  fieldID: string;
  isListItemDescriptionEnabled: boolean;
  orgID: string;
  includesVisibilityRules?: boolean;
};

export type ExportListItemsResult = { headers: string[]; result: string[][] };

export type VerifyImportFileInput = {
  ctx: IContext;
  fileName: string;
  isListItemDescriptionEnabled: boolean;
  externalBucket?: string;
};

export type ImportCSV = {
  exportItems(input: ExportListItemsInput): Promise<ExportListItemsResult>;
  importItems(input: ImportListItemsInput): Promise<ImportListItemsResult>;
  verifyFile(input: VerifyImportFileInput): Promise<void>;
};

export type ImportListItemsInput = {
  ctx: IContext;
  externalBucket: string;
  field: IFieldRecord;
  fileName: string;
  includesVisibilityRules: boolean;
  isDeactivate: boolean;
  isDeactivateRules: boolean;
  isListItemDescriptionEnabled: boolean;
  orgID: string;
  shouldExtractExternalIDFromValue: boolean;
};

export type ImportListItemsResult = {
  deactivateItemsCount: number;
  totalCount: number;
  activateItemCount?: number;
  downloadURI?: string;
};

export type ListItemRecord = {
  [key: string]: string;
  listitem: string;
  // visibility rules part

  // @ts-expect-error TS2411
  conditionrule?: string;
};

export type ValidationProcessor = (
  value: string,
  columnName?: string,
  record?: ListItemRecord,
) => string | null;
