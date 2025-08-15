export type PublishStartCustomListImportInput = {
  bucket: string;
  eventTime: string;
  fieldID: string;
  fileName: string;
  importListItemsWithVisibilityRules: boolean;
  orgID: string;
  deactivateExistingItems?: boolean;
};

export type PublishFailedCustomListImportInput = {
  bucket: string;
  eventTime: string;
  fileName: string;
  orgID: string;
  deactivateExistingItems?: boolean;
  importListItemsWithVisibilityRules?: boolean;
};

export type PublishCompletedCustomListImportInput = {
  bucket: string;
  eventTime: string;
  fileName: string;
  orgID: string;
  deactivateExistingItems?: boolean;
};

export type PublishStartUsersImportInput = {
  bucket: string;
  eventTime: string;
  fileName: string;
  orgID: string;
  removeErrorFile?: boolean;
};

export type PublishFailedUsersFileVerificationInput = {
  bucket: string;
  eventTime: string;
  fileName: string;
  orgID: string;
};

export type PublishCompletedUsersImportInput = {
  bucket: string;
  eventTime: string;
  fileName: string;
  orgID: string;
  status: string;
  cardResponse?: boolean;
};

export type PublishStartImportMappingRulesInput = {
  bucket: string;
  eventTime: string;
  fileName: string;
  orgID: string;
  ruleID: string;
  deactivateExistingItems?: boolean;
  removeErrorFile?: boolean;
};

export type PublishFailedMappingRulesFileVerificationInput = {
  bucket: string;
  eventTime: string;
  fileName: string;
  orgID: string;
  ruleID: string;
};

export type PublishCompletedImportMappingRulesInput = {
  bucket: string;
  eventTime: string;
  fileName: string;
  orgID: string;
  ruleID: string;
  status: string;
};

export type PublishStartCostCentersImportInput = {
  bucket: string;
  eventTime: string;
  fileName: string;
  orgID: string;
};

export type PublishFailedCostCentersFileVerificationInput = {
  bucket: string;
  eventTime: string;
  fileName: string;
  orgID: string;
};

export type PublishCompletedCostCentersImportInput = {
  bucket: string;
  eventTime: string;
  fileName: string;
  orgID: string;
  status: string;
};
