import type { Expense, OrgDwollaCustomerData } from "../types";

export type ColumnProps = {
  expense: Expense;
};

export type FlagsColumnProps = ColumnProps & {
  orgDwollaCustomerData?: OrgDwollaCustomerData;
};

export type TransactionColumnProps = ColumnProps & {
  onThumbnailClick: (expenseID: string, getMapScreenshot: boolean) => void;
  thumbnailURI: string | null;
};

export type ThumbnailMap = Record<string, string | null>;
