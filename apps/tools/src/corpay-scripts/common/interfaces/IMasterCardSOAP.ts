type Date = string;

export type IGetMasterCardInput = {
  /** accountCode(maxLength,pattern) */
  accountCode: string;
  /** cardIdentifier(maxLength,pattern) */
  cardIdentifier: string;
  /** cardIdentifierType(c,e,C,E,t,T) */
  cardIdentifierType: "c" | "e" | "C" | "E" | "t" | "T";
  /** customerId(maxLength,pattern) */
  customerId: string;
  /** discretionaryData(maxLength) */
  discretionaryData?: string;
  /** pciFlag(maxLength) */
  maskCardFlag?: boolean;
  /** trackingNumber(maxLength) */
  trackingNumber?: string;
};

export type IGetMasterCardOutput = {
  amountLimits: IAmountLimits;
  cardDetails: {
    accountCode: string;
    cardBlockReasonCode: string;
    cardBlockReasonDesc: string;
    cardExpiration: Date;
    cardFirstName: string;
    cardLastName: string;
    cardStatus: string;
    cardToken: string;
    customerId: string;
    discretionaryData: string;
    driverLicenseNumber: string;
    driverLicenseState: string;
    employeeNumber: string;
    mailingDetails: {
      mailAddress1: string;
      mailAddress2: string;
      mailAttentionTo: string;
      mailCity: string;
      mailCountry: string;
      mailMethod: string;
      mailName: string;
      mailState: string;
      mailZip: string;
      mailingParams?: [];
    };
    miscellaneous1: string;
    miscellaneous2: string;
    profileDescription: string;
    profileFlag: string;
    profileValue: string;
    registrationExpiration: Date;
    trackingNumber: string;
    tripNumber: string;
    vehicleDescription: string;
    vehicleLicensePlateNumber: string;
    vehicleNumber: string;

    vehicleVINNumber: string;
  };
  /** cardNumber(maxLength,pattern) */
  cardNumber: string;
};

export type IUpdateMasterCardInput = {
  cardDetails: {
    accountCode: string;
    customerId: string;
    alertServiceFlag?: boolean;
    cardFirstName?: string;
    cardLastName?: string;
    cardStatus?: string;
    cardholderEmail?: string;
    driverLicenseNumber?: string;
    driverLicenseState?: string;
    employeeNumber?: string;
    mailingDetails?: {
      mailAddress1: string;
      mailAddress2: string;
      mailAttentionTo: string;
      mailCity: string;
      mailCountry: string;
      mailState: string;
      mailZip: string;
      mailMethod?: string;
      mailName?: string;
      mailingParams?: [];
    };
    miscellaneous1?: string;
    miscellaneous2?: string;
    miscellaneous3?: string;
    mobilePhoneNumber?: string;
    profileDescription?: string;
    profileFlag?: string;
    profileValue?: string;
    registrationExpiration?: Date;
    tripNumber?: string;
    vehicleLicensePlateNumber?: string;
    vehicleNumber?: string;
    vehicleTankCapacity?: string;

    vehicleVINNumber?: string;
  };
  /** cardIdentifier(maxLength,pattern) */
  cardIdentifier: string;
  /** cardIdentifierType(c,e,C,E,t,T) */
  cardIdentifierType: "c" | "e" | "C" | "E" | "t" | "T";
  /** pciFlag(maxLength) */
  maskCard: boolean;
};

export type IUpdateMasterCardOutput = {
  response: IResponse;
};

export type IAmountLimits = {
  cycleAmountLimit: string;
  cycleAmountLimitAvailable: string;
  cycleAmountLimitHold: string;
  cycleAmountLimitUsed: string;
  cycleTxnLimit: string;
  cycleTxnLimitAvailable: string;
  cycleTxnLimitHold: string;
  cycleTxnLimitUsed: string;
  dailyAmountLimit: string;
  dailyAmountLimitAvailable: string;
  dailyAmountLimitHold: string;
  dailyAmountLimitUsed: string;
  dailyTxnLimit: string;
  dailyTxnLimitAvailable: string;
  dailyTxnLimitHold: string;
  dailyTxnLimitUsed: string;
};

export type IResponse = {
  accountCode: string;
  cardNumber: string;
  cardToken: string;
  custId: string;
  employeeNumber: string;
  status: string;
  errorCode?: string;
  errorMessage?: string;
};
