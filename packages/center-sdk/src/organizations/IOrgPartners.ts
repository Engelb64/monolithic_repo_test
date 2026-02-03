export type IOrgPartners = {
  dwolla?: IDwollaFields;
  spotnana?: ISpotnanaFields;
};

export type IPartnerFields = {
  label: string;
  name: string;
  icon?: string;
  ssoLink?: string;
  urlPolicyiFrame?: string;
};

export type ISpotnanaFields = {
  legalEntityID: string;
  orgID: string;
  officeID?: string;
  spotnanaData?: {
    action?: string;
    emailDomains?: string[];
    emergencyContacts?: any[];
    employeeCount?: number;
    label?: string;
    legalEntityID?: string;
    linkedToExistingOrg?: boolean;
    name?: string;
    orgID?: string;
    orgName?: string;
  };
} & IPartnerFields;

export type IDwollaFields = {
  customerID: string;
  fundingSources: {
    id: string;
  }[];
  isDirectReimbursable: boolean;
  maxExpenseAmount: number;
  paymentSchedule: {
    cadence: ScheduleCadence;
    value?: number;
  };
  wasDirectPolicyEverSelected: boolean;
  isDailyScheduleAllowed?: boolean;
  isNextDayPaymentAllowed?: boolean;
} & IPartnerFields;

export enum ScheduleCadence {
  Daily = "daily",
  Bimonthly = "bimonthly",
  FirstAndFifteenth = "firstAndFifteenth",
  FifteenthAndLast = "fifteenthAndLast",
  Monthly = "monthly",
  Tomorrow = "tomorrow",
  Weekly = "weekly",
  Now = "now",
}
