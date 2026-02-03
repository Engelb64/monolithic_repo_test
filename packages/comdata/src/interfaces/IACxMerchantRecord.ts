// Disabling sort keys here to follow AC29 spec sheets order instead of alphabetical order
/* eslint-disable typescript-sort-keys/interface */
import type { IACxRecordBase } from "./IACxRecordBase";

// Record ID 1002
export type IACxMerchantRecord = {
  MerchantGroup: string; // Blank if Comdata Direct Transaction; 30001 Fuel; 30002 Maintenance; 30003 Hotels; 30004 Car Rentals; 30005 Airline; 30006 Misc Transportation; 30007 Restaurants 30008 Business Services; 30009 Financial; 30010 Legal and Insurance; 30011 Medical; 30020 Misc
  MasterCardCategoryCodeMCC: string; // Blank if Comdata Transaction
  MerchantMinorityStatus: string; // Description of Minority Status; MasterCard has a table; Only for T&E and Purchasing and Enhanced Mobile Fuel
  MasterCardAcquirer: string; // Blank if Comdata Transaction - Merchant's processor, Acquirer Institution ID used at posting
  MasterCardAcceptor: string; // Blank if Comdata Transaction - Acceptor ID for Posting
  MasterCardTerminal: string; // Blank if Comdata Transaction - Device # from authorization
  MerchantName: string; // Where transaction takes place received from MasterCard - if Comdata Direct comes from SCMM
  MerchantAddress1: string; // Physical Address 1 - If Comdata Direct comes from SCMM
  MerchantAddress2: string; // Physical Address 2 - If Comdata Direct comes from SCMM
  MerchantCity: string; // Where transaction takes place received from MasterCard - if Comdata Direct comes from SCMM
  MerchantPostalCode: string; // NNNNN-NNNN USD or Canadian Format
  MerchantStateOrProvince: string; //
  MerchantChainOrBrand: string; // If Comdata Direct from SCMM, if MasterCard comes from MC tables and MC Brand File
  MerchantCorporateCode: string; // If Comdata Direct from SCMM, None for MasterCard
  MerchantCountryCurrencyCode: string; // US = 840; Canada = 124
  MerchantCode: string; // MC901 if MasterCard, Comdata Direct will be the Merchant location
  MerchantChainBrandDescription: string; // See Above
  MerchantTaxID: string; // MasterCard comes from tables, Comdata Direct will be Blank
  MerchantReferenceNumber: string; // Enhanced Mobile Fuel only
  CorporationVATNumber: string; // VAT=Value added tax - Comes from Fuel Batch
  MerchantVATNumber: string; // VAT=Value added tax - Comes from Fuel Batch
  CustomerVatNumber: string; // VAT=Value added tax - Comes from Fuel Batch
  MerchantCustomerName: string; // Merchant-assigned customer name - Enhanced Mobile Fuel
  MerchantCustomerAccountNumber: string; // Merchant-assigned customer account number - Enhanced Mobile Fuel
  MarketerID: string; // Comdata Assigned Marketer Group Code
  MarketerName: string; // Comdata Assigned Marketer Group Description
  FirstPresentmentAcceptorId: string; // May differ from [MasterCard Acceptor] above, # used on First Presentment for payment.
  FuelLoc24Hours: string; //
  FuelLoc18Wheel: string; //
  FuelLocDiesel: string; //
  FuelLocInterStateExit: string; //
  FuelLocConverienceStore: string; //
  FuelLocRestraurant: string; //
  FuelLocHotel: string; //
  FuelLocShower: string; //
  FuelLocVehicleMaint: string; //
  FuelLocCarWash: string; // Comdata - Ac Data AC18/AC19
  FuelLocAVFuel: string; //
  FuelLocMarineFuel: string; //
  FuelLocAltFuel: string; //
  FuelLocPATP: string; //
  OilCompanyBrand: string; //
  CardAccpTaxProvider: string; //
  Latitude: string; // +000.000000 or -000.000000
  Longitude: string; // +000.000000 or -000.000000
  CardAccpTaxProvider2: string; //
  CustomerID: string; // Left Justified- 5 Numeric -Pack with leading zero if 4 digit cust id.
} & IACxRecordBase;
