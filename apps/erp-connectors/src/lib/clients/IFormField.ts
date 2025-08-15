import type { IListItem } from "@core/center-sdk";

/**
 * IFormField represents a field from the Forms service. It is not intended to be an exhaustive list of
 * properties, but it should, at least, includes those that are needed for our integration.
 */
export type IFormField = {
  ID: string;
  canBeUsedOn: string[];
  createdDateTime: string;
  creatorID: string;
  isDeleted: boolean;
  isUserDefined: boolean;
  name: string;
  property: string;
  uiType: string;
  updatedDateTime: string;
  useMultiSetMap: boolean;
  connectorDimension?: string;
  connectorTypeCode?: string;

  // values is not returned to us by the forms field this way, we need to get the field values and
  // add them to IFormField ourselves.
  values?: Record<string, IListItem>;
};
