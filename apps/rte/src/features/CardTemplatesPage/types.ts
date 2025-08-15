export type MenuItem = {
  actionLabel: string;
  "data-testid": string;
  onClick: () => void;
};

export type Action =
  | "removeAsDefault"
  | "setAsDefault"
  | "duplicateTemplate"
  | "editTemplate"
  | "deleteTemplate";
