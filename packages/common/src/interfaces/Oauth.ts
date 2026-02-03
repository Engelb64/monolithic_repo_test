export type AllowedDomains = {
  domain: string;
  isVerified: boolean;
};

export type LoginOptions = "emailandpassword" | "sso";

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
  _id?: string;
};
