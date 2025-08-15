// We should not (but currently do) have ERP specific properties in this object.
// We should refactor or rename them to correct this in the future, and we certainly
// should NOT add anymore ERP specific properties to this list.
export type IERPCustomDimension = {
  // a unique filed identifier (e.g. internal ID) for the field
  key: string;
  name: string;
  type: string;
  // TODO: Remove properties below, only used by NetSuite V1
  internalID?: string | number;
  // provides any etxra required information for getting source data
  meta?: any;
  scriptID?: string | number;
  syncInternalID?: string | number;
};
