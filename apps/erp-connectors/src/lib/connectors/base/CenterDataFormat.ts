import type { DimensionMeta } from "./ISourceType";

/**
 * IDimensionValue is a standardized object that represents the properties we care
 * about from an ERP dimension value.
 */
export type IDimensionValue = {
  externalID: string;
  isDeleted: boolean;
  name: string;
};

/**
 * IDimensionValues contains a array of IDimensionoValue as well as meta data used to
 * paginate over data in an ERP.
 */
export type IDimensionValues = {
  lastPage: boolean;
  // actual properties will be ERP specific
  paginationMeta: DimensionMeta;
  values: IDimensionValue[];
};
