import type { BookingType } from "..";

export type IMerchant = {
  ID: string;

  /** Additional descriptive keywords to enhance search and other matching */
  keywords: string[];

  /** Default MCC to add signal to OOP expenses */
  mcc: string | null;

  /** formerly known as friendlyName */
  name: string;

  // replaces isCurated
  /** Arbitrary notes used to tell CS where uncurated merchants come from, and for them to leave comments to each other */
  notes: string;

  /** When false, will not show up in user (OOP) searches */
  searchable: boolean;

  airfare?: IAirfareMerchant[];

  // string because some have leading 0
  /** Used for merchants with a generic MCC but are still associated with a booking type  */
  bookingType?: BookingType;

  // These refer to the database record itself and are unlikely to be exposed via an API
  createdDateTime?: string;

  /** @deprecated left over from elasticsearch merchants. almost certainly unused */
  friendlyName?: string;

  group?: IMerchantGroup;

  /** travel-specific merchant data */
  hotel?: IHotelMerchant[];

  lastLogoCheck?: string;
  logoUri?: string;

  /** @deprecated left over from elasticsearch merchants. almost certainly unused */
  merchantCategoryCode?: string;

  /** used to identify old/duplicate merchant IDs that were replaced by this one */
  mergedIDs?: string[];

  updatedDateTime?: string;

  vehicleRental?: IVehicleMerchant[];
};

export type IHotelMerchant = {
  chainCode?: string;
  chainName?: string;
  masterChainCode?: string;
  masterChainName?: string;
  userFriendlyMasterChainName?: string;
};

export type IVehicleMerchant = {
  loyaltyCode?: string;
  loyaltyProgram?: string;
};

export type IAirfareMerchant = {
  IATA?: string;
  ICAO?: string;
  callSign?: string;
  countryCode?: string; // 2 letter code
  isActive?: boolean;
};

// https://stripe.com/guides/merchant-category-codes
// https://www.citibank.com/tts/solutions/commercial-cards/assets/docs/govt/Merchant-Category-Codes.pdf
enum MerchantGroupEnum {
  AgriculturalServices = "Agricultural Services",
  ContractedServices = "Contracted Services",
  TransportationServices = "Transportation Services",
  UtilityServices = "Utility Services",
  RetailOutletServices = "Retail Outlet Services",
  ClothingStores = "Clothing Stores",
  MiscellaneousStores = "Miscellaneous Stores",
  BusinessServices = "Business Services",
  ProfessionalAndMemberServices = "Professional And Member Services",
  GovernmentServices = "Government Services",
}

export type IMerchantGroup = (typeof MerchantGroupEnum)[keyof typeof MerchantGroupEnum];
