// TODO?: These can probably be imported from cloud-libs
export type Expense = Record<string, unknown>;

type CalculatedProperty = {
  property?: string;
  rate?: number;
  rateCurrencyCode?: string;
  value?: number;
};

/**
 * Forms and Fields Field definition with optional type information for value(s) type
 */
export type IEvaluatedExpenseFormField<T = unknown> = {
  ID: string;
  _defaultValue?: T;
  // client added properties
  _name?: string;
  _uiType?: string;
  _values?: T[];
  calculatedProperties?: CalculatedProperty[];
  data?: {
    subtitle?: string;
    title?: string;
  };
  // AWSJSON
  defaultValue?: T | string;
  definitionParams?: [string];
  expenseID?: string;
  fields?: IEvaluatedExpenseFormField[];
  isEnabled?: boolean;
  isInteractive?: boolean;
  isRequired?: boolean;
  isUserDefined?: boolean;
  isVisible?: boolean;
  name?: string;
  offset?: string;
  property?: string;
  referenceID?: string;
  totalValuesSize?: number;
  type?: string;
  uiType?: string;
  valueType?: string;
  // AWSJSON
  values?: T[] | string;
  visibilityRuleIDs?: [string];
};

/**
 * Minimum interface for Expense Form fields
 */
export type IExpenseFormFieldProps<T = unknown> = {
  field: IEvaluatedExpenseFormField<T>;
  expense?: Expense;
  isFieldUpdating?: boolean;
};

export type IReceipt = {
  URI: string;
  expires: string;
  fileID: string;
  hdResThumbURI: string;
  lowResThumbURI: string;
  medResThumbURI: string;
  type: string;
  uploadDate: string;
};
