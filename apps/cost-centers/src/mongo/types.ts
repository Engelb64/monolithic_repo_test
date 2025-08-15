import type { IIntergrationInfo } from "@core/common";

import type { ICostCenter } from "../Types";

export type IsCostCenterExistsInput = {
  orgID: string;
  ID?: string;
  name?: string;
  parentID?: string;
};

export type GetCostCentersInput = {
  orgID: string;
  archived?: boolean;
  costCenterIDs?: string[];
  includeIntegrationInfo?: boolean;
  includeSpenders?: boolean;
  searchString?: string;
  spenderID?: string;
};

export type GetPaginatedCostCentersInput = {
  limit: number;
  orgID: string;
  archived?: boolean;
  next?: string;
  previous?: string;
  searchString?: string;
};

export type GetCostCentersForUserInput = {
  orgID: string;
  userID: string;
  archived?: boolean;
};

export type UpdateCostCenterInput = {
  ID: string;
  data: Partial<ICostCenter>;
  orgID: string;
};

export type GetCostCentersByTmcIdsInput = {
  ids: string[];
  orgID: string;
  tmc: string;
};

export type UpdateCostCenterSpendersInput = {
  costCenterID: string;
  orgID: string;
  spenderIDs: string[];
};

export type UpdateCostCenterIntegrationInfoInput = {
  costCenterID: string;
  integrationInfo: IIntergrationInfo;
  orgID: string;
};

export type AddUserInput = {
  costCenterID: string;
  orgID: string;
  userID: string;
};

export type RemoveUserInput = {
  costCenterID: string;
  orgID: string;
  userID: string;
};

export type UpdateCostCentersForSpenderInput = {
  costCenterIDs: string[];
  isDryRun: boolean;
  orgID: string;
  userID: string;
};
