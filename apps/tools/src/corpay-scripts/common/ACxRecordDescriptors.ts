export const descriptor = {
  "1000": {
    name: "HeaderRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
        offset: 0,
      },
      {
        length: 14,
        type: "L0",
        name: "AccountCode",
        offset: 4,
      },
      {
        length: 30,
        name: "AccountName",
        offset: 28,
      },
      {
        length: 6,
        type: "YYMMDD",
        name: "ProcessDate",
        offset: 58,
      },
      {
        length: 6,
        type: "YYMMDD",
        name: "PostDate",
        offset: 64,
      },
      {
        length: 4,
        name: "FileType",
        offset: 68,
      },
    ],
  },
  "1001": {
    name: "SummaryRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
        offset: 0,
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
        offset: 4,
      },
      {
        length: 1,
        name: "SystemNetworkProcessedTransaction",
        offset: 11,
      },
      {
        length: 14,
        name: "CustomerCorporateCodeOrNumber",
        offset: 12,
      },
      {
        length: 14,
        name: "AccountCode",
        offset: 26,
      },
      {
        length: 14,
        name: "CustomerID",
        offset: 40,
      },
      {
        length: 1,
        name: "CreditOrDebit",
        offset: 54,
      },
      {
        length: 1,
        name: "BillingType",
        offset: 55,
      },
      {
        length: 3,
        name: "SourceCurrencyCode",
        offset: 56,
      },
      {
        length: 3,
        name: "BillingAndReportingCurrencyCode",
        offset: 59,
      },
      {
        length: 10,
        type: "N2",
        name: "ConversionRate",
        offset: 62,
      },
      {
        length: 1,
        name: "AutomatedTransaction",
        offset: 72,
      },
      {
        length: 6,
        type: "YYMMDD",
        name: "TransactionDate",
        offset: 73,
      },
      {
        length: 6,
        type: "HHMMSS",
        name: "TransactionTime",
        offset: 79,
      },
      {
        length: 6,
        type: "YYMMDD",
        name: "PostedDate",
        offset: 85,
      },
      {
        length: 6,
        type: "HHMMSS",
        name: "PostedTime",
        offset: 91,
      },
      {
        length: 9,
        type: "N9",
        name: "AdjustedTransactionNumber",
        offset: 97,
      },
      {
        length: 6,
        type: "YYMMDD",
        name: "AdjustedTransactionDate",
        offset: 106,
      },
      {
        length: 1,
        name: "Invoiced",
        offset: 112,
      },
      {
        length: 6,
        type: "YYMMDD",
        name: "CycleDateOrInvoiceDate",
        offset: 113,
      },
      {
        length: 6,
        type: "YYMMDD",
        name: "PaymentDueDate",
        offset: 119,
      },
      {
        length: 9,
        name: "InternalTransactionNumber",
        offset: 125,
      },
      {
        length: 9,
        type: "N9",
        name: "ControlNumber",
        offset: 134,
      },
      {
        length: 8,
        name: "MerchantInvoiceNumber",
        offset: 143,
      },
      {
        length: 20,
        type: "N20",
        name: "BankcardAuthorizationNumber",
        offset: 151,
      },
      {
        length: 1,
        name: "BillingFlag",
        offset: 171,
      },
      {
        length: 11,
        type: "N9",
        name: "TotalAmountDueNet",
        offset: 172,
      },
      {
        length: 7,
        type: "N5",
        name: "LegacyDiscountAmount",
        offset: 183,
      },
      {
        length: 8,
        type: "N6",
        name: "TransactionFees",
        offset: 190,
      },
      {
        length: 1,
        name: "ReportingLevel",
        offset: 198,
      },
      {
        length: 16,
        name: "CardNumber",
        offset: 199,
      },
      {
        length: 14,
        name: "MerchantCode",
        offset: 215,
      },
      {
        length: 1,
        name: "MultipleTransactionSameDayException",
        offset: 229,
      },
      {
        length: 1,
        name: "AfterHoursException",
        offset: 230,
      },
      {
        length: 1,
        name: "DailyDollarLimitExceededException",
        offset: 231,
      },
      {
        length: 1,
        name: "DailyTransactionLimitExceededException",
        offset: 232,
      },
      {
        length: 1,
        name: "WeekendService",
        offset: 233,
      },
      {
        length: 1,
        name: "DuplicateTransaction",
        offset: 234,
      },
      {
        length: 10,
        name: "IDMatchNumber",
        offset: 235,
      },
      {
        length: 10,
        type: "N10",
        name: "ReeferHours",
        offset: 245,
      },
      {
        length: 1,
        name: "FleetCardPrompting",
        offset: 255,
      },
      {
        length: 1,
        name: "FleetCardRestrictFlag",
        offset: 256,
      },
      {
        length: 1,
        name: "NotLimitedNetworkLocationFlag",
        offset: 257,
      },
      {
        length: 1,
        name: "CheaperFuelAvailable",
        offset: 258,
      },
      {
        length: 1,
        name: "Filtered",
        offset: 259,
      },
      {
        length: 1,
        type: "N1",
        name: "MerchantAddendum1002",
        offset: 260,
      },
      {
        length: 1,
        type: "N1",
        name: "CardVehicleAddendum1003",
        offset: 261,
      },
      {
        length: 1,
        type: "N1",
        name: "CardAddress1004",
        offset: 262,
      },
      {
        length: 1,
        type: "N1",
        name: "Hierarchy1005",
        offset: 263,
      },
      {
        length: 3,
        type: "N3",
        name: "ProductDetail1006",
        offset: 264,
      },
      {
        length: 1,
        type: "N1",
        name: "CostPlus1007",
        offset: 267,
      },
      {
        length: 1,
        type: "N1",
        name: "SecurityAddendum1008",
        offset: 268,
      },
      {
        length: 1,
        type: "N1",
        name: "Hotel1009",
        offset: 269,
      },
      {
        length: 1,
        type: "N1",
        name: "Rental1010",
        offset: 270,
      },
      {
        length: 1,
        type: "N1",
        name: "CorporateCardPurchaseSummary1011",
        offset: 271,
      },
      {
        length: 1,
        type: "N1",
        name: "PhoneAddendum1012",
        offset: 272,
      },
      {
        length: 1,
        type: "N1",
        name: "ECashAddendum1013",
        offset: 273,
      },
      {
        length: 1,
        type: "N1",
        name: "AdjustmentsAndPaymentsAddendum1014",
        offset: 274,
      },
      {
        length: 1,
        type: "N1",
        name: "PassengerTicketAddendum1015",
        offset: 275,
      },
      {
        length: 3,
        type: "N3",
        name: "TripLegDetailItineraryAddendum1016",
        offset: 276,
      },
      {
        length: 3,
        type: "N3",
        name: "GLCodeAddendum1017",
        offset: 279,
      },
      {
        length: 1,
        type: "N1",
        name: "AviationFuelAddendum1018RETIRED",
        offset: 282,
      },
      {
        length: 1,
        type: "N1",
        name: "MobileFuelAddendum1019",
        offset: 283,
      },
      {
        length: 1,
        type: "N1",
        name: "PropaneAddendum1020",
        offset: 284,
      },
      {
        length: 3,
        name: "TemporaryServicesAddendum1021",
        offset: 285,
      },
      {
        length: 4,
        name: "ComdataDiscountDetail2006",
        offset: 288,
      },
      {
        length: 3,
        name: "RailAddendum",
        offset: 292,
      },
      {
        length: 3,
        name: "ShippingAddendum",
        offset: 295,
      },
      {
        length: 3,
        name: "TravelAgencyAddendum",
        offset: 298,
      },
      {
        length: 3,
        name: "HealthCareAddendum",
        offset: 301,
      },
      {
        length: 1,
        name: "FillerForNewAddendums",
        offset: 304,
      },
      {
        length: 1,
        name: "TransactionWasNotAuthorizedForcedPostByMerchant",
        offset: 305,
      },
      {
        length: 1,
        name: "VirtualTemporaryDifferentThanDollarAmountAssignedToCard",
        offset: 306,
      },
      {
        length: 15,
        name: "CustomerPONumber",
        offset: 307,
      },
      {
        length: 9,
        type: "N7",
        name: "VirtualCardTotalPartsCost",
        offset: 322,
      },
      {
        length: 9,
        type: "N7",
        name: "VirtualCardTotalLaborCost",
        offset: 331,
      },
      {
        length: 6,
        type: "N4",
        name: "VirtualCardTotalTaxCost",
        offset: 340,
      },
      {
        length: 9,
        type: "N7",
        name: "VirtualCardMiscellaneousCost",
        offset: 346,
      },
      {
        length: 1,
        name: "AccountLevelDefaultGLCodeAssignment",
        offset: 355,
      },
      {
        length: 7,
        name: "OriginalTransactionId",
        offset: 356,
      },
      {
        length: 1,
        name: "SaturdayExceptionFlag",
        offset: 363,
      },
      {
        length: 1,
        name: "SundayExceptionFlag",
        offset: 364,
      },
      {
        length: 1,
        name: "InternationalFlag",
        offset: 365,
      },
      {
        length: 10,
        name: "HierarchyID",
        offset: 366,
      },
      {
        length: 50,
        name: "Node",
        offset: 376,
      },
      {
        length: 1,
        name: "ChargebackRepresentmentFlag",
        offset: 426,
      },
      {
        length: 9,
        type: "N7",
        name: "DiscountAmount",
        offset: 427,
      },
      {
        length: 9,
        type: "N7",
        name: "RebateAmount",
        offset: 436,
      },
      {
        length: 1,
        name: "RebateIndicator",
        offset: 445,
      },
      {
        length: 1,
        name: "DiscountIndicator",
        offset: 446,
      },
      {
        length: 3,
        name: "TransactionTimeIndicator",
        offset: 447,
      },
      {
        length: 9,
        type: "N7",
        name: "CrossBorderFee",
        offset: 450,
      },
      {
        length: 3,
        name: "PYTXNDAddendum",
      },
      {
        length: 3,
        name: "EINVTXNAddendum",
      },
      {
        length: 3,
        name: "EINVPRTYAddendum",
      },
      {
        length: 1,
        name: "ICACode",
      },
      {
        length: 10,
        name: "CardToken",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1002": {
    name: "MerchantRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 5,
        name: "MerchantGroup",
      },
      {
        length: 4,
        name: "MasterCardCategoryCodeMCC",
      },
      {
        length: 3,
        name: "MerchantMinorityStatus",
      },
      {
        length: 11,
        name: "MasterCardAcquirer",
      },
      {
        length: 15,
        name: "MasterCardAcceptor",
      },
      {
        length: 8,
        name: "MasterCardTerminal",
      },
      {
        length: 30,
        name: "MerchantName",
      },
      {
        length: 40,
        name: "MerchantAddress1",
      },
      {
        length: 40,
        name: "MerchantAddress2",
      },
      {
        length: 15,
        name: "MerchantCity",
      },
      {
        length: 10,
        name: "MerchantPostalCode",
      },
      {
        length: 3,
        name: "MerchantStateOrProvince",
      },
      {
        length: 5,
        name: "MerchantChainOrBrand",
      },
      {
        length: 5,
        name: "MerchantCorporateCode",
      },
      {
        length: 3,
        name: "MerchantCountryCurrencyCode",
      },
      {
        length: 14,
        name: "MerchantCode",
      },
      {
        length: 30,
        name: "MerchantChainBrandDescription",
      },
      {
        length: 20,
        name: "MerchantTaxID",
      },
      {
        length: 17,
        name: "MerchantReferenceNumber",
      },
      {
        length: 13,
        name: "CorporationVATNumber",
      },
      {
        length: 13,
        name: "MerchantVATNumber",
      },
      {
        length: 13,
        name: "CustomerVatNumber",
      },
      {
        length: 30,
        name: "MerchantCustomerName",
      },
      {
        length: 17,
        name: "MerchantCustomerAccountNumber",
      },
      {
        length: 10,
        name: "MarketerID",
      },
      {
        length: 30,
        name: "MarketerName",
      },
      {
        length: 15,
        name: "FirstPresentmentAcceptorId",
      },
      {
        length: 1,
        name: "FuelLoc24Hours",
      },
      {
        length: 1,
        name: "FuelLoc18Wheel",
      },
      {
        length: 1,
        name: "FuelLocDiesel",
      },
      {
        length: 1,
        name: "FuelLocInterStateExit",
      },
      {
        length: 1,
        name: "FuelLocConverienceStore",
      },
      {
        length: 1,
        name: "FuelLocRestraurant",
      },
      {
        length: 1,
        name: "FuelLocHotel",
      },
      {
        length: 1,
        name: "FuelLocShower",
      },
      {
        length: 1,
        name: "FuelLocVehicleMaint",
      },
      {
        length: 1,
        name: "FuelLocCarWash",
      },
      {
        length: 1,
        name: "FuelLocAVFuel",
      },
      {
        length: 1,
        name: "FuelLocMarineFuel",
      },
      {
        length: 1,
        name: "FuelLocAltFuel",
      },
      {
        length: 1,
        name: "FuelLocPATP",
      },
      {
        length: 4,
        name: "OilCompanyBrand",
      },
      {
        length: 1,
        name: "CardAccpTaxProvider",
      },
      {
        length: 11,
        name: "Latitude",
      },
      {
        length: 11,
        name: "Longitude",
      },
      {
        length: 1,
        name: "CardAccpTaxProvider2",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1003": {
    name: "CardRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 1,
        name: "EmployeeOrVehicleCard",
      },
      {
        length: 15,
        name: "CardAssignedFirstName",
      },
      {
        length: 20,
        name: "CardAssignedLastName",
      },
      {
        length: 16,
        name: "CardAssignedEmployeeNumber",
      },
      {
        length: 20,
        name: "DriverLicenseNumber",
      },
      {
        length: 3,
        name: "DriverLicenseStateProvince",
      },
      {
        length: 3,
        name: "DriverLicenseCountry",
      },
      {
        length: 6,
        name: "CustomerStandardProfileNumber",
      },
      {
        length: 1,
        name: "UseCustomerProfile",
      },
      {
        length: 10,
        name: "TripNumber",
      },
      {
        length: 17,
        name: "IDNumber",
      },
      {
        length: 17,
        name: "VehicleNumber",
      },
      {
        length: 30,
        name: "VehicleDescription",
      },
      {
        length: 30,
        name: "VIN",
      },
      {
        length: 15,
        name: "VehicleLicensePlate",
      },
      {
        length: 4,
        name: "VehicleRegistrationExpiration",
      },
      {
        length: 15,
        name: "Misc1",
      },
      {
        length: 15,
        name: "Misc2",
      },
      {
        length: 15,
        name: "Misc3",
      },
      {
        length: 15,
        name: "Misc4",
      },
      {
        length: 15,
        name: "VehicleFuelType",
      },
      {
        length: 10,
        name: "VehicleTankCapacity",
      },
      {
        length: 10,
        name: "TrailerNumber",
      },
      {
        length: 17,
        name: "PromptedDriverID",
      },
      {
        length: 15,
        name: "POSFirstName",
      },
      {
        length: 20,
        name: "POSLastName",
      },
      {
        length: 10,
        name: "VirtualCardRepairOrderNumber",
      },
      {
        length: 15,
        name: "VirtualCardInvoiceNumber",
      },
      {
        length: 1,
        name: "VirtualCardWarrantyReport",
      },
      {
        length: 8,
        name: "VirtualCardWarrantyPeriod",
      },
      {
        length: 15,
        name: "VirtualCardVendorNumber",
      },
      {
        length: 1,
        name: "CardType",
      },
      {
        length: 15,
        name: "Driver_ID_Misc_1",
      },
      {
        length: 15,
        name: "Driver_ID_Misc_2",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1004": {
    name: "CardAddressRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 40,
        name: "MailingAddress1",
      },
      {
        length: 40,
        name: "MailingAddress2",
      },
      {
        length: 30,
        name: "MailingCity",
      },
      {
        length: 3,
        name: "MailingStateProvince",
      },
      {
        length: 10,
        name: "MailingPostalCode",
      },
      {
        length: 3,
        name: "MailingCountry",
      },
      {
        length: 20,
        name: "ECashMisc1",
      },
      {
        length: 20,
        name: "ECashMisc2",
      },
      {
        length: 20,
        name: "ECashMisc3",
      },
      {
        length: 20,
        name: "ECashMisc4",
      },
      {
        length: 30,
        name: "MailingName",
      },
      {
        length: 30,
        name: "MailingAttentionTo",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1005": {
    name: "HierarchyRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 30,
        name: "CorporateName",
      },
      {
        length: 30,
        name: "AccountName",
      },
      {
        length: 30,
        name: "SubAccountName",
      },
      {
        length: 25,
        name: "ReportingHierarchyLevel1",
      },
      {
        length: 25,
        name: "ReportingHierarchyLevel2",
      },
      {
        length: 25,
        name: "ReportingHierarchyLevel3",
      },
      {
        length: 25,
        name: "ReportingHierarchyLevel4",
      },
      {
        length: 25,
        name: "ReportingHierarchyLevel5",
      },
      {
        length: 25,
        name: "ReportingHierarchyLevel6",
      },
      {
        length: 25,
        name: "ReportingHierarchyLevel7",
      },
      {
        length: 25,
        name: "ReportingHierarchyLevel8",
      },
      {
        length: 25,
        name: "ReportingHierarchyLevel9",
      },
      {
        length: 25,
        name: "ReportingHierarchyLevel10",
      },
      {
        length: 25,
        name: "ReportingHierarchyLevel11",
      },
      {
        length: 25,
        name: "ReportingHierarchyLevel12",
      },
      {
        length: 25,
        name: "ReportingHierarchyLevel13",
      },
      {
        length: 25,
        name: "ReportingHierarchyLevel14",
      },
      {
        length: 25,
        name: "ReportingHierarchyLevel15",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1006": {
    name: "ProductDetailRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 1,
        name: "CreditOrDebit",
      },
      {
        length: 1,
        name: "ServiceType",
      },
      {
        length: 1,
        name: "BillingFlag",
      },
      {
        length: 15,
        name: "ProductCode",
      },
      {
        length: 35,
        name: "ProductDescription",
      },
      {
        length: 12,
        type: "N6",
        name: "ProductQuantity",
      },
      {
        length: 10,
        type: "N5",
        name: "ProductPriceNetDue",
      },
      {
        length: 9,
        type: "N7",
        name: "ProductTotalCostNetDue",
      },
      {
        length: 1,
        name: "MerchantDiscountIndicator",
      },
      {
        length: 9,
        type: "N7",
        name: "MerchantDiscountAmountNet",
      },
      {
        length: 15,
        name: "CommodityCode",
      },
      {
        length: 1,
        name: "TaxAmountIndicator1",
      },
      {
        length: 9,
        type: "N7",
        name: "TaxAmount1",
      },
      {
        length: 5,
        type: "N0",
        name: "TaxRate1",
      },
      {
        length: 3,
        name: "TaxID1",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID1",
      },
      {
        length: 1,
        name: "TaxAmountIndicator2",
      },
      {
        length: 9,
        type: "N7",
        name: "TaxAmount2",
      },
      {
        length: 5,
        type: "N0",
        name: "TaxRate2",
      },
      {
        length: 3,
        name: "TaxID2",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID2",
      },
      {
        length: 1,
        name: "TaxAmountIndicator3",
      },
      {
        length: 9,
        type: "N7",
        name: "TaxAmount3",
      },
      {
        length: 5,
        type: "N0",
        name: "TaxRate3",
      },
      {
        length: 3,
        name: "TaxID3",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID3",
      },
      {
        length: 1,
        name: "TaxAmountIndicator4",
      },
      {
        length: 9,
        type: "N7",
        name: "TaxAmount4",
      },
      {
        length: 5,
        type: "N5",
        name: "TaxRate4",
      },
      {
        length: 3,
        name: "TaxID4",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID4",
      },
      {
        length: 1,
        name: "TotalTaxAmountIndicator",
      },
      {
        length: 9,
        type: "N7",
        name: "TotalTaxAmount",
      },
      {
        length: 5,
        type: "N0",
        name: "TotalTaxRate",
      },
      {
        length: 3,
        name: "TotalTaxID",
      },
      {
        length: 20,
        name: "TotalTaxCardAcceptorTaxID",
      },
      {
        length: 1,
        name: "TaxExemptIndicator",
      },
      {
        length: 12,
        type: "N6",
        name: "GrossPrice",
      },
      {
        length: 10,
        type: "N7",
        name: "GrossTotalCost",
      },
      {
        length: 1,
        name: "ProductTypeCode",
      },
      {
        length: 5,
        type: "N2",
        name: "BasePricePerUnit",
      },
      {
        length: 5,
        type: "N2",
        name: "DeliveryFee",
      },
      {
        length: 5,
        type: "N2",
        name: "TotalTaxPPU",
      },
      {
        length: 7,
        type: "N7",
        name: "OdometerReading",
      },
      {
        length: 6,
        type: "N6",
        name: "PreviousOdometerReading",
      },
      {
        length: 4,
        type: "N2",
        name: "YearToDateMPG",
      },
      {
        length: 4,
        type: "N2",
        name: "MPGForThisFillUp",
      },
      {
        length: 6,
        type: "N6",
        name: "MilesDriven",
      },
      {
        length: 5,
        type: "N3",
        name: "CostPerMile",
      },
      {
        length: 7,
        type: "N6",
        name: "TrailerHubReading",
      },
      {
        length: 5,
        name: "_10062006RecordKey",
      },
      {
        length: 15,
        name: "AlternateTaxID",
      },
      {
        length: 12,
        type: "N6",
        name: "ItemDiscountRate",
      },
      {
        length: 2,
        type: "N2",
        name: "TypeOfSupply",
      },
      {
        length: 13,
        name: "UniqueVATInvoiceReferenceNumber",
      },
      {
        length: 17,
        name: "CustomerMiscNumber",
      },
      {
        length: 1,
        name: "UnitOfMeasure",
      },
      {
        length: 1,
        name: "TankCapacityException",
      },
      {
        length: 1,
        name: "MilesPerGallonException",
      },
      {
        length: 1,
        name: "CostPerGallonException",
      },
      {
        length: 1,
        name: "ProductException",
      },
      {
        length: 1,
        name: "HighGradeFuelExceptionFlag",
      },
      {
        length: 1,
        name: "OtherFuelExceptionFlag",
      },
      {
        length: 1,
        name: "TotalChargesForCycleFlag",
      },
      {
        length: 1,
        name: "RebateIndicator",
      },
      {
        length: 9,
        type: "N7",
        name: "RebateAmountNet",
      },
      {
        length: 1,
        name: "ComdataDiscountRebateDetail2006",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1007": {
    name: "CostPlusRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 1,
        name: "RackType",
      },
      {
        length: 5,
        name: "OPISRackCityNumber",
      },
      {
        length: 5,
        name: "OPISSupplierNumber",
      },
      {
        length: 10,
        name: "OPISRackCityDescription",
      },
      {
        length: 2,
        name: "OPISRackState",
      },
      {
        length: 10,
        name: "OPISSupplierName",
      },
      {
        length: 5,
        type: "N1",
        name: "RackPrice2Diesel",
      },
      {
        length: 5,
        type: "N1",
        name: "RackPrice1Diesel",
      },
      {
        length: 6,
        type: "N6",
        name: "RackDate",
      },
      {
        length: 1,
        type: "N1",
        name: "AutomatedTransaction",
      },
      {
        length: 5,
        type: "N0",
        name: "DieselFederalTaxPPG",
      },
      {
        length: 5,
        type: "N0",
        name: "DieselStateTaxPPG",
      },
      {
        length: 5,
        type: "N0",
        name: "DieselStateSuperfundRatePPG",
      },
      {
        length: 5,
        type: "N0",
        name: "DieselLUSTRatePPG",
      },
      {
        length: 5,
        type: "N0",
        name: "DieselTransportationRatePPG",
      },
      {
        length: 5,
        type: "N0",
        name: "DieselMiscellaneousRatePPG",
      },
      {
        length: 5,
        type: "N0",
        name: "ReeferFederalTaxPPG",
      },
      {
        length: 5,
        type: "N0",
        name: "ReeferStateTaxPPG",
      },
      {
        length: 5,
        type: "N0",
        name: "ReeferStateSuperfundRatePPG",
      },
      {
        length: 5,
        type: "N0",
        name: "ReeferLUSTRatePPG",
      },
      {
        length: 5,
        type: "N0",
        name: "ReeferTransportationRatePPG",
      },
      {
        length: 5,
        type: "N0",
        name: "ReeferMiscellaneousRatePPG",
      },
      {
        length: 1,
        name: "DieselSalesTaxAppliesToRackPrice",
      },
      {
        length: 1,
        name: "DieselSalesTaxAppliesToFederalTax",
      },
      {
        length: 1,
        name: "DieselSalesTaxAppliesToStateTax",
      },
      {
        length: 1,
        name: "DieselSalesTaxAppliesToSuperfundRate",
      },
      {
        length: 1,
        name: "DieselSalesTaxAppliesToLUSTRate",
      },
      {
        length: 1,
        name: "DieselSalesTaxAppliesToTransportationRate",
      },
      {
        length: 1,
        name: "DieselSalesTaxAppliesToMiscellaneousRate",
      },
      {
        length: 1,
        name: "DieselSalesTaxAppliesToMarkup",
      },
      {
        length: 1,
        name: "ReeferSalesTaxAppliesToRackPrice",
      },
      {
        length: 1,
        name: "ReeferSalesTaxAppliesToFederalTax",
      },
      {
        length: 1,
        name: "ReeferSalesTaxAppliesToStateTax",
      },
      {
        length: 1,
        name: "ReeferSalesTaxAppliesToSuperfundRate",
      },
      {
        length: 1,
        name: "ReeferSalesTaxAppliesToLUSTRate",
      },
      {
        length: 1,
        name: "ReeferSalesTaxAppliesToTransportationRate",
      },
      {
        length: 1,
        name: "ReeferSalesTaxAppliesToMiscellaneousRate",
      },
      {
        length: 1,
        name: "ReeferSalesTaxAppliesToMarkup",
      },
      {
        length: 5,
        type: "N0",
        name: "DieselSalesTaxRatePercent",
      },
      {
        length: 5,
        type: "N0",
        name: "ReeferSalesTaxRatePercent",
      },
      {
        length: 25,
        name: "MiscellaneousRateDescription",
      },
      {
        length: 5,
        type: "N0",
        name: "TruckStopMarkupPPG",
      },
      {
        length: 5,
        type: "N0",
        name: "OtherMarkupPPG",
      },
      {
        length: 1,
        name: "CostPlusRelationshipType",
      },
      {
        length: 7,
        type: "N2",
        name: "_2DieselCostPlusPrice",
      },
      {
        length: 7,
        type: "N2",
        name: "_1DieselCostPlusPrice",
      },
      {
        length: 7,
        type: "N2",
        name: "ReeferCostPlusPrice",
      },
      {
        length: 7,
        type: "N2",
        name: "_2DieselTotalCostPlusPrice",
      },
      {
        length: 7,
        type: "N2",
        name: "_1DieselTotalCostPlusPrice",
      },
      {
        length: 7,
        type: "N2",
        name: "ReeferTotalCostPlusPrice",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1008": {
    name: "SecurityRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 1,
        name: "CreditOrDebit",
      },
      {
        length: 1,
        name: "BillingType",
      },
      {
        length: 15,
        name: "ProductCode",
      },
      {
        length: 35,
        name: "ProductDescription",
      },
      {
        length: 13,
        type: "N13",
        name: "ProductQuantity",
      },
      {
        length: 12,
        type: "N12",
        name: "ProductCost",
      },
      {
        length: 20,
        name: "GateName",
      },
      {
        length: 20,
        name: "GateNamePC",
      },
      {
        length: 15,
        name: "DeviceID",
      },
      {
        length: 15,
        name: "AutomatedTransaction",
      },
      {
        length: 15,
        name: "GuardFirstName",
      },
      {
        length: 20,
        name: "GuardLastName",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1009": {
    name: "Hotel1Record",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 1,
        name: "CreditOrDebit",
      },
      {
        length: 1,
        name: "BillingType",
      },
      {
        length: 15,
        name: "CustomerServiceNumber",
      },
      {
        length: 6,
        type: "YYMMDD",
        name: "ArrivalDate",
      },
      {
        length: 6,
        type: "YYMMDD",
        name: "DepartureDate",
      },
      {
        length: 10,
        name: "FolioName",
      },
      {
        length: 15,
        name: "PropertyPhoneNumber",
      },
      {
        length: 1,
        name: "BillingAdjustmentIndicator",
      },
      {
        length: 13,
        type: "N11",
        name: "BillingAdjustmentAmount",
      },
      {
        length: 9,
        type: "N7",
        name: "RoomRate",
      },
      {
        length: 12,
        type: "N10",
        name: "RoomTax",
      },
      {
        length: 2,
        name: "ProgramCode",
      },
      {
        length: 12,
        type: "N10",
        name: "PhoneCharges",
      },
      {
        length: 12,
        type: "N10",
        name: "RestaurantRoomCharges",
      },
      {
        length: 12,
        type: "N10",
        name: "BarMiniBarCharges",
      },
      {
        length: 12,
        type: "N10",
        name: "GiftShopCharges",
      },
      {
        length: 12,
        type: "N10",
        name: "LaundryDryCleanCharges",
      },
      {
        length: 3,
        name: "OtherServicesCode",
      },
      {
        length: 9,
        type: "N7",
        name: "OtherServicesCharges",
      },
      {
        length: 15,
        name: "CommodityCode",
      },
      {
        length: 1,
        name: "TaxAmountIndicator1",
      },
      {
        length: 9,
        type: "N7",
        name: "TaxAmount1",
      },
      {
        length: 5,
        type: "N0",
        name: "TaxRate1",
      },
      {
        length: 3,
        name: "TaxTypeIdentifier1",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID1",
      },
      {
        length: 1,
        name: "TaxAmountIndicator2",
      },
      {
        length: 9,
        type: "N7",
        name: "TaxAmount2",
      },
      {
        length: 5,
        type: "N0",
        name: "TaxRate2",
      },
      {
        length: 3,
        name: "TaxTypeIdentifier2",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID2",
      },
      {
        length: 1,
        name: "TaxAmountIndicator3",
      },
      {
        length: 9,
        type: "N7",
        name: "TaxAmount3",
      },
      {
        length: 5,
        type: "N0",
        name: "TaxRate3",
      },
      {
        length: 3,
        name: "TaxTypeIdentifier3",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID3",
      },
      {
        length: 1,
        name: "TaxExemptIndicator",
      },
      {
        length: 1,
        type: "N1",
        name: "NoShowIndicator",
      },
      {
        length: 12,
        type: "N12",
        name: "TotalAuthorizedAmount",
      },
      {
        length: 12,
        type: "N10",
        name: "TotalTaxAmount",
      },
      {
        length: 1,
        name: "BillAdjustmentAmountS",
      },
      {
        length: 1,
        name: "RoomTax2",
      },
      {
        length: 1,
        name: "PhoneCharges2",
      },
      {
        length: 1,
        name: "RestRoomCharges",
      },
      {
        length: 1,
        name: "BarCharges",
      },
      {
        length: 1,
        name: "GiftShopCharges2",
      },
      {
        length: 1,
        name: "LaundryCharges",
      },
      {
        length: 1,
        name: "OtherServicesCharges2",
      },
      {
        length: 1,
        name: "TotalAuthAmount",
      },
      {
        length: 1,
        name: "TotalTaxAmount",
      },
      {
        length: 3,
        type: "N3",
        name: "TotalRoomNights",
      },
      {
        length: 12,
        type: "N10",
        name: "PrepaidExpenses",
      },
      {
        length: 12,
        type: "N12",
        name: "TotalNonRoomTaxAmount",
      },
      {
        length: 12,
        type: "N10",
        name: "CashAdvances",
      },
      {
        length: 12,
        type: "N10",
        name: "ValetCharges",
      },
      {
        length: 12,
        type: "N10",
        name: "MovieCharges",
      },
      {
        length: 12,
        type: "N10",
        name: "BusinessCenterCharges",
      },
      {
        length: 12,
        type: "N10",
        name: "HealthClubCharges",
      },
      {
        length: 1,
        name: "FireSafetyActIndicator",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1010": {
    name: "RentalRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 1,
        name: "CreditOrDebit",
      },
      {
        length: 1,
        name: "BillingType",
      },
      {
        length: 9,
        name: "RentalAgreementNumber",
      },
      {
        length: 29,
        name: "RenterName",
      },
      {
        length: 18,
        name: "ReturnCity",
      },
      {
        length: 3,
        name: "ReturnState",
      },
      {
        length: 3,
        name: "RentalReturnCountry",
      },
      {
        length: 6,
        type: "YYMMDD",
        name: "ReturnDate",
      },
      {
        length: 10,
        name: "ReturnLocationID",
      },
      {
        length: 6,
        type: "YYMMDD",
        name: "CheckoutDate",
      },
      {
        length: 15,
        name: "CustomerServiceNumber",
      },
      {
        length: 1,
        name: "RentalRateIndicator",
      },
      {
        length: 9,
        type: "N7",
        name: "RentalRate",
      },
      {
        length: 12,
        type: "N10",
        name: "RatePerMileOrKilometers",
      },
      {
        length: 4,
        name: "TotalMiles",
      },
      {
        length: 4,
        name: "MaximumFreeMiles",
      },
      {
        length: 1,
        name: "MilesKilometerIndicator",
      },
      {
        length: 1,
        name: "InsuranceIndicator",
      },
      {
        length: 13,
        name: "VehicleInsuranceCharges",
      },
      {
        length: 13,
        type: "N11",
        name: "AdjustedAmount",
      },
      {
        length: 1,
        name: "AdjustedAmountIndicator",
      },
      {
        length: 2,
        name: "ProgramCode",
      },
      {
        length: 18,
        name: "RentalLocationCity",
      },
      {
        length: 3,
        name: "RentalLocationStateProvince",
      },
      {
        length: 3,
        name: "RentalLocationCountry",
      },
      {
        length: 10,
        name: "RentalLocationID",
      },
      {
        length: 4,
        name: "RentalClassID",
      },
      {
        length: 15,
        name: "CommodityCode",
      },
      {
        length: 1,
        name: "TaxAmountIndicator1",
      },
      {
        length: 9,
        type: "N7",
        name: "TaxAmount1",
      },
      {
        length: 5,
        type: "N0",
        name: "TaxRate1",
      },
      {
        length: 3,
        name: "TaxTypeIdentifier1",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID1",
      },
      {
        length: 1,
        name: "TaxAmountIndicator2",
      },
      {
        length: 9,
        type: "N7",
        name: "TaxAmount2",
      },
      {
        length: 5,
        type: "N0",
        name: "TaxRate2",
      },
      {
        length: 3,
        name: "TaxTypeIdentifier2",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID2",
      },
      {
        length: 1,
        name: "TaxAmountIndicator3",
      },
      {
        length: 9,
        type: "N7",
        name: "TaxAmount3",
      },
      {
        length: 5,
        type: "N0",
        name: "TaxRate3",
      },
      {
        length: 3,
        name: "TaxTypeIdentifier3",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID3",
      },
      {
        length: 1,
        name: "TaxExemptIndicator",
      },
      {
        length: 1,
        type: "N1",
        name: "NoShowIndicator",
      },
      {
        length: 3,
        name: "DaysRented",
      },
      {
        length: 12,
        type: "N10",
        name: "WeeklyRentalAmount",
      },
      {
        length: 12,
        type: "N10",
        name: "TotalAuthorizedAmount",
      },
      {
        length: 12,
        type: "N10",
        name: "OneWayDropOffCharges",
      },
      {
        length: 12,
        type: "N10",
        name: "RegularMileageCharge",
      },
      {
        length: 12,
        type: "N10",
        name: "ExtraMileageCharge",
      },
      {
        length: 12,
        type: "N10",
        name: "LateCharge",
      },
      {
        length: 12,
        type: "N10",
        name: "FuelCharge",
      },
      {
        length: 12,
        type: "N10",
        name: "TowingCharges",
      },
      {
        length: 12,
        type: "N10",
        name: "ExtraCharges",
      },
      {
        length: 12,
        type: "N10",
        name: "OtherCharges",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1011": {
    name: "CorpPurchaseRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 1,
        name: "CreditOrDebit",
      },
      {
        length: 1,
        name: "BillingType",
      },
      {
        length: 36,
        name: "AuthorizedContactName",
      },
      {
        length: 17,
        name: "AuthorizedContactPhoneNumber",
      },
      {
        length: 60,
        name: "MerchantEmailAddress",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1012": {
    name: "PhoneRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 1,
        name: "CreditOrDebit",
      },
      {
        length: 1,
        name: "BillingType",
      },
      {
        length: 15,
        name: "ProductCode",
      },
      {
        length: 10,
        name: "PhoneNumberCalled",
      },
      {
        length: 10,
        name: "CityCalled",
      },
      {
        length: 2,
        name: "StateOrProvinceCalled",
      },
      {
        length: 5,
        type: "N4",
        name: "DurationOfCall",
      },
      {
        length: 1,
        name: "CallRatePeriod",
      },
      {
        length: 9,
        type: "N7",
        name: "PhoneCharge",
      },
      {
        length: 9,
        type: "N7",
        name: "SurchargeAmount",
      },
      {
        length: 9,
        type: "N7",
        name: "FederalTaxAmount",
      },
      {
        length: 9,
        type: "N7",
        name: "StateTaxAmount",
      },
      {
        length: 9,
        type: "N7",
        name: "LocalTaxAmount",
      },
      {
        length: 9,
        type: "N7",
        name: "TotalUsageChargeAmount",
      },
      {
        length: 16,
        type: "N16",
        name: "SecondaryCardNumber",
      },
      {
        length: 1,
        name: "TaxExemptStatus",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1014": {
    name: "AdjustmentsPayments",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 1,
        name: "CreditOrDebit",
      },
      {
        length: 1,
        name: "BillingType",
      },
      {
        length: 15,
        name: "ProductCode",
      },
      {
        length: 35,
        name: "ProductDescription",
      },
      {
        length: 12,
        type: "N6",
        name: "ProductQuantity",
      },
      {
        length: 9,
        type: "N7",
        name: "ProductTotalCost",
      },
      {
        length: 12,
        name: "ReferenceNumberFromARSystem",
      },
      {
        length: 10,
        name: "CardNumber",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1015": {
    name: "AirlineRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 1,
        name: "CreditOrDebit",
      },
      {
        length: 1,
        name: "BillingType",
      },
      {
        length: 29,
        name: "PassengerName",
      },
      {
        length: 15,
        name: "TicketNumber",
      },
      {
        length: 4,
        name: "IssuingCarrier",
      },
      {
        length: 17,
        name: "CustomerCode",
      },
      {
        length: 6,
        type: "YYMMDD",
        name: "IssueDate",
      },
      {
        length: 8,
        name: "TravelAgencyCode",
      },
      {
        length: 25,
        name: "TravelAgencyName",
      },
      {
        length: 9,
        type: "N7",
        name: "TotalFare",
      },
      {
        length: 12,
        type: "N10",
        name: "TotalFees",
      },
      {
        length: 12,
        type: "N10",
        name: "TotalTaxes",
      },
      {
        length: 15,
        name: "CommodityCode",
      },
      {
        length: 1,
        name: "TaxAmountIndicator1",
      },
      {
        length: 9,
        type: "N7",
        name: "TaxAmount1",
      },
      {
        length: 5,
        type: "N0",
        name: "TaxRate1",
      },
      {
        length: 3,
        name: "TaxTypeIdentifier1",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID1",
      },
      {
        length: 1,
        name: "TaxAmountIndicator2",
      },
      {
        length: 9,
        type: "N7",
        name: "TaxAmount2",
      },
      {
        length: 5,
        type: "N0",
        name: "TaxRate2",
      },
      {
        length: 3,
        name: "TaxTypeIdentifier2",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID2",
      },
      {
        length: 1,
        name: "TaxAmountIndicator3",
      },
      {
        length: 9,
        type: "N7",
        name: "TaxAmount3",
      },
      {
        length: 5,
        type: "N0",
        name: "TaxRate3",
      },
      {
        length: 3,
        name: "TaxTypeIdentifier3",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID3",
      },
      {
        length: 1,
        name: "TaxExemptIndicator",
      },
      {
        length: 1,
        type: "N1",
        name: "RestrictedTicketIndicator",
      },
      {
        length: 12,
        type: "N10",
        name: "ExchangeTicketAmount",
      },
      {
        length: 12,
        type: "N10",
        name: "ExchangeFeeAmount",
      },
      {
        length: 20,
        name: "TravelAuthorizationCode",
      },
      {
        length: 20,
        name: "IATAClientCode",
      },
      {
        length: 25,
        name: "ExpandedCustomerCode",
      },
      {
        length: 15,
        name: "ExchangeTicketNumber",
      },
      {
        length: 4,
        name: "ComputerReservations",
      },
      {
        length: 1,
        name: "RefundIndicator",
      },
      {
        length: 2,
        name: "NumberOfLegs",
      },
      {
        length: 10,
        name: "TravelAgencyInvoiceNumber",
      },
      {
        length: 13,
        name: "RefundNumber",
      },
      {
        length: 12,
        type: "N12",
        name: "DepartureTaxAmount",
      },
      {
        length: 1,
        name: "DepartureTaxAmountSign",
      },
      {
        length: 1,
        name: "DomesticIndicator",
      },
      {
        length: 10,
        name: "TicketType",
      },
      {
        length: 13,
        name: "PNRRecordLocator",
      },
      {
        length: 3,
        name: "FinalDestinationCity",
      },
      {
        length: 2,
        name: "FareCalculationModeIndicator",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1016": {
    name: "PassengerRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 6,
        type: "YYMMDD",
        name: "TravelDate",
      },
      {
        length: 2,
        name: "CarrierCode",
      },
      {
        length: 2,
        name: "ServiceClassCode",
      },
      {
        length: 5,
        name: "CityOfOriginAirportCode",
      },
      {
        length: 5,
        name: "CityOfDestinationAirportCode",
      },
      {
        length: 1,
        name: "StopOverCode",
      },
      {
        length: 15,
        name: "ConjunctionTicket",
      },
      {
        length: 15,
        name: "ExchangeTicket",
      },
      {
        length: 1,
        name: "CouponNumber",
      },
      {
        length: 15,
        name: "FareBasisCode",
      },
      {
        length: 5,
        name: "FlightNumber",
      },
      {
        length: 5,
        type: "HHMMx",
        name: "DepartureTime",
      },
      {
        length: 5,
        type: "HHMMx",
        name: "ArrivalTime",
      },
      {
        length: 12,
        type: "N10",
        name: "Fare",
      },
      {
        length: 12,
        type: "N10",
        name: "Fee",
      },
      {
        length: 12,
        type: "N10",
        name: "Taxes",
      },
      {
        length: 20,
        name: "EndorsementsRestrictions",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1017": {
    name: "GLCodeRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 60,
        name: "GLCode",
      },
      {
        length: 20,
        name: "GLCodeDescription",
      },
      {
        length: 9,
        type: "N7",
        name: "NetCost",
      },
      {
        length: 30,
        name: "Detail1",
      },
      {
        length: 30,
        name: "Detail2",
      },
      {
        length: 1,
        name: "DebitOrCreditIndicator",
      },
      {
        length: 1,
        name: "DefaultGLUsedIndicator",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1019": {
    name: "MobileFuelRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 30,
        name: "CustomerName",
      },
      {
        length: 17,
        name: "CustomerAccountNumber",
      },
      {
        length: 30,
        name: "FuelingLocationName",
      },
      {
        length: 30,
        name: "FuelingLocationCity",
      },
      {
        length: 3,
        name: "FuelingLocationStateProvince",
      },
      {
        length: 10,
        name: "FuelingLocationZipCodePostalCode",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1020": {
    name: "PropaneRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 30,
        name: "CustomerName",
      },
      {
        length: 17,
        name: "CustomerAccountNumber",
      },
      {
        length: 30,
        name: "FuelingLocationName",
      },
      {
        length: 30,
        name: "FuelingLocationCity",
      },
      {
        length: 3,
        name: "FuelingLocationStateProvince",
      },
      {
        length: 10,
        name: "FuelingLocationZipCodePostalCode",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1021": {
    name: "TempServices1",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 1,
        name: "CreditDebit",
      },
      {
        length: 1,
        name: "BillingType",
      },
      {
        length: 25,
        name: "CustomerCode",
      },
      {
        length: 15,
        name: "CommodityCode",
      },
      {
        length: 40,
        name: "EmployeeTempNameID",
      },
      {
        length: 30,
        name: "EmployeeSocialSecurity",
      },
      {
        length: 40,
        name: "JobDescription",
      },
      {
        length: 20,
        name: "JobCode",
      },
      {
        length: 1,
        name: "FlatRateIndicator",
      },
      {
        length: 11,
        type: "N11",
        name: "RegularHoursWorked",
      },
      {
        length: 11,
        type: "N11",
        name: "RegularHoursRate",
      },
      {
        length: 11,
        type: "N11",
        name: "OvertimeHoursWorked",
      },
      {
        length: 11,
        type: "N11",
        name: "OvertimeHoursRate",
      },
      {
        length: 6,
        type: "N6",
        name: "TempStartDate",
      },
      {
        length: 6,
        type: "N6",
        name: "TempWeekEnding",
      },
      {
        length: 40,
        name: "RequestorNameOrID",
      },
      {
        length: 40,
        name: "SupervisorReportsTo",
      },
      {
        length: 20,
        name: "TimeSheetNumber",
      },
      {
        length: 9,
        type: "N9",
        name: "DiscountAmount",
      },
      {
        length: 9,
        type: "N9",
        name: "SubTotalAmount",
      },
      {
        length: 1,
        name: "TaxAmountIndicator1",
      },
      {
        length: 9,
        type: "N9",
        name: "TaxAmount1",
      },
      {
        length: 5,
        type: "N5",
        name: "TaxRate1",
      },
      {
        length: 3,
        name: "TaxTypeIdentifier1",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID1",
      },
      {
        length: 1,
        name: "TaxAmountIndicator2",
      },
      {
        length: 9,
        type: "N9",
        name: "TaxAmount2",
      },
      {
        length: 5,
        type: "N5",
        name: "TaxRate2",
      },
      {
        length: 3,
        name: "TaxTypeIdentifier2",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID2",
      },
      {
        length: 1,
        name: "TaxAmountIndicator3",
      },
      {
        length: 9,
        type: "N9",
        name: "TaxAmount3",
      },
      {
        length: 5,
        type: "N5",
        name: "TaxRate3",
      },
      {
        length: 3,
        name: "TaxTypeIdentifier3",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID3",
      },
      {
        length: 1,
        name: "TaxExemptIndicator",
      },
      {
        length: 9,
        type: "N9",
        name: "TotalTaxAmount",
      },
      {
        length: 1,
        name: "TotalTaxCollectedIndicator",
      },
      {
        length: 3,
        name: "SequenceNumber",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1022": {
    name: "RailRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 1,
        name: "BillingType",
      },
      {
        length: 29,
        name: "PassengerName",
      },
      {
        length: 15,
        name: "TicketNumber",
      },
      {
        length: 8,
        name: "TravelAgencyCode",
      },
      {
        length: 25,
        name: "TravelAgencyName",
      },
      {
        length: 6,
        type: "YYMMDD",
        name: "TravelDate",
      },
      {
        length: 3,
        name: "SequenceNumber",
      },
      {
        length: 9,
        name: "ProcedureID",
      },
      {
        length: 2,
        name: "ServiceType1",
      },
      {
        length: 2,
        name: "ServiceType2",
      },
      {
        length: 17,
        type: "N12",
        name: "ServiceAmount",
      },
      {
        length: 1,
        name: "ServiceAmountSign",
      },
      {
        length: 17,
        type: "N12",
        name: "FullVATGrossAmount",
      },
      {
        length: 1,
        name: "FullVATGrossAmountSign",
      },
      {
        length: 17,
        type: "N12",
        name: "FullVATTaxAmount",
      },
      {
        length: 1,
        name: "FullVATTaxAmountSign",
      },
      {
        length: 17,
        type: "N12",
        name: "HalfVATGrossAmount",
      },
      {
        length: 1,
        name: "HalfVATGrossAmountSign",
      },
      {
        length: 17,
        type: "N12",
        name: "HalfVATTaxAmount",
      },
      {
        length: 1,
        name: "HalfVATTaxAmountSign",
      },
      {
        length: 3,
        type: "N3",
        name: "TrafficCode",
      },
      {
        length: 4,
        type: "N4",
        name: "SampleNumber",
      },
      {
        length: 30,
        name: "StartStation",
      },
      {
        length: 30,
        name: "DestinationStation",
      },
      {
        length: 3,
        name: "GenericCode",
      },
      {
        length: 20,
        name: "GenericNumber",
      },
      {
        length: 3,
        type: "N3",
        name: "GenericOtherCode",
      },
      {
        length: 20,
        name: "GenericOtherNumber",
      },
      {
        length: 3,
        type: "N3",
        name: "ReductionCode",
      },
      {
        length: 10,
        name: "ReductionNumber",
      },
      {
        length: 3,
        type: "N3",
        name: "ReductionOtherCode",
      },
      {
        length: 10,
        name: "ReductionOtherNumber",
      },
      {
        length: 3,
        type: "N3",
        name: "TransportationOtherCode",
      },
      {
        length: 2,
        type: "N2",
        name: "NumberOfAdults",
      },
      {
        length: 2,
        type: "N2",
        name: "NumberOfChildren",
      },
      {
        length: 1,
        name: "ServiceClass",
      },
      {
        length: 40,
        name: "TransportationServiceProvider",
      },
      {
        length: 40,
        name: "TransportationServiceOffered",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1023": {
    name: "Shipping1Record",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 5,
        type: "N5",
        name: "SequenceNumber",
      },
      {
        length: 25,
        name: "CustomerCode",
      },
      {
        length: 15,
        name: "CommodityCode",
      },
      {
        length: 40,
        name: "MiscExpenseDescription_1",
      },
      {
        length: 12,
        type: "N12",
        name: "MiscExpenseAmount_1",
      },
      {
        length: 1,
        name: "MiscExpenseAmountSign_1",
      },
      {
        length: 40,
        name: "MiscExpenseDescription_2",
      },
      {
        length: 12,
        type: "N12",
        name: "MiscExpenseAmount_2",
      },
      {
        length: 1,
        name: "MiscExpenseAmountSign_2",
      },
      {
        length: 40,
        name: "MiscExpenseDescription_3",
      },
      {
        length: 12,
        type: "N12",
        name: "MiscExpenseAmount_3",
      },
      {
        length: 1,
        name: "MiscExpenseAmountSign_3",
      },
      {
        length: 40,
        name: "MiscExpenseDescription_4",
      },
      {
        length: 12,
        type: "N12",
        name: "MiscExpenseAmount_4",
      },
      {
        length: 1,
        name: "MiscExpenseAmountSign_4",
      },
      {
        length: 40,
        name: "ServiceDescriptorCodes",
      },
      {
        length: 40,
        name: "TrackingNumberOrPickupNumber",
      },
      {
        length: 12,
        type: "N12",
        name: "ShippingNetAmount",
      },
      {
        length: 1,
        name: "ShippingNetSign",
      },
      {
        length: 12,
        type: "N12",
        name: "IncentiveAmount",
      },
      {
        length: 1,
        name: "IncentiveAmountSign",
      },
      {
        length: 6,
        type: "N6",
        name: "PickupDate",
      },
      {
        length: 6,
        type: "N6",
        name: "DeliveryDate",
      },
      {
        length: 6,
        type: "N6",
        name: "NumberOfPackages",
      },
      {
        length: 12,
        name: "PackageWeight",
      },
      {
        length: 3,
        name: "UnitOfMeasure",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1024": {
    name: "TravelRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 6,
        name: "CustomIdentifierType",
      },
      {
        length: 76,
        name: "CustomIdentifierDetail",
      },
      {
        length: 4,
        name: "TravelAgencySequenceNumber",
      },
      {
        length: 12,
        type: "N12",
        name: "TravelAgencyFeeAmount",
      },
      {
        length: 1,
        name: "TravelAgencyFeeAmountSign",
      },
      {
        length: 12,
        type: "N12",
        name: "TravelAgencyFeeAmountRate",
      },
      {
        length: 16,
        name: "TravelAgencyFeeDescription",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1025": {
    name: "HealthCareRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 35,
        name: "ItemDescription",
      },
      {
        length: 18,
        type: "N18",
        name: "ItemQuantity",
      },
      {
        length: 1,
        name: "ItemQuantityExponent",
      },
      {
        length: 18,
        type: "N18",
        name: "UnitPrice",
      },
      {
        length: 1,
        name: "UnitPriceExponent",
      },
      {
        length: 1,
        name: "HealthcareEligibleStatusIndicator",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1026": {
    name: "PaymentRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 25,
        name: "PayerNameUserID",
      },
      {
        length: 30,
        name: "PayerAddress",
      },
      {
        length: 25,
        name: "PayerCity",
      },
      {
        length: 3,
        name: "PayerStateProvinceCode",
      },
      {
        length: 3,
        name: "PayerCountryCode",
      },
      {
        length: 10,
        name: "PayerPostalCode",
      },
      {
        length: 6,
        type: "N6",
        name: "DateOfFundsRequested",
      },
      {
        length: 24,
        name: "RecipientNameSeller",
      },
      {
        length: 6,
        type: "N6",
        name: "DateOfAnticipatedReceiptOfFunds",
      },
      {
        length: 19,
        name: "AdditionalTraceReferenceNumberUsedByCardAcceptor",
      },
      {
        length: 15,
        name: "AdditionalTransactionDescriptionData",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1027": {
    name: "EInvoiceTransaction1Record",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 5,
        type: "N5",
        name: "SequenceNumber",
      },
      {
        length: 25,
        name: "InvoiceNumber",
      },
      {
        length: 6,
        type: "N6",
        name: "InvoiceDate",
      },
      {
        length: 6,
        type: "N6",
        name: "InvoiceCreationDate",
      },
      {
        length: 6,
        type: "N6",
        name: "InvoiceCreationTime",
      },
      {
        length: 40,
        name: "TransactionSupplementalData1Description_1",
      },
      {
        length: 40,
        name: "TransactionSupplementalData1_1",
      },
      {
        length: 4,
        name: "TransactionSupplementalData1Code_1",
      },
      {
        length: 40,
        name: "TransactionSupplementalData1Description_2",
      },
      {
        length: 40,
        name: "TransactionSupplementalData1_2",
      },
      {
        length: 4,
        name: "TransactionSupplementalData1Code_2",
      },
      {
        length: 40,
        name: "TransactionSupplementalData1Description_3",
      },
      {
        length: 40,
        name: "TransactionSupplementalData1_3",
      },
      {
        length: 4,
        name: "TransactionSupplementalData1Code_3",
      },
      {
        length: 40,
        name: "TransactionSupplementalData1Description_4",
      },
      {
        length: 40,
        name: "TransactionSupplementalData1_4",
      },
      {
        length: 4,
        name: "TransactionSupplementalData1Code_4",
      },
      {
        length: 40,
        name: "TransactionSupplementalData1Description_5",
      },
      {
        length: 40,
        name: "TransactionSupplementalData1_5",
      },
      {
        length: 4,
        name: "TransactionSupplementalData1Code_5",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "1028": {
    name: "EInvoiceParty1",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 5,
        type: "N5",
        name: "SequenceNumber",
      },
      {
        length: 2,
        name: "PartyIdentification",
      },
      {
        length: 40,
        name: "PartyName1",
      },
      {
        length: 40,
        name: "PartyName2",
      },
      {
        length: 40,
        name: "PartyName3",
      },
      {
        length: 40,
        name: "PartyAddress1",
      },
      {
        length: 40,
        name: "PartyAddress2",
      },
      {
        length: 40,
        name: "PartyAddress3",
      },
      {
        length: 40,
        name: "PartyAddress4",
      },
      {
        length: 40,
        name: "PartyAddress5",
      },
      {
        length: 40,
        name: "PartyAddress6",
      },
      {
        length: 25,
        name: "PartyCity",
      },
      {
        length: 3,
        name: "PartyStateProvince",
      },
      {
        length: 3,
        name: "PartyCountryCode",
      },
      {
        length: 15,
        name: "PartyPostalCode",
      },
      {
        length: 1,
        name: "PartyContactDescriptor_2",
      },
      {
        length: 60,
        name: "PartyContactInformation_2",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "2001": {
    name: "SubSummaryRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 17,
        type: "N12",
        name: "GrossTransactionAmount",
      },
      {
        length: 10,
        name: "TenantId",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "2006": {
    name: "ProductDetailDiscountRebateRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 1,
        name: "CreditOrDebit",
      },
      {
        length: 15,
        name: "ProductCode",
      },
      {
        length: 35,
        name: "ProductDescription",
      },
      {
        length: 2,
        name: "ComdataDRPriority",
      },
      {
        length: 4,
        name: "ComdataDRGroup",
      },
      {
        length: 15,
        name: "ComdataDRGroupDescription",
      },
      {
        length: 1,
        name: "ComdataRateMeasureDiscountType",
      },
      {
        length: 7,
        type: "N1",
        name: "ComdataDRRate",
      },
      {
        length: 1,
        name: "ComdataDRRateType",
      },
      {
        length: 1,
        name: "ComdataDRIndicator",
      },
      {
        length: 9,
        type: "N7",
        name: "ComdataDRAmount",
      },
      {
        length: 1,
        name: "DisbursementMethod",
      },
      {
        length: 1,
        name: "DRClass",
      },
      {
        length: 5,
        name: "SequenceNumber",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "2009": {
    name: "Hotel2Record",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 12,
        type: "N12",
        name: "LodgingTotalTaxAmountLodgingTotalTaxAmount",
      },
      {
        length: 1,
        name: "LodgingTotalTaxAmountLodgingTotalTaxAmountSign",
      },
      {
        length: 1,
        name: "TotalTaxCollectedIndicator",
      },
      {
        length: 2,
        name: "CarrierCode",
      },
      {
        length: 5,
        name: "FlightNumber",
      },
      {
        length: 12,
        type: "N12",
        name: "TotalCharges",
      },
      {
        length: 1,
        name: "TotalChargesSign",
      },
      {
        length: 12,
        type: "N12",
        name: "TotalNonRoomCharges",
      },
      {
        length: 1,
        name: "TotalNonRoomChargesSign",
      },
      {
        length: 12,
        type: "N12",
        name: "TotalAmountChargedOnCreditCard",
      },
      {
        length: 1,
        name: "TotalAmtChargedOnCreditCardSign",
      },
      {
        length: 12,
        type: "N12",
        name: "RoomServiceCharges",
      },
      {
        length: 1,
        name: "RoomServiceChargesSign",
      },
      {
        length: 12,
        type: "N12",
        name: "LoungeBarCharges",
      },
      {
        length: 1,
        name: "LoungeBarChargesSign",
      },
      {
        length: 12,
        type: "N12",
        name: "TransportationCharges",
      },
      {
        length: 1,
        name: "TransportationChargesSign",
      },
      {
        length: 12,
        type: "N12",
        name: "GratuityCharges",
      },
      {
        length: 1,
        name: "GratuityChargesSign",
      },
      {
        length: 12,
        type: "N12",
        name: "ConferenceRoomCharges",
      },
      {
        length: 1,
        name: "ConferenceRoomChargesSign",
      },
      {
        length: 12,
        type: "N12",
        name: "AudioVisualCharges",
      },
      {
        length: 1,
        name: "AudioVisualChargesSign",
      },
      {
        length: 12,
        type: "N12",
        name: "BanquetCharges",
      },
      {
        length: 1,
        name: "BanquetChargesSign",
      },
      {
        length: 12,
        type: "N12",
        name: "InternetAccessCharges",
      },
      {
        length: 1,
        name: "InternetAccessChargesSign",
      },
      {
        length: 12,
        type: "N12",
        name: "EarlyDepartureCharges",
      },
      {
        length: 1,
        name: "EarlyDepartureChargesSign",
      },
      {
        length: 40,
        name: "GuestName",
      },
      {
        length: 25,
        name: "GuestNumber",
      },
      {
        length: 20,
        name: "CustomerVatNumber",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "2011": {
    name: "CorpPurchaseSummaryRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 1,
        name: "CreditOrDebit",
      },
      {
        length: 1,
        name: "BillingType",
      },
      {
        length: 36,
        name: "AuthorizedContactName",
      },
      {
        length: 17,
        name: "AuthorizedContactPhoneNumber",
      },
      {
        length: 60,
        name: "MerchantEmailAddress",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "2015": {
    name: "Airline2Record",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 88,
        name: "FareBlock1",
      },
      {
        length: 88,
        name: "FareBlock2",
      },
      {
        length: 88,
        name: "FareBlock3",
      },
      {
        length: 88,
        name: "FareBlock4",
      },
      {
        length: 3,
        name: "TravelAgencyProductCode",
      },
      {
        length: 1,
        name: "TMCISMerchant",
      },
      {
        length: 15,
        name: "OriginalIssueTicketNumber",
      },
      {
        length: 15,
        name: "ExchangeTicketNumber",
      },
      {
        length: 10,
        name: "TMCClientAccountNumber",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "2021": {
    name: "TempServices2",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 3,
        type: "N3",
        name: "SequenceNumber",
      },
      {
        length: 40,
        name: "MiscellaneousExpense_1_Desc",
      },
      {
        length: 12,
        type: "N12",
        name: "MiscellaneousExpense_1_Amount",
      },
      {
        length: 1,
        name: "MiscellaneousExpense_1_Sign",
      },
      {
        length: 40,
        name: "MiscellaneousExpense_2_Desc",
      },
      {
        length: 12,
        type: "N12",
        name: "MiscellaneousExpense_2_Amount",
      },
      {
        length: 1,
        name: "MiscellaneousExpense_2_Sign",
      },
      {
        length: 40,
        name: "MiscellaneousExpense_3_Desc",
      },
      {
        length: 12,
        type: "N12",
        name: "MiscellaneousExpense_3_Amount",
      },
      {
        length: 1,
        name: "MiscellaneousExpense_3_Sign",
      },
      {
        length: 40,
        name: "MiscellaneousExpense_4_Desc",
      },
      {
        length: 12,
        type: "N12",
        name: "MiscellaneousExpense_4_Amount",
      },
      {
        length: 1,
        name: "MiscellaneousExpense_4_Sign",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "2023": {
    name: "Shipping2Record",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 5,
        type: "N5",
        name: "SequenceNumber",
      },
      {
        length: 1,
        name: "BillingType",
      },
      {
        length: 1,
        name: "DeliveryPartyDescriptor_1",
      },
      {
        length: 60,
        name: "DeliveryPartyContactInformation_1",
      },
      {
        length: 1,
        name: "DeliveryPartyDescriptor_2",
      },
      {
        length: 60,
        name: "DeliveryPartyContactInformation_2",
      },
      {
        length: 1,
        name: "DeliveryPartyDescriptor_3",
      },
      {
        length: 60,
        name: "DeliveryPartyContactInformation_3",
      },
      {
        length: 1,
        name: "DeliveryPartyDescriptor_4",
      },
      {
        length: 60,
        name: "DeliveryPartyContactInformation_4",
      },
      {
        length: 1,
        name: "DeliveryPartyDescriptor_5",
      },
      {
        length: 60,
        name: "DeliveryPartyContactInformation_5",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "2027": {
    name: "EInvoiceTransaction2Record",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 5,
        type: "N5",
        name: "SequenceNumber",
      },
      {
        length: 40,
        name: "TransactionSupplementalData1Description_6",
      },
      {
        length: 40,
        name: "TransactionSupplementalData1_6",
      },
      {
        length: 4,
        name: "TransactionSupplementalData1Code_6",
      },
      {
        length: 40,
        name: "TransactionSupplementalData1Description_7",
      },
      {
        length: 40,
        name: "TransactionSupplementalData1_7",
      },
      {
        length: 4,
        name: "TransactionSupplementalData1Code_7",
      },
      {
        length: 40,
        name: "TransactionSupplementalData1Description_8",
      },
      {
        length: 40,
        name: "TransactionSupplementalData1_8",
      },
      {
        length: 4,
        name: "TransactionSupplementalData1Code_8",
      },
      {
        length: 40,
        name: "TransactionSupplementalData2Description_1",
      },
      {
        length: 40,
        name: "TransactionSupplementalData2_1",
      },
      {
        length: 4,
        name: "TransactionSupplementalData2Code_1",
      },
      {
        length: 40,
        name: "TransactionSupplementalData2Description_2",
      },
      {
        length: 40,
        name: "TransactionSupplementalData2_2",
      },
      {
        length: 4,
        name: "TransactionSupplementalData2Code_2",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "2028": {
    name: "EInvoiceParty2",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 5,
        type: "N5",
        name: "SequenceNumber",
      },
      {
        length: 1,
        name: "PartyContactDescriptor_2",
      },
      {
        length: 60,
        name: "PartyContactInformation_2",
      },
      {
        length: 1,
        name: "PartyContactDescriptor_3",
      },
      {
        length: 60,
        name: "PartyContactInformation_3",
      },
      {
        length: 1,
        name: "PartyContactDescriptor_4",
      },
      {
        length: 60,
        name: "PartyContactInformation_4",
      },
      {
        length: 1,
        name: "PartyContactDescriptor_5",
      },
      {
        length: 60,
        name: "PartyContactInformation_5",
      },
      {
        length: 1,
        name: "PartyNatureOfFiling",
      },
      {
        length: 40,
        name: "PartySupplementalData1Description_1",
      },
      {
        length: 40,
        name: "PartySupplementalData1_1",
      },
      {
        length: 4,
        name: "PartySupplementalData1Code_1",
      },
      {
        length: 40,
        name: "PartySupplementalData1Description_2",
      },
      {
        length: 40,
        name: "PartySupplementalData1_2",
      },
      {
        length: 4,
        name: "PartySupplementalData1Code_2",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "3006": {
    name: "ProductDetail3",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 5,
        type: "N5",
        name: "SequenceNumber",
      },
      {
        length: 6,
        type: "N6",
        name: "ShipDate",
      },
      {
        length: 6,
        type: "N6",
        name: "OrderDate",
      },
      {
        length: 40,
        type: "N40",
        name: "MedServiceHiNum",
      },
      {
        length: 40,
        name: "ContactNumber",
      },
      {
        length: 1,
        name: "MedSerivePriceAdj",
      },
      {
        length: 2,
        name: "MedServiceProdNum",
      },
      {
        length: 1,
        name: "ZeroCostIndicator",
      },
      {
        length: 17,
        name: "UniqueVAT",
      },
      {
        length: 15,
        name: "CustomerID",
      },
    ],
  },
  "3009": {
    name: "Hotel3Record",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 3,
        name: "OtherServices1OtherServicesCode",
      },
      {
        length: 12,
        type: "N12",
        name: "OtherServices1OtherServicesAmount",
      },
      {
        length: 1,
        name: "OtherServices1OtherServicesSign",
      },
      {
        length: 3,
        name: "OtherServices2OtherServicesCode",
      },
      {
        length: 12,
        type: "N12",
        name: "OtherServices2OtherServicesAmount",
      },
      {
        length: 1,
        name: "OtherServices2OtherServicesSign",
      },
      {
        length: 3,
        name: "OtherServices3OtherServicesCode",
      },
      {
        length: 12,
        type: "N12",
        name: "OtherServices3OtherServicesAmount",
      },
      {
        length: 1,
        name: "OtherServices3OtherServicesSign",
      },
      {
        length: 3,
        name: "OtherServices4OtherServicesCode",
      },
      {
        length: 12,
        type: "N12",
        name: "OtherServices4OtherServicesAmount",
      },
      {
        length: 1,
        name: "OtherServices4OtherServicesSign",
      },
      {
        length: 3,
        name: "OtherServices5OtherServicesCode",
      },
      {
        length: 12,
        type: "N12",
        name: "OtherServices5OtherServicesAmount",
      },
      {
        length: 1,
        name: "OtherServices5OtherServicesSign",
      },
      {
        length: 3,
        name: "OtherServices6OtherServicesCode",
      },
      {
        length: 12,
        type: "N12",
        name: "OtherServices6OtherServicesAmount",
      },
      {
        length: 1,
        name: "OtherServices6OtherServicesSign",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "3023": {
    name: "Shipping3Record",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 5,
        type: "N5",
        name: "SequenceNumber",
      },
      {
        length: 50,
        name: "ShippingPartyName_1",
      },
      {
        length: 50,
        name: "ShippingPartyName_2",
      },
      {
        length: 50,
        name: "ShippingPartyName_3",
      },
      {
        length: 50,
        name: "ShippingPartyAddress_1",
      },
      {
        length: 50,
        name: "ShippingPartyAddress_2",
      },
      {
        length: 50,
        name: "ShippingPartyAddress_3",
      },
      {
        length: 50,
        name: "ShippingPartyAddress_4",
      },
      {
        length: 50,
        name: "ShippingPartyAddress_5",
      },
      {
        length: 50,
        name: "ShippingPartyAddress_6",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "3027": {
    name: "EInvoiceTransaction3Record",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 5,
        type: "N5",
        name: "SequenceNumber",
      },
      {
        length: 40,
        name: "TransactionSupplementalData2Description_3",
      },
      {
        length: 40,
        name: "TransactionSupplementalData2_3",
      },
      {
        length: 4,
        name: "TransactionSupplementalData2Code_3",
      },
      {
        length: 40,
        name: "TransactionSupplementalData2Description_4",
      },
      {
        length: 40,
        name: "TransactionSupplementalData2_4",
      },
      {
        length: 4,
        name: "TransactionSupplementalData2Code_4",
      },
      {
        length: 40,
        name: "TransactionSupplementalData2Description_5",
      },
      {
        length: 40,
        name: "TransactionSupplementalData2_5",
      },
      {
        length: 4,
        name: "TransactionSupplementalData2Code_5",
      },
      {
        length: 40,
        name: "TransactionSupplementalData2Description_6",
      },
      {
        length: 40,
        name: "TransactionSupplementalData2_6",
      },
      {
        length: 4,
        name: "TransactionSupplementalData2Code_6",
      },
      {
        length: 40,
        name: "TransactionSupplementalData2Description_7",
      },
      {
        length: 40,
        name: "TransactionSupplementalData2_7",
      },
      {
        length: 4,
        name: "TransactionSupplementalData2Code_7",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "3028": {
    name: "EInvoiceParty3",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 5,
        type: "N5",
        name: "SequenceNumber",
      },
      {
        length: 40,
        name: "PartySupplementalData1Description_3",
      },
      {
        length: 40,
        name: "PartySupplementalData1_3",
      },
      {
        length: 4,
        name: "PartySupplementalData1Code_3",
      },
      {
        length: 40,
        name: "PartySupplementalData1Description_4",
      },
      {
        length: 40,
        name: "PartySupplementalData1_4",
      },
      {
        length: 4,
        name: "PartySupplementalData1Code_4",
      },
      {
        length: 40,
        name: "PartySupplementalData1Description_5",
      },
      {
        length: 40,
        name: "PartySupplementalData1_5",
      },
      {
        length: 4,
        name: "PartySupplementalData1Code_5",
      },
      {
        length: 40,
        name: "PartySupplementalData1Description_6",
      },
      {
        length: 40,
        name: "PartySupplementalData1_6",
      },
      {
        length: 4,
        name: "PartySupplementalData1Code_6",
      },
      {
        length: 40,
        name: "PartySupplementalData1Description_7",
      },
      {
        length: 40,
        name: "PartySupplementalData1_7",
      },
      {
        length: 4,
        name: "PartySupplementalData1Code_7",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "4009": {
    name: "Hotel4Record",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 1,
        name: "DebitOrCredit",
      },
      {
        length: 6,
        name: "PurchaseDate",
      },
      {
        length: 49,
        name: "CustomerCode",
      },
      {
        length: 15,
        name: "ProductCode",
      },
      {
        length: 2,
        name: "ProductCodeQual",
      },
      {
        length: 35,
        name: "ProductCodeDescription",
      },
      {
        length: 12,
        name: "ProductQty",
      },
      {
        length: 12,
        name: "UnitOfMeasure",
      },
      {
        length: 10,
        name: "ProductPrice",
      },
      {
        length: 10,
        name: "GrossTotalCost",
      },
      {
        length: 1,
        name: "DiscountInd",
      },
      {
        length: 9,
        name: "DiscountAmount",
      },
      {
        length: 12,
        name: "ItemDiscountRate",
      },
      {
        length: 15,
        name: "CommodityCode",
      },
      {
        length: 9,
        name: "TotalTaxAmount",
      },
      {
        length: 2,
        name: "SupplyType",
      },
      {
        length: 1,
        name: "TaxExemptInd",
      },
      {
        length: 13,
        name: "VATInvoiceAmount",
      },
      {
        length: 9,
        name: "TotalLineAmount",
      },
      {
        length: 4,
        name: "POLineAmount",
      },
      {
        length: 50,
        name: "SpecialCondition",
      },
      {
        length: 80,
        name: "GeneralText",
      },
      {
        length: 1,
        name: "ZeroCost",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "4023": {
    name: "Shipping4Record",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 5,
        type: "N5",
        name: "SequenceNumber",
      },
      {
        length: 25,
        name: "ShippingPartyCity",
      },
      {
        length: 3,
        name: "ShippingPartySTPROVCode",
      },
      {
        length: 3,
        name: "ShippingPartyCountyCode",
      },
      {
        length: 10,
        name: "ShippingPartyPostalCode",
      },
      {
        length: 1,
        name: "ShippingPartyDescriptor_1",
      },
      {
        length: 60,
        name: "ShippingPartyContactInformation_1",
      },
      {
        length: 1,
        name: "ShippingPartyDescriptor_2",
      },
      {
        length: 60,
        name: "ShippingPartyContactInformation_2",
      },
      {
        length: 1,
        name: "ShippingPartyDescriptor_3",
      },
      {
        length: 60,
        name: "ShippingPartyContactInformation_3",
      },
      {
        length: 1,
        name: "ShippingPartyDescriptor_4",
      },
      {
        length: 60,
        name: "ShippingPartyContactInformation_4",
      },
      {
        length: 1,
        name: "ShippingPartyDescriptor_5",
      },
      {
        length: 60,
        name: "ShippingPartyContactInformation_5",
      },
      {
        length: 25,
        name: "DeliveryPartyCity",
      },
      {
        length: 3,
        name: "DeliveryPartySTPROVCode",
      },
      {
        length: 3,
        name: "DeliveryPartyCountyCode",
      },
      {
        length: 10,
        name: "DeliveryPartyPostalCode",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "4027": {
    name: "EInvoiceTransaction4Record",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 5,
        type: "N5",
        name: "SequenceNumber",
      },
      {
        length: 40,
        name: "TransactionSupplementalData2Description_8",
      },
      {
        length: 40,
        name: "TransactionSupplementalData2_8",
      },
      {
        length: 4,
        name: "TransactionSupplementalData2Code_8",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "4028": {
    name: "EInvoiceParty4",
    fields: [
      {
        length: 4,
        name: "ComdataAcDataAC18AC19",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 5,
        type: "N5",
        name: "SequneceNumber",
      },
      {
        length: 40,
        name: "PartySupplementalData1Description_8",
      },
      {
        length: 40,
        name: "PartySupplementalData1_8",
      },
      {
        length: 4,
        name: "PartySupplementalData1Code_8",
      },
      {
        length: 40,
        name: "PartySupplementalData2Description_1",
      },
      {
        length: 40,
        name: "PartySupplementalData2_1",
      },
      {
        length: 4,
        name: "PartySupplementalData2Code_1",
      },
      {
        length: 40,
        name: "PartySupplementalData2Description_2",
      },
      {
        length: 40,
        name: "PartySupplementalData2_2",
      },
      {
        length: 4,
        name: "PartySupplementalData2Code_2",
      },
      {
        length: 40,
        name: "PartySupplementalData2Description_3",
      },
      {
        length: 40,
        name: "PartySupplementalData2_3",
      },
      {
        length: 4,
        name: "PartySupplementalData2Code_3",
      },
      {
        length: 40,
        name: "PartySupplementalData2Description_4",
      },
      {
        length: 40,
        name: "PartySupplementalData2_4",
      },
      {
        length: 4,
        name: "PartySupplementalData2Code_4",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "5023": {
    name: "Shipping5Record",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 5,
        type: "N5",
        name: "SequenceNumber",
      },
      {
        length: 50,
        name: "DeliveryPartyName_1",
      },
      {
        length: 50,
        name: "DeliveryPartyName_2",
      },
      {
        length: 50,
        name: "DeliveryPartyName_3",
      },
      {
        length: 50,
        name: "DeliveryPartyAddress_1",
      },
      {
        length: 50,
        name: "DeliveryPartyAddress_2",
      },
      {
        length: 50,
        name: "DeliveryPartyAddress_3",
      },
      {
        length: 50,
        name: "DeliveryPartyAddress_4",
      },
      {
        length: 50,
        name: "DeliveryPartyAddress_5",
      },
      {
        length: 50,
        name: "DeliveryPartyAddress_6",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "5028": {
    name: "EInvoiceParty5",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 5,
        type: "N5",
        name: "SequenceNumbe",
      },
      {
        length: 40,
        name: "PartySupplementalData2Description_5",
      },
      {
        length: 40,
        name: "PartySupplementalData2_5",
      },
      {
        length: 4,
        name: "PartySupplementalData2Code_5",
      },
      {
        length: 40,
        name: "PartySupplementalData2Description_6",
      },
      {
        length: 40,
        name: "PartySupplementalData2_6",
      },
      {
        length: 4,
        name: "PartySupplementalData2Code_6",
      },
      {
        length: 40,
        name: "PartySupplementalData2Description_7",
      },
      {
        length: 40,
        name: "PartySupplementalData2_7",
      },
      {
        length: 4,
        name: "PartySupplementalData2Code_7",
      },
      {
        length: 40,
        name: "PartySupplementalData2Description_8",
      },
      {
        length: 40,
        name: "PartySupplementalData2_8",
      },
      {
        length: 4,
        name: "PartySupplementalData2Code_8",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "9006": {
    name: "TaxDetailRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 5,
        type: "N5",
        name: "SequenceNumber",
      },
      {
        length: 1,
        name: "CreditOrDebit",
      },
      {
        length: 12,
        type: "N12",
        name: "TotalTaxAmount",
      },
      {
        length: 1,
        name: "TotalTaxAmountSign",
      },
      {
        length: 1,
        name: "TotalTaxCollectedIndicator",
      },
      {
        length: 6,
        type: "N6",
        name: "TaxAmount1_ExemptFleet",
      },
      {
        length: 6,
        type: "N6",
        name: "TaxAmount2_ExemptFleet",
      },
      {
        length: 1,
        name: "TaxAmountIndicator1",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount1",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate1",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier1",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID1",
      },
      {
        length: 1,
        name: "TaxAmount1Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator2",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount2",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate2",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier2",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID2",
      },
      {
        length: 1,
        name: "TaxAmount2Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator3",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount3",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate3",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier3",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID3",
      },
      {
        length: 1,
        name: "TaxAmount3Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator4",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount4",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate4",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier4",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID4",
      },
      {
        length: 1,
        name: "TaxAmount4Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator5",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount5",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate5",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier5",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID5",
      },
      {
        length: 1,
        name: "TaxAmount5Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator6",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount6",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate6",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier6",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID6",
      },
      {
        length: 1,
        name: "TaxAmount6Sign",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "9009": {
    name: "HotelTaxRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 5,
        type: "N5",
        name: "SequenceNumber",
      },
      {
        length: 1,
        name: "CreditOrDebit",
      },
      {
        length: 12,
        type: "N12",
        name: "TotalTaxAmount",
      },
      {
        length: 1,
        name: "TotalTaxAmountSign",
      },
      {
        length: 1,
        name: "TotalTaxCollectedIndicator",
      },
      {
        length: 6,
        type: "N6",
        name: "TaxAmount1_ExemptFleet",
      },
      {
        length: 6,
        type: "N6",
        name: "TaxAmount2_ExemptFleet",
      },
      {
        length: 1,
        name: "TaxAmountIndicator1",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount1",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate1",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier1",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID1",
      },
      {
        length: 1,
        name: "TaxAmount1Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator2",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount2",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate2",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier2",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID2",
      },
      {
        length: 1,
        name: "TaxAmount2Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator3",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount3",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate3",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier3",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID3",
      },
      {
        length: 1,
        name: "TaxAmount3Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator4",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount4",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate4",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier4",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID4",
      },
      {
        length: 1,
        name: "TaxAmount4Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator5",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount5",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate5",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier5",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID5",
      },
      {
        length: 1,
        name: "TaxAmount5Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator6",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount6",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate6",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier6",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID6",
      },
      {
        length: 1,
        name: "TaxAmount6Sign",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "9010": {
    name: "RentalTaxRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 5,
        type: "N5",
        name: "SequenceNumber",
      },
      {
        length: 1,
        name: "CreditOrDebit",
      },
      {
        length: 12,
        type: "N12",
        name: "TotalTaxAmount",
      },
      {
        length: 1,
        name: "TotalTaxAmountSign",
      },
      {
        length: 1,
        name: "TotalTaxCollectedIndicator",
      },
      {
        length: 6,
        type: "N6",
        name: "TaxAmount1_ExemptFleet",
      },
      {
        length: 6,
        type: "N6",
        name: "TaxAmount2_ExemptFleet",
      },
      {
        length: 1,
        name: "TaxAmountIndicator1",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount1",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate1",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier1",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID1",
      },
      {
        length: 1,
        name: "TaxAmount1Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator2",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount2",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate2",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier2",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID2",
      },
      {
        length: 1,
        name: "TaxAmount2Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator3",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount3",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate3",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier3",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID3",
      },
      {
        length: 1,
        name: "TaxAmount3Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator4",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount4",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate4",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier4",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID4",
      },
      {
        length: 1,
        name: "TaxAmount4Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator5",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount5",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate5",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier5",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID5",
      },
      {
        length: 1,
        name: "TaxAmount5Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator6",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount6",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate6",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier6",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID6",
      },
      {
        length: 1,
        name: "TaxAmount6Sign",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "9011": {
    name: "CorpPurchaseTaxRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 5,
        type: "N5",
        name: "SequenceNumber",
      },
      {
        length: 1,
        name: "CreditOrDebit",
      },
      {
        length: 12,
        type: "N12",
        name: "TotalTaxAmount",
      },
      {
        length: 1,
        name: "TotalTaxAmountSign",
      },
      {
        length: 1,
        name: "TotalTaxCollectedIndicator",
      },
      {
        length: 6,
        type: "N6",
        name: "TaxAmount1_ExemptFleet",
      },
      {
        length: 6,
        type: "N6",
        name: "TaxAmount2_ExemptFleet",
      },
      {
        length: 1,
        name: "TaxAmountIndicator1",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount1",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate1",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier1",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID1",
      },
      {
        length: 1,
        name: "TaxAmount1Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator2",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount2",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate2",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier2",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID2",
      },
      {
        length: 1,
        name: "TaxAmount2Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator3",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount3",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate3",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier3",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID3",
      },
      {
        length: 1,
        name: "TaxAmount3Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator4",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount4",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate4",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier4",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID4",
      },
      {
        length: 1,
        name: "TaxAmount4Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator5",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount5",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate5",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier5",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID5",
      },
      {
        length: 1,
        name: "TaxAmount5Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator6",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount6",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate6",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier6",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID6",
      },
      {
        length: 1,
        name: "TaxAmount6Sign",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "9015": {
    name: "AirlineTaxRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 5,
        type: "N5",
        name: "SequenceNumber",
      },
      {
        length: 1,
        name: "CreditOrDebit",
      },
      {
        length: 12,
        type: "N12",
        name: "TotalTaxAmount",
      },
      {
        length: 1,
        name: "TotalTaxAmountSign",
      },
      {
        length: 1,
        name: "TotalTaxCollectedIndicator",
      },
      {
        length: 6,
        type: "N6",
        name: "TaxAmount1_ExemptFleet",
      },
      {
        length: 6,
        type: "N6",
        name: "TaxAmount2_ExemptFleet",
      },
      {
        length: 1,
        name: "TaxAmountIndicator1",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount1",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate1",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier1",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID1",
      },
      {
        length: 1,
        name: "TaxAmount1Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator2",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount2",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate2",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier2",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID2",
      },
      {
        length: 1,
        name: "TaxAmount2Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator3",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount3",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate3",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier3",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID3",
      },
      {
        length: 1,
        name: "TaxAmount3Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator4",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount4",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate4",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier4",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID4",
      },
      {
        length: 1,
        name: "TaxAmount4Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator5",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount5",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate5",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier5",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID5",
      },
      {
        length: 1,
        name: "TaxAmount5Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator6",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount6",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate6",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier6",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID6",
      },
      {
        length: 1,
        name: "TaxAmount6Sign",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "9021": {
    name: "TempServicesTax",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 5,
        type: "N5",
        name: "SequenceNumber",
      },
      {
        length: 1,
        name: "CreditOrDebit",
      },
      {
        length: 12,
        type: "N12",
        name: "TotalTaxAmount",
      },
      {
        length: 1,
        name: "TotalTaxAmountSign",
      },
      {
        length: 1,
        name: "TotalTaxCollectedIndicator",
      },
      {
        length: 6,
        type: "N6",
        name: "TaxAmount1_ExemptFleet",
      },
      {
        length: 6,
        type: "N6",
        name: "TaxAmount2_ExemptFleet",
      },
      {
        length: 1,
        name: "TaxAmountIndicator1",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount1",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate1",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier1",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID1",
      },
      {
        length: 1,
        name: "TaxAmount1Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator2",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount2",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate2",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier2",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID2",
      },
      {
        length: 1,
        name: "TaxAmount2Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator3",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount3",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate3",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier3",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID3",
      },
      {
        length: 1,
        name: "TaxAmount3Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator4",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount4",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate4",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier4",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID4",
      },
      {
        length: 1,
        name: "TaxAmount4Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator5",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount5",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate5",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier5",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID5",
      },
      {
        length: 1,
        name: "TaxAmount5Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator6",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount6",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate6",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier6",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID6",
      },
      {
        length: 1,
        name: "TaxAmount6Sign",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "9023": {
    name: "ShippingTaxRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionIdentifier",
      },
      {
        length: 5,
        type: "N5",
        name: "SequenceNumber",
      },
      {
        length: 1,
        name: "CreditOrDebit",
      },
      {
        length: 12,
        type: "N12",
        name: "TotalTaxAmount",
      },
      {
        length: 1,
        name: "TotalTaxAmountSign",
      },
      {
        length: 1,
        name: "TotalTaxCollectedIndicator",
      },
      {
        length: 6,
        type: "N6",
        name: "TaxAmount1_ExemptFleet",
      },
      {
        length: 6,
        type: "N6",
        name: "TaxAmount2_ExemptFleet",
      },
      {
        length: 1,
        name: "TaxAmountIndicator1",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount1",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate1",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier1",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID1",
      },
      {
        length: 1,
        name: "TaxAmount1Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator2",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount2",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate2",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier2",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID2",
      },
      {
        length: 1,
        name: "TaxAmount2Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator3",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount3",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate3",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier3",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID3",
      },
      {
        length: 1,
        name: "TaxAmount3Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator4",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount4",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate4",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier4",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID4",
      },
      {
        length: 1,
        name: "TaxAmount4Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator5",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount5",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate5",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier5",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID5",
      },
      {
        length: 1,
        name: "TaxAmount5Sign",
      },
      {
        length: 1,
        name: "TaxAmountIndicator6",
      },
      {
        length: 12,
        type: "N10",
        name: "TaxAmount6",
      },
      {
        length: 10,
        type: "N5",
        name: "TaxRate6",
      },
      {
        length: 2,
        name: "TaxTypeIdentifier6",
      },
      {
        length: 20,
        name: "CardAcceptorTaxID6",
      },
      {
        length: 1,
        name: "TaxAmount6Sign",
      },
      {
        length: 14,
        name: "CustomerID",
      },
    ],
  },
  "9999": {
    name: "TrailerRecord",
    fields: [
      {
        length: 4,
        name: "RecordIdentifier",
      },
      {
        length: 14,
        type: "L0",
        name: "AccountCode",
      },
      {
        length: 30,
        name: "AccountName",
      },
      {
        length: 6,
        type: "YYMMDD",
        name: "ProcessDate",
      },
      {
        length: 6,
        type: "YYMMDD",
      },
      {
        length: 6,
        type: "YYMMDD",
        name: "PostDate",
      },
      {
        length: 4,
        name: "FileType",
      },
      {
        length: 7,
        type: "N7",
        name: "TransactionCount",
      },
      {
        length: 7,
        type: "N7",
        name: "RecordCount",
      },
      {
        length: 11,
        type: "N9",
        name: "USDSpendRepresentedInBaseBillingCurrency",
      },
      {
        length: 1,
        name: "USDSpendRepresentedInBaseBillingCurrencyIndicator",
      },
      {
        length: 11,
        type: "N9",
        name: "NonUSDSpendRepresentedInBaseBillingCurrency",
      },
      {
        length: 1,
        name: "NonUSDSpendRepresentedInBaseBillingCurrencyIndicator",
      },
    ],
  },
};
