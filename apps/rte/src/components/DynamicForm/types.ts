export type Entity = Record<string, unknown>;

export type Tooltip = {
  option: Record<string, unknown>;
  title: string;
};

export type Field = {
  isEnabled: boolean;
  isRequired: boolean;
  isVisible: boolean;
  name: string;
  property: string;
  readOnly: boolean;
  uiType: string;
  ID?: string;
  decorator?: string;
  defaultValue?: string | { ID: string; name: string };
  options?: Record<string, unknown>;
  tooltip?: Tooltip;
  validationRules?: unknown[];
  values?: { ID: string; name: string; childNode?: Field }[];
};

export type FieldProps = {
  entity: Entity;
  field: Field;
};
