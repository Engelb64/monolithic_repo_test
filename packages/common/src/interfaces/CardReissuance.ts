export type CardReissuanceManagement = {
  "GSI1-PK": string;
  "GSI1-SK": string;
  PK: string;
  SK: string;
  createdAt: string;
  entityType: string;
  expirationDate: string;
  expirationYYMM: string;
  isActive: boolean;
  modifiedAt: string;
  orgID: string;
  programID: string;
  renewalStatus: RenewalStatus;
  shippingPreference: {
    preference: ShippingPreference;
    completedBy?: string;
    lastUpdated?: string;
  };
};

export enum RenewalStatus {
  prep = "prep", // account has started the reissuance process
  completed = "completed", // account has a new expiry
  none = "none", // account is not in the process
}

export enum ShippingPreference {
  central = "central",
  individual_verified = "individual_verified",
  individual_unverified = "individual_unverified",
}
