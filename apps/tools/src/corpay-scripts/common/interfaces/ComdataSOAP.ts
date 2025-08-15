//-- FleetCreditWS0200/FleetCreditWS0200 --

/*
 * Type Definitions
 */
type Int = number;
type Date = string;
type Double = number;
export type MaskCardFlag = "Y" | "N";
export type CardIdentifierType = "C" | "E" | "T"; // C = Card Number, E = Employee Number, T = Card Token
export type CardStatus = "A" | "B" | "C" | "F" | "L" | "S"; // A = active; B = blocked; C = clear; F = fraud; L = lost; S = stolen
export type SortOption = "T" | "C"; // C = sort by card number; T = sort by token; default is C
export type TransactionStatus = "All" | "Authorized" | "Posted" | "Declined" | "Credit";
export type TransactionDateType = "Transaction" | "Posted";
export type DateTime = { date: string; time: string };

/*
 * Shared Interfaces
 */
export type IPagedOutput = {
  pageCount: number;
  pageNbr: number;
  recordCount: number;
  responseCode: string;
  responseDescription: string;
};

export type IBusinessException = {
  message: string;
  messageCode: string;
};

export type IFault = {
  faultcode: string;
  faultstring: string;
};

/*
 * CustIdListing Interfaces
 */
export type ICustIdListingInput = {
  accountCodes?: IAccountCodes;
  customerIds?: ICustomerIds;
  maxRows?: number;
  pageNbr?: number;
};

export type ICustIdListingOutput = {
  pageCount: number;
  pageNbr: number;
  recordCount: number;
  records: ICustIdListingRecords;
  responseCode: string;
  responseDescription: string;
};
export type ICustIdListingRecords = {
  CustIdListingRecords?: ICustIdListingRecord[] | null;
};
export type ICustIdListingRecord = {
  accountCode: string;
  customerId: string;
  customerIdAddress1: string;
  customerIdAddress2: string;
  customerIdCardExpirationDate: string;
  customerIdCardType: string;
  customerIdCity: string;
  customerIdCountry: string;
  customerIdName: string;
  customerIdState: string;
  customerIdStatus: string;
  customerIdZip: string;
};

/*
 * Customer Profile Listing Interfaces
 */
export type ICustomerProfileListingInput = {
  customerId: string;
  maxRows: number;
  pageNbr: number;
};

export type ICustomerProfileListingOutput = {
  records: ICustomerProfileListingRecord;
} & IPagedOutput;

export type ICustomerProfileListingRecord = {
  profileID: string;
  profileIDDescription: string;
};

/*
 * MasterCard Intraday Interfaces
 */
export type IIntradayV02Input = {
  detailType?: string;
  maskCardFlag?: MaskCardFlag;
  maxRows?: number;
  pageNbr?: number;
  startDate?: string;
  startTime?: string;
};

export type IIntradayV02Output = {
  records: {
    IDTransactionRecordV02: IIDTransactionRecordV02[];
  };
} & IPagedOutput;

/*
 * RAW Translation
 */
export type IInquireCardV02Input = {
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
  maskCardFlag?: string;
  /** trackingNumber(maxLength) */
  trackingNumber?: string;
};

export type IInquireCardV02Output = {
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
  };
};

export type ICardDetails = {
  accountCode: string;
  customerId: string;
  cardExpiration?: Date;
  cardFirstName?: string;
  cardLastName?: string;
  cardStatus?: string;
  discretionaryData?: string;
  driverLicenseNumber?: string;
  driverLicenseState?: string;
  employeeNumber?: string;
  miscellaneous1?: string;
  miscellaneous2?: string;
  profileDescription?: string;
  profileFlag?: string;
  profileValue?: string;
  registrationExpiration?: Date;
  trackingNumber?: string;
  tripNumber?: string;
  vehicleDescription?: string;
  vehicleLicensePlateNumber?: string;
  vehicleNumber?: string;
  vehicleVINNumber?: string;
};

export type IUpdateCardV02Input = {
  cardDetails: ICardDetails;
  /** cardIdentifier(maxLength,pattern) */
  cardIdentifier: string;
  /** cardIdentifierType(c,e,C,E,t,T) */
  cardIdentifierType: "c" | "e" | "C" | "E" | "t" | "T";
  /** pciFlag(maxLength) */
  maskCardFlag: string;
  mailingDetails?: {
    mailAddress1: string;
    mailAddress2?: string;
    mailAttentionTo?: string;
    mailCity?: string;
    mailCountry?: string;
    mailMethod?: string;
    mailName?: string;
    mailState?: string;
    mailZip?: string;
  };
};

export type IUpdateCardV02Output = {
  response: IResponse;
};

export type IAddCardV03Input = {
  cardDetails: {
    accountCode: string;
    cardFirstName: string;
    cardLastName: string;
    cardStatus: string;
    customerId: string;
    employeeNumber: string;
    profileValue: string;
    cardBlockReasonCode?: string;
    cardBlockReasonDesc?: string;
    cardExpiration?: Date;
    cardGroupId?: string;
    cardToken?: string;
    discretionaryData?: string;
    driverLicenseNumber?: string;
    driverLicenseState?: string;
    miscellaneous1?: string;
    miscellaneous2?: string;
    profileDescription?: string;
    profileFlag?: string;
    registrationExpiration?: Date;
    trackingNumber?: string;
    tripNumber?: string;
    vehicleDescription?: string;
    vehicleLicensePlateNumber?: string;
    vehicleNumber?: string;
    vehicleVINNumber?: string;
  };
  /** xsd:boolean(undefined) */
  maskCard: boolean;
  /** xsd:boolean(undefined) */
  securityCode: boolean;
  mailingDetails?: {
    mailAddress1: string;
    mailAddress2: string;
    mailAttentionTo: string;
    mailCity: string;
    mailCountry: string;
    mailName: string;
    mailState: string;
    mailZip: string;
    mailMethod?: string;
  };
  profileLimits?: IProfileLimits;
};

export type IAddCardV03Output = {
  amountLimits: IAmountLimits;
  cardDetails: {
    accountCode: string;
    cardBlockReasonCode: string;
    cardBlockReasonDesc: string;
    cardExpiration: Date;
    cardFirstName: string;
    cardGroupId: string;
    cardLastName: string;
    cardStatus: string;
    cardToken: string;
    customerId: string;
    discretionaryData: string;
    driverLicenseNumber: string;
    driverLicenseState: string;
    employeeNumber: string;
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
  /** cardSecurityCode(maxLength,minLength,pattern) */
  cardSecurityCode: string;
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
  };
};

export type IInquireCustomerProfileLimitsInput = {
  requestUtil: {
    accountCode: string;
    customerId: string;
    productCode: number;
    profileID: string;
    discretionaryData?: string;
    trackingNumber?: string;
  };
};

export type IInquireCustomerProfileLimitsOutput = {
  profileLimits: IProfileLimits;
  /** responseCode(maxLength) */
  responseCode: string;
  /** responseText(maxLength) */
  responseDescription: string;
  responseUtil: {
    accountCode: string;
    customerId: string;
    discretionaryData: string;
    productCode: number;
    profileID: string;
    trackingNumber: string;
  };
};

export type IUpdateCustomerProfileLimitsInput = {
  profileLimits: IProfileLimits;
  requestUtil: {
    accountCode: string;
    customerId: string;
    discretionaryData?: string;
    productCode?: number;
    profileID?: string;
    trackingNumber?: string;
  };
};

export type IUpdateCustomerProfileLimitsOutput = {
  /** responseCode(maxLength) */
  responseCode: string;
  /** responseText(maxLength) */
  responseDescription: string;
  responseUtil: {
    accountCode: string;
    customerId: string;
    discretionaryData: string;
    productCode: string;
    profileID: string;
    trackingNumber: string;
  };
};

export type IInquireCardSecurityCodeInput = {
  /** accountCode(maxLength,pattern) */
  accountCode: string;
  /** cardExpiration(undefined) */
  cardExpirationDate: Date;
  /** customerId(maxLength,pattern) */
  customerId: string;
  /** discretionaryData(maxLength) */
  discretionaryData: string;
  /** empNumCardNumFlag(c,e,C,E) */
  empNumCardNumFlag: "c" | "e" | "C" | "E";
  /** empNumCardNumValue(maxLength,pattern) */
  empNumCardNumValue: string;
  /** pciFlag(maxLength) */
  maskCardFlag: string;
  /** trackingNumber(maxLength) */
  trackingNumber: string;
};

export type IInquireCardSecurityCodeOutput = {
  /** accountCode(maxLength,pattern) */
  accountCode: string;
  /** cardNumber(maxLength,pattern) */
  cardNumber: string;
  /** cardSecurityCode(maxLength,minLength,pattern) */
  cardSecurityCode: string;
  /** customerId(maxLength,pattern) */
  customerId: string;
  /** discretionaryData(maxLength) */
  discretionaryData: string;
  /** employeeNumber(maxLength,pattern) */
  employeeNumber: string;
  /** trackingNumber(maxLength) */
  trackingNumber: string;
};

export type IInquireCardProfileLimitsInput = {
  cardProfileLimitRequestUtil: ICardProfileLimitRequestUtil;
  /** empNumCardNumFlag(c,e,C,E) */
  empNumCardNumFlag: "c" | "e" | "C" | "E";
  /** empNumCardNumValue(maxLength,pattern) */
  empNumCardNumValue: string;
};

export type IInquireCardProfileLimitsOutput = {
  profileLimits: IProfileLimits;
  /** responseCode(maxLength) */
  responseCode: string;
  /** responseText(maxLength) */
  responseDescription: string;
  responseUtil: {
    accountCode: string;
    customerId: string;
    discretionaryData: string;
    productCode: number;
    trackingNumber: string;
  };
};

export type IUpdateCardProfileLimitsInput = {
  /** empNumCardNumFlag(c,e,C,E) */
  empNumCardNumFlag: "c" | "e" | "C" | "E";
  /** empNumCardNumValue(maxLength,pattern) */
  empNumCardNumValue: string;
  profileLimits: IProfileLimits;
  requestUtil: {
    accountCode: string;
    customerId: string;
    productCode: Int;
    discretionaryData?: string;
    trackingNumber?: string;
  };
};

export type IUpdateCardProfileLimitsOutput = {
  /** responseCode(maxLength) */
  responseCode: string;
  /** responseText(maxLength) */
  responseDescription: string;
  responseUtil: {
    accountCode: string;
    customerId: string;
    discretionaryData: string;
    productCode: "totalDigits";
    trackingNumber: string;
  };
};

export type IRealTimeTransactionHistoryCriteria = {
  accountCode: string;
  selectionDateType: "" | "Transaction" | "Posted";
  sortByDateType: "" | "Transaction" | "Posted";
  startDate: string;
  cardNumber?: string;
  cardToken?: string;
  customerIds?: string[];
  employeeFirstName?: string;
  employeeLastName?: string;
  employeeVehicleNumber?: string;
  endDate?: string;
  endTime?: string;
  startTime?: string;
  transactionStatuses?: ITransactionStatuses;
};
export type IRealTimeTransactionHistoryV03Input = {
  criteria: {
    accountCode: string;
    selectionDateType: "" | "Transaction" | "Posted";
    sortByDateType: "" | "Transaction" | "Posted";
    startDate: string;
    cardNumber?: string;
    cardToken?: string;
    customerIds?: ICustomerIds;
    employeeFirstName?: string;
    employeeLastName?: string;
    employeeVehicleNumber?: string;
    endDate?: string;
    endTime?: string;
    startTime?: string;
    transactionStatuses?: ITransactionStatuses;
  };
  /** pageNumber(maxLength,pattern) */
  pageNbr?: number;
};

export type IRealTimeTransactionHistoryV03Output = {
  /** xsd:int(undefined) */
  pageCount: Int;
  /** xsd:int(undefined) */
  pageNbr: Int;
  /** xsd:int(undefined) */
  recordCount: Int;
  records: {
    RtTransactionRecordV03: IRtTransactionRecordV03[];
  };
  /** responseCode(maxLength) */
  responseCode: string;
  /** responseText(maxLength) */
  responseDescription: string;
};

export type IAvailableCreditInquiryInput = {
  accountCodes: IAccountCodes;
  /** xsd:boolean(undefined) */
  activeAccountsOnly: boolean;
};

export type IAvailableCreditInquiryOutput = {
  ArrayOfAvailableCreditInquiryRecords: IArrayOfAvailableCreditInquiryRecords;
  /** responseCode(maxLength) */
  responseCode: string;
  /** responseText(maxLength) */
  responseDescription: string;
};

export type IProprietaryIntradayInput = {
  /** pciFlag(maxLength) */
  maskCardFlag: string;
  /** maxRows(maxLength,pattern) */
  maxRows: string;
  /** pageNumber(maxLength,pattern) */
  pageNbr: string;
  /** startDate(maxLength,pattern) */
  startDate: string;
  /** startEndTime(maxLength,pattern) */
  startTime: string;
};

export type IProprietaryIntradayOutput = {
  /** xsd:int(undefined) */
  pageCount: Int;
  /** xsd:int(undefined) */
  pageNbr: Int;
  /** xsd:int(undefined) */
  recordCount: Int;
  records: {
    PIDTransactionRecord: IPIDTransactionRecord[];
  };
  /** responseCode(maxLength) */
  responseCode: string;
  /** responseText(maxLength) */
  responseDescription: string;
};

export type ICardListingV02Input = {
  acctCustidList?: IAcctCustIdList;
  maskCardFlag?: MaskCardFlag;
  maxRows?: number;
  pageNumber?: number;
  sortOption?: SortOption;
  status?: string;
};

export type ICardListingItem = {
  accountCode: string;
  addDate: Date;
  amountLimits: IAmountLimits;
  cardNumber: string;
  cardStatus: string;
  cardToken: string;
  customerId: string;
  employeeId: string;
  expirationYYMM: string;
  firstName: string;
  lastName: string;
  misc1: string;
  misc2: string;
  vehicleDesc: string;
  vehicleLicense: string;
  vehicleNumber: string;
  vin: string;
  mailAddress1?: string;
  mailAddress2?: string;
  mailAttention?: string;
  mailCity?: string;
  mailName?: string;
  mailState?: string;
  mailZipCode?: string;
};
export type ICardListingV02Output = {
  /** xsd:int(undefined) */
  pageCount: Int;
  /** xsd:int(undefined) */
  pageNbr: Int;
  /** xsd:int(undefined) */
  recordCount: Int;
  records: {
    card: ICardListingItem[];
  };
};

export type IRecycleCardLimitsInput = {
  /** accountCode(maxLength,pattern) */
  accountCode: string;
  /** cardIdentifier(maxLength,pattern) */
  cardIdentifier: string;
  /** cardIdentifierType(c,e,C,E,t,T) */
  cardIdentifierType: "c" | "e" | "C" | "E" | "t" | "T";
  /** customerId(maxLength,pattern) */
  customerId: string;
};

export type IRecycleCardLimitsOutput = {
  /** responseCode(maxLength) */
  responseCode: string;
  /** responseText(maxLength) */
  responseDescription: string;
};

export type IOneTimePurchaseOverrideInput = {
  /** accountCode(maxLength,pattern) */
  accountCode: string;
  /** cardIdentifier(maxLength,pattern) */
  cardIdentifier: string;
  /** cardIdentifierType(c,e,C,E,t,T) */
  cardIdentifierType: "c" | "e" | "C" | "E" | "t" | "T";
  /** customerId(maxLength,pattern) */
  customerId: string;
  /** oneTimePurchaseAmount(totalDigits,fractionDigits) */
  oneTimePurchaseAmount: "totalDigits" | "fractionDigits";
};

export type IOneTimePurchaseOverrideOutput = {
  /** responseCode(maxLength) */
  responseCode: string;
  /** responseText(maxLength) */
  responseDescription: string;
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
  customerId: string;
  discretionaryData: string;
  employeeNumber: string;
  responseCode: string;
  responseDescription: string;
  trackingNumber: string;
};

export const CycleType = {
  monthly: "M",
  weekly: "W",
  neverReset: "T",
} as const;

export type TCycleType = (typeof CycleType)[keyof typeof CycleType];

/**
 * The card limits as expressed when creating a new card with the Comdata API
 */
export type IProfileLimits = {
  cycleDay?: string;
  cycleDollarLimit?: string;
  cycleQuantityLimit?: number;
  cycleTransactionLimit?: number;
  cycleType?: TCycleType;
  dailyDollarLimit?: string;
  dailyQuantityLimit?: number;
  dailyTransactionLimit?: number;
  openCloseFlag?: string;
  productAvailableFlag?: string;
  transactionDollarLimit?: string;
  transactionQuantityLimit?: number;
};

export type ICardProfileLimitRequestUtil = {
  accountCode: string;
  customerId: string;
  discretionaryData?: string;
  productCode?: number;
  trackingNumber?: string;
};

export type ICustomerIds = {
  customerId: string[];
};

export type ITransactionStatuses = {
  transactionStatus: ("" | "All" | "Authorized" | "Posted" | "Declined" | "Credit")[];
};

export type IRtTransactionRecordV03 = {
  acceptLocation: string;
  acceptorId: string;
  accountCode: string;
  approvalCode: string;
  cardExpireDate: string;
  cardNumber: string;
  cardholderName: string;
  corporateCode: string;
  correctiveAction: string;
  customerId: string;
  customerName: string;
  declineCode: string;
  declineMessage: string;
  employeeNumber: string;
  idMatchNumber: string;
  latitude: string;
  longitude: string;
  mccDescription: string;
  mccGroup: string;
  mccNumber: string;
  merchantAddress: string;
  merchantCity: string;
  merchantName: string;
  merchantState: string;
  merchantZip: string;
  posEMode: string;
  posEModeDesc: string;
  postedAmount: string;
  postedDate: string;
  postedTime: string;
  preAuthAmount: string;
  promptedId: string;
  reversalFlag: string;
  transactionDate: string;
  transactionStatus: "" | "All" | "Authorized" | "Posted" | "Declined" | "Credit";
  transactionTime: string;
};

export type IAccountCodes = {
  accountCode: string[];
};

export type IAvailableCreditInquiryRecords = {
  accountBalance: string;
  accountCode: string;
  accountStatus: string;
  creditLimit: string;
  lastDepositAmount: string;
  lastDepositDate: string;
  responseCode: string;
  responseDescription: string;
};

export type IArrayOfAvailableCreditInquiryRecords = {
  AvailableCreditInquiryRecords: IAvailableCreditInquiryRecords[];
};

export type IIDTransactionRecordV02 = {
  acceptLocation: string;
  accountCode: string;
  approvalCode: string;
  cardExpireDate: string;
  cardNumber: string;
  cardToken: string;
  cardholderName: string;
  corporateCode: string;
  correctiveAction: string;
  customerId: string;
  customerName: string;
  declineCode: string;
  declineMessage: string;
  employeeNumber: string;
  idMatchNumber: string;
  mccDescription: string;
  mccGroup: string;
  mccNumber: string;
  merchantAddress: string;
  merchantCity: string;
  merchantName: string;
  merchantState: string;
  merchantZip: string;
  posEModeDesc: string;
  postedDate: string;
  postedTime: string;
  preAuthAmount: Double;
  promptedId: string;
  reversalFlag: string;
  surcharge: Double;
  transactionDate: string;
  transactionTime: string;
  transactionType: "" | "All" | "Authorized" | "Posted" | "Declined" | "Credit";
  POSFirstName?: string;
  POSLastName?: string;
  ProductDetailsRecord?: {
    ProductDetailsRecord: {
      basePricePerUnit: Double;
      creditOrDebit: string;
      grossCostPrice: Double;
      merchantDiscountAmountNet: Double;
      merchantDiscountIndicator: string;
      odometerReading: Double;
      productCode: string;
      productDescription: string;
      productPrice: Double;
      productQuantity: Double;
      productTotalCost: Double;
      productTypeCode: string;
      rebateAmountNet: Double;
      rebateIndicator: string;
      taxAmount1: Double;
      taxAmount2: Double;
      taxAmount3: Double;
      taxId1: string;
      taxId2: string;
      taxId3: string;
      taxRate1: Double;
      taxRate2: Double;
      taxRate3: Double;
      transactionIdentifier: string;
      unitOfMeasure: string;
    }[];
  };
  VINNumber?: string;
  acceptorId?: string;
  acquirerId?: string;
  merchantAddress2?: string;
  misc1?: string;
  misc2?: string;
  postedAmount?: Double;
  terminalId?: string;
  transactionFees?: Double;
  vehicleNumber?: string;
};

export type IPIDTransactionRecord = {
  accountCode: string;
  allianceLocationFlag: string;
  allianceSelectOrFocus: Double;
  automatedTransaction: string;
  billableCurrency: string;
  bulkFuelFlag: string;
  canadianTaxAmountCan: Double;
  canadianTaxAmountUS: Double;
  canadianTaxPaidFlag: string;
  cancelFlag: string;
  cardNumber: string;
  cashAdvanceAmount: Double;
  cashBillingFlag: string;
  cdnCompanyAccountCode: string;
  chargesForCashAdvance: Double;
  cheapFuelAvaliabilityFlag: string;
  conversationRate: string;
  costOfOil: Double;
  costOfReeferFuel: Double;
  costOfTractorFuel: Double;
  customerId: string;
  dateOfOriginalTransaction: string;
  declineCode: string;
  declineFlag: string;
  declineMessage: string;
  dieselNum1FuelProductGroupCode: string;
  dieselNum2FuelProductGroupCode: string;
  driverLicenseNumber: string;
  driverLicenseState: string;
  driverName: string;
  employeeNumber: string;
  expressCashBillingFlag: string;
  focusOrSelectDiscount: string;
  fuelBillingFlag: string;
  fuelOilFees: Double;
  hubometerReading: string;
  mpgForThisFillUp: Double;
  nonFundedItem: string;
  notLimitedNtwkLocationFlag: string;
  numQuartsOil: string;
  numReeferGallons: Double;
  numTractorGallons: Double;
  number1FuelCost: Double;
  number1FuelGallons: Double;
  number1FuelPPG: Double;
  oilBillingFlag: string;
  otherFuelCost: Double;
  otherFuelGallons: Double;
  otherFuelPPG: Double;
  otherFuelProductGroupCode: string;
  previousHubReading: string;
  productAmount1: Double;
  productAmount2: Double;
  productAmount3: Double;
  productGroup1BillingFlag: string;
  productGroup2BillingFlag: string;
  productGroup3BillingFlag: string;
  productGroupCode: string;
  productGroupCode2: string;
  productGroupCode3: string;
  purchaseOrderNumber: string;
  rebateIndicator: string;
  recordIdentifier: string;
  reeferFuelBillingFlag: string;
  reeferFuleProductGroupCode: string;
  reeferPricePerGallon: Double;
  serviceCenterBridgeTransaction: string;
  serviceCenterChainCode: string;
  serviceUsed: string;
  totalAmountDue: Double;
  tractorFuelBillingFlag: string;
  tractorFuelPricePerGallon: Double;
  trailerHubReading: Double;
  trailerNumber: string;
  transactionDate: string;
  transactionDay: string;
  transactionNumber: string;
  transactionNumberIndicator: string;
  transactionTime: string;
  tripNumber: string;
  truckStopCity: string;
  truckStopCode: string;
  truckStopInvoiceNumber: string;
  truckStopName: string;
  truckStopState: string;
  unitNumber: string;
  yearToDateMPG: Double;
};

export type ICustIdList = {
  customerId: string;
};

export type IAcctCustIdElement = {
  accountCode: string;
  custIdList?: ICustIdList;
};

export type IAcctCustIdList = {
  acctCustidElement: IAcctCustIdElement;
};
