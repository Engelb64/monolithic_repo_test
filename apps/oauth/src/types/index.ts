import { type AuthenticationResultType } from "aws-sdk/clients/cognitoidentityserviceprovider";

export type AllowedDomains = {
  domain: string;
  isVerified: boolean;
};

export enum LoginOptions {
  emailandpassword = "emailandpassword",
  sso = "sso",
}

export type ILoginSettingsAllowedDomain = {
  domain: string;
  isVerified: boolean;
};

export type ILoginSettings = {
  ID: string;
  allowedDomains: ILoginSettingsAllowedDomain[];
  identityProvider: string;
  identityProviderSSOUrl: string;
  issuer: string;
  loginOption: LoginOptions;
  publicCertificate: string;
  _id?: any;
};

export type ILoginSettingsUpsertRequest = {
  allowedDomains: string;
  identityProvider: string;
  identityProviderSSOUrl: string;
  issuer: string;
  loginOption: LoginOptions;
  publicCertificate: string;
};

export type IAuthChallenge = {
  ID: string;
  email: string;
  expiryDate: Date;
  secretLoginCode: string;
};

export type IUsedSSOAssertion = {
  ID: string;
  assertionId: string;
  usedDate: Date;
};

export type TCognitoToken = {
  access_token: AuthenticationResultType["AccessToken"];
  expires_in: AuthenticationResultType["ExpiresIn"];
  refresh_token: AuthenticationResultType["RefreshToken"];
  token_type: AuthenticationResultType["TokenType"];
};
