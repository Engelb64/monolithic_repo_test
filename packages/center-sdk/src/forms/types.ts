import type { RoleCode } from "@core/common";

import type { IListItemInput, IListItemsFilter, ISearchListItemParams } from "./IField";

export type EvaluateFormInput = {
  expenseBody?: unknown;
  expenseID?: string;
  prioritizeRole?: null | RoleCode;
  sections?: boolean;
  skipValues?: boolean;
};

export type GetListItemByIDInput = {
  fieldID: string;
  listItemID: string;
  showDeleted?: boolean;
};

export type GetListItemsByFieldIDInput = {
  fieldID: string;
  filters?: IListItemsFilter;
  orgID?: string;
};

export type GetExpenseFieldsInput = {
  filter?: string;
  insertBusinessPurposeItemsForUserID?: string;
  insertListItems?: boolean;
  orgID?: string;
  returnUpdatedVisibilityRuleFields?: boolean;
  showCenterManagedFields?: boolean;
  showDeleted?: boolean;
  sort?: string;
};

export type SearchListItemsInput = {
  searchParams: ISearchListItemParams[];
  ignoreCase?: boolean;
  orgID?: string;
  showDeleted?: boolean;
};

export type ListItemsInput = {
  fieldID: string;
  values: Partial<IListItemInput>[];
  orgID?: string;
};

export type UpdateListItemInput = {
  body: unknown;
  fieldID: string;
  listItemID: string;
  orgID?: string;
};

export type GetListItemsListByFieldIDInput = {
  body: unknown;
  fieldID: string;
  orgID?: string;
};

export type DeleteListItemInput = {
  fieldID: string;
  listItemID: string;
  orgID?: string;
};

export type ReactiveListItemsInput = {
  fieldID: string;
  isDeleted: boolean;
  listItemIDs: string[];
  orgID?: string;
};

export type UpdateFieldInput = {
  fieldID: string;
  updates: unknown;
  orgID?: string;
};

export type CreateFieldInput = {
  body: unknown;
  orgID?: string;
  standardFieldsSync?: boolean;
};

export type AddOrReplaceFieldVisibilityRuleInput = {
  body: unknown;
  fieldID: string;
  orgID?: string;
};

export type DeleteFieldVisibilityRuleInput = {
  fieldID: string;
  listItemID: string;
  ruleID: string;
};

export type UpdateActionInput = {
  actionID: string;
  body: unknown;
  orgID?: string;
};

export type RunActionInput = {
  actionID: string;
  body: unknown;
  orgID?: string;
};
