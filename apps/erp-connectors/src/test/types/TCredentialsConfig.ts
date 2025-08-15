// TODO: Fix this type to be more accurate
export type TCredentialsConfig = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  cardTokens: Record<string, any>;
  orgID: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  users: Record<string, Record<string, any>>;
};
