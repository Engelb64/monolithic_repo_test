export type Field = {
  name: string;
  options: Record<string, unknown>;
  property:
    | "firstName"
    | "lastName"
    | "billing.address"
    | "emailAddress"
    | "defaultApprover"
    | "defaultCostCenter";
  validationRules: unknown[];
  defaultValue?: string | { ID: string; name: string };
  isEnabled?: boolean;
  isRequired?: boolean;
  readOnly?: boolean;
  values?: { ID: string; name: string }[];
};
