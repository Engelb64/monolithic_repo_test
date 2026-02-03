export namespace IComdataVirtualSOAP {
  export type decimal = string;
  export type int = number;
  export type date = string;
  export type double = number;

  export type IPagedOutput = {
    /** xsd:string(undefined) */
    errorCode: string;
    /** xsd:string(undefined) */
    errorMessage: string;
    /** maxRows(maxLength) */
    pageCount: string;
    /** pageNumber(maxLength) */
    pageNumber: string;
    /** maxRows(maxLength) */
    rowCount: string;
    /** xsd:string(undefined) */
    status: string;
  };

  export type IGetVirtualCardDetailsListInput = {
    acctCustidList: IAcctCustIdList;
    maskCard: boolean;
    cardLookupParams?: IParams[];
    cardNumberList?: string;
    cardTokenList?: string;
    maxRows?: string;
    pageNumber?: string;
    sortOption?: string;
    status?: string;
  };

  export type IGetVirtualCardDetailsListOutput = {
    card: IComdataVirtualSOAP.IResponse;
  } & IPagedOutput;

  export type IResponse = {
    card: {
      accountNumber: string;
      additionalAttributes: IParams[];
      availableBalance: decimal;
      cVC2: string;
      cardBlockReasonCode: string;
      cardBlockReasonDesc: string;
      cardHolder: ICardHolder;
      cardIssueDate: string;
      cardNumber: string;
      cardStatus: string;
      cardToken: string;
      custId: string;
      dollarAmount: decimal;
      expirationMMYY: string;
      gLCode1: string;
      gLCode1Amount: decimal;
      gLCode2: string;
      gLCode2Amount: decimal;
      gLCode3: string;
      gLCode3Amount: decimal;
      gLCode4: string;
      gLCode4Amount: decimal;
      merchantCardCategory: string;
      miscCost: decimal;
      mustBeExactAmountForAuth: boolean;
      numberOfTransactions: string;
      openForAirlineMerchantGroup: boolean;
      openForBusinessServicesMerchantGroup: boolean;
      openForCarRentalsMerchantGroup: boolean;
      openForFinancialServicesMerchantGroup: boolean;
      openForFuelMerchantGroup: boolean;
      openForHotelsMerchantGroup: boolean;
      openForLegalAndInsuranceMerchantGroup: boolean;
      openForMaintenanceMerchantGroup: boolean;
      openForMedicalMerchantGroup: boolean;
      openForMiscMerchantGroup: boolean;
      openForMiscTransportationMerchantGroup: boolean;
      openForRestaurantsMerchantGroup: boolean;
      poNumber: string;
      profile: IProfile;
      promptedIDDriver: string;
      repairOrderNumber: string;
      totalLaborCost: decimal;
      totalPartsCost: decimal;
      totalTaxCost: decimal;
      useGLCode1AsDefault: boolean;
      vehicleNumber: string;
      vendorInvoiceNumber: string;
      vendorNumber: string;
      warrantyPeriod: string;
      warrantyReport: boolean;
    }[];
  };

  export type IAcctCustIdElement = {
    accountCode: string;
    custId: string;
  };

  export type IAcctCustIdList = {
    acctCustidElement: IAcctCustIdElement;
  };

  export type IAddVirtualCardsAsyncInput = {
    cards: ICards[];
    cardAddParams?: IParams[];
    options?: {
      optionParams: IParams;
    };
  };
  export type IAddVirtualCardsAsyncOutput = {
    cardAddResponseParams: IParams[];
    cardsReturned: ICardsReturned[];
    errorCode: string;
    errorMessage: string;
    numberOfCardsRequested: string;
    requestUID: string;
    status: string;
  };

  export type ICardHolder = {
    firstName: string;
    lastName: string;
  };
  export type IProfile = {};
  export type IInvoice = {
    discAmount: "minInclusive" | "maxInclusive";
    dueDate: string;
    grossAmount: "minInclusive" | "maxInclusive";
    invoiceDate: string;
    invoiceNumber: string;
    netAmount: "minInclusive" | "maxInclusive";
    glCode1?: string;
    glCode2?: string;
    glCode3?: string;
    glCode4?: string;
    glCodeAmount1?: "minInclusive" | "maxInclusive";
    glCodeAmount2?: "minInclusive" | "maxInclusive";
    glCodeAmount3?: "minInclusive" | "maxInclusive";
    glCodeAmount4?: "minInclusive" | "maxInclusive";
    invoiceComments?: string;
    invoiceParams?: IParams[];
    paymentNumber?: string;
    poNumber?: string;
    subscriber?: ISubscriber;
    vcInvoiceNumber?: string;
  };
  export type ICards = {
    accountCode: string;
    cardExpirationDate: string;
    custId: string;
    firstName: string;
    invoice: IInvoice[];
    lastName: string;
    cardParams?: IParams[];
    locationCode?: string;
    mcc?: string;
    miscCost?: "minInclusive" | "maxInclusive";
    mustBeExactAmountForAuth?: boolean;
    numberOfTransactions?: string;
    openForAirline?: boolean;
    openForBusinessServices?: boolean;
    openForCarRentals?: boolean;
    openForFinancialServices?: boolean;
    openForFuel?: boolean;
    openForHotels?: boolean;
    openForLegalAndInsurance?: boolean;
    openForMaintenance?: boolean;
    openForMedical?: boolean;
    openForMisc?: boolean;
    openForMiscTransportation?: boolean;
    openForRestaurants?: boolean;
    paymentDate?: string;
    promptedDriverId?: string;
    remitEmailCc?: string;
    remitEmailTo?: string;
    repairOrderNumber?: string;
    sendFaxRemittance?: boolean;
    taxId?: string;
    totalLaborCost?: "minInclusive" | "maxInclusive";
    totalPartsCost?: "minInclusive" | "maxInclusive";
    totalTaxCost?: "minInclusive" | "maxInclusive";
    useGLCode1AsDefault?: boolean;
    validateInvoiceData?: boolean;
    vehicleNumber?: string;
    vendorAddress?: IAddress;
    vendorFax?: string;
    vendorName?: string;
    vendorNumber?: string;
    vendorPhone?: string;
    warrantyPeriod?: string;
    warrantyReport?: boolean;
  };
  export type IParams = {
    paramName: string;
    paramValue: any;
  };
  export type ICardsReturned = {
    CVC2: string;
    accountCode: string;
    cardError: ICardError;
    cardExpirationDate: string;
    cardNumber: string;
    cardStatus: string;
    cardToken: string;
    cardsReturnedParams: IParams;
    custId: string;
  };
  export type ICardError = {
    errorCode: string;
    errorMessage: string;
  };
  export type IAddress = {
    addrLine1: string;
    city: string;
    state: string;
    zip: string;
    addrLine2?: string;
  };
  export type ISubscriber = {
    phone: string;
    subscriberAcctNumber: string;
    subscriberAddress: IAddress;
    subscriberFirstName: string;
    subscriberLastName: string;
    subscriberParams: IParams[];
  };
}
