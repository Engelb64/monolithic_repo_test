import type { NotificationRecipient } from "../notifications";

export type IUserFilter = {
  archived?: boolean;
  limit?: number | string;
  offset?: string;
  onlyCount?: boolean;
  order?: string;
  sortBy?: string;
};

export enum SortStatuses {
  Error = 1,
  Closed = 2,
  Issued = 3,
  LostCardNotCaptured = 4,
  Lost = 5,
  StolenCardNotCaptured = 6,
  Stolen = 7,
  FraudBlocked = 8,
  Inactive = 9,
  Reissued = 10,
  IssuedInactive = 11,
  Open = 12,
}

export type IUserWelcomeEmail = {
  user: NotificationRecipient & {
    emailStatus: string;
  };
};

export type TImportUsersResponse = {
  cardsData: Record<string, unknown>;
  costCentersObject: Record<string, string[]>;
  criticalErrRawCount: number;
  downloadURI: string | null;
  hasError: boolean;
  rowCount: number;
  totalRows: number;
  updateTmcUsers: [];
  welcomeEmailsUsersList: IUserWelcomeEmail[];
};
