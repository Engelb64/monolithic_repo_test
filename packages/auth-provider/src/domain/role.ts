export type Role = {
  ID: string;
  key: string;
};

export const KNOWN_ROLES = {
  ReadOnly: "ReadOnly",
} as const;
