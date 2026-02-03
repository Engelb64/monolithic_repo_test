export type GetUserApiTokenRequest = {
  orgID: string;
  userID: string;
  description?: string;
  expiresInMinutes?: number;
  metadata?: Record<string, string>;
};
