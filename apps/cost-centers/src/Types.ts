import type { ISpenderWithName } from "@core/center-sdk";
import type { IIntergrationInfo } from "@core/common";

export type ICostCenter = {
  ID: string;
  archived: boolean;
  name: string;
  externalID?: string;
  integrationInfo?: IIntergrationInfo;
  lastEventTimeStamp?: string;
  parent?: string;
  parentID?: string;
  spenders?: string[];
  spendersWithNames?: ISpenderWithName[];
};

export type IFileURI = {
  URI: string;
  fileID: string;
};

export type ICostCenterRecord = {
  ID?: string;
  archived?: boolean;
  error?: string;
  externalid?: string;
  name?: string;
  parent?: string;
  parentID?: string;
};

export type ICostCenterRecordWithError = {
  error: string;
} & ICostCenterRecord;
