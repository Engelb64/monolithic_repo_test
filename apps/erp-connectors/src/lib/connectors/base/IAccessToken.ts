export type IAccessToken = {
  access_token: string;
  token_type: string;
};
export type IAccessTokenQBO = {
  expires_in: number;
  refresh_token: string;
} & IAccessToken;
