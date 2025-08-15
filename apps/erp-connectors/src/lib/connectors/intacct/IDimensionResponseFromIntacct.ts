type anyDimension = IClass | ILocation | IProject | ICustomer | IVendor;

// Fields that are clearly specific to a single dimension, or that don't seem like they would
// be interested to us have been omitted. Required fields, like dimension ID, which are named
// in a way that is specific to dimension, can be added using a type union with the small
// dimension types below (e.g. `IDimensionFromERP & ILocation`).
type IIntacctDimension = {
  NAME: string;
  STATUS: "active" | "inactive";
};

export type ILocation = {
  LOCATIONID: string;
} & IIntacctDimension;

export type IProject = {
  PROJECTID: string;
} & IIntacctDimension;

export type IClass = {
  CLASSID: string;
} & IIntacctDimension;

export type ICustomer = {
  CUSTOMERID: string;
} & IIntacctDimension;

export type IVendor = {
  VENDORID: string;
} & IIntacctDimension;

// To use IDimensionResponseFromIntacct, you will need to supply one of the exported dimensions
// types. For instance, to get the structure for a location dimension, use the type:
// IDimensionResponseFromIntacct<ILocation>. This will return a type that has the correct required
// `location` property, and the required `LOCATIONID` property, but not properties that correspond
// to the other types.
//
// If you don't specify a type, it will just return a type that combines all the dimensions so you
// can figure out what you're dealing with at runtime.
export type IDimensionResponseFromIntacct<T extends anyDimension = anyDimension> = {
  data: T[];
  numRemaining: number;
  resultId: string;
};
