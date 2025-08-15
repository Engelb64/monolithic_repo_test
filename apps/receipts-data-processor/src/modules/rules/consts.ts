import { Action, ConditionOperator, LogicalOperator } from "@core/rule-builder";

export type ComplianceConfidenceLevelField = "complianceConfidenceLevel";
export type Penalty = {
  [K in SmartReceiptFields]?: number;
};

export type ConditionsSource = {
  operator: ConditionOperator;
  propertyToCheck: SmartReceiptFields;
  prefix?: PrefixFields;
  value?: number | string | boolean | RegExp;
};

export type RuleActions = {
  operator: Action;
  property: ComplianceConfidenceLevelField;
  value: number;
};

export type Rule = {
  actions: RuleActions[];
  conditions: {
    operator: ConditionOperator;
    property: SmartReceiptFields;
    value: boolean | string | number;
  }[];
  description: string;
  if: LogicalOperator;
};

export type RuleList = Rule[];

export type PrefixFields =
  | "fuelData"
  | "receiptData.fees"
  | "receiptData.taxes"
  | "receiptData.items"
  | "travelData.airfare.flightLegs";
export type SharedFields =
  | "amount"
  | "hasDisallowedMerchant"
  | "transactionDateTime"
  | "merchantData.name"
  | "merchantData.location"
  | "firstName"
  | "last4"
  | "lastName"
  | "level2Data.hotel"
  | "level2Data.rail"
  | "receiptData.totalAmount"
  | "receiptData.totalTaxAmount";

export type ProductsORServicesFields =
  | "description"
  | "grossAmount"
  | "hasValidDescriptions"
  | "price"
  | "quantity"
  | "totalAmount"
  | "receiptData.items"
  | "receiptData.items.price"
  | "receiptData.items.description"
  | "receiptData.items.grossAmount"
  | "receiptData.item.totalTaxAmount"
  | "receiptData.item.totalAmount"
  | "receiptData.items.quantity";

export type ForexFields =
  | "receiptData.forex.originatingCurrency.name"
  | "receiptData.forex.originatingCurrency.amountRaw"
  | "receiptData.forex.originatingCurrency.amountTotal"
  | "receiptData.forex.exchangeRate"
  | "hasValidDescriptions";

export type AirfareFields =
  | "arrivalDate"
  | "arrivalTime"
  | "departureDate"
  | "departureTime"
  | "destinationAirportCode"
  | "destinationAirportName"
  | "flightNumber"
  | "originAirportCode"
  | "originAirportName"
  | "serviceClassName"
  | "receiptData.fees.amount"
  | "travelData.airfare.fees"
  | "travelData.airfare.issueDate"
  | "travelData.airfare.issuingCarrierName"
  | "travelData.airfare.flightLegs.arrivalDate"
  | "travelData.airfare.flightLegs.arrivalTime"
  | "travelData.airfare.flightLegs.departureDate"
  | "travelData.airfare.flightLegs.departureTime"
  | "travelData.airfare.flightLegs.flightNumber"
  | "travelData.airfare.flightLegs.serviceClassName"
  | "travelData.airfare.flightLegs.destinationAirportName"
  | "travelData.airfare.flightLegs.destinationAirportCode"
  | "travelData.airfare.flightLegs.originAirportName"
  | "travelData.airfare.flightLegs.originAirportCode"
  | "travelData.airfare.passengerName";

export type VehicleRentalFields =
  | "travelData.vehicleRental.checkoutDate"
  | "travelData.vehicleRental.rentalAgreementNumber"
  | "travelData.vehicleRental.rentalCompany"
  | "travelData.vehicleRental.rentalLocationCity"
  | "travelData.vehicleRental.rentalLocationCountry"
  | "travelData.vehicleRental.rentalLocationState"
  | "travelData.vehicleRental.returnDate"
  | "travelData.vehicleRental.renterName"
  | "travelData.vehicleRental.returnCity"
  | "travelData.vehicleRental.returnCountry"
  | "travelData.vehicleRental.returnState";

export type FuelFields =
  | "fuelData.type"
  | "fuelData.amount"
  | "fuelData.quantity"
  | "fuelData.unitOfMeasure"
  | "fuelData.unitPrice"
  | "type"
  | "amount"
  | "quantity"
  | "unitOfMeasure"
  | "unitPrice";

// SmartReceiptFields are grouped together by type

export type SmartReceiptFields =
  | SharedFields
  | ProductsORServicesFields
  | ForexFields
  | AirfareFields
  | VehicleRentalFields
  | FuelFields
  | PrefixFields;

export const validFuelDescriptionsRegex = [
  /ULS/i,
  /PUMP/i,
  /D2/i,
  /DS/i,
  /DEF/i,
  /DIESEL/i,
  /ETUN/i,
  /GAS/i,
  /LIQ/i,
  /LS/i,
  /PROPANE/i,
  /UNL/i,
];

export const validZoomDescriptionRegex = [
  /ZOOM ROOMS MONTHLY/i,
  /ZOOM PHONE/i,
  /WEBINAR 500 ANNUAL/i,
  /STANDARD PRO/i,
  /STANDARD BIZ/i,
  /ROOM CONNECTOR/i,
  /OPTIONAL ADD-ON TO BASIC/i,
  /CLOUD RECORDING/i,
  /AUDIO MONTHLY/i,
  /500 PARTICIPANTS MEETING/i,
];

export const placeholderValueTxt = "PLACEHOLDER VALUE";

export const invalidProductDescriptionRegex = [
  /OTHER MISCELLANEOUS TRANS/i,
  /GENERIC PRODUCT/i,
  /MISC OTHER/i,
  /MISC FOOD\/GROC/i,
  /PLACEHOLDER VALUE/i,
  /^PRODUCT$/i,
  /MISCELLANEOUS/i,
  /^PLUS$/i,
];

export const disallowedMCCsRegex = [/^35/, /^36/, /^37/, /^38/, /^39/, /7011/];
export const disallowedMerchantNameRegex = [/lyft/i, /uber/i, /crumbl/i];
export const allowedNonTravelMerchants = [
  { name: /home depot/i, mcc: "5200" },
  { name: /lowe/i, mcc: "5200" },
  { name: /uline/i, mcc: "5964" },
  { name: /target/i, mcc: "5411" },
  { name: /staples/i, mcc: "5943" },
  { name: /staples/i, mcc: "5111" },
  { name: /publix/i, mcc: "5411" },
  { name: /office depot/i, mcc: "5943" },
  { name: /grainger/i, mcc: "5085" },
  { name: /freeman/i, mcc: "7399" },
  { name: /ezcater/i, mcc: "5811" },
  { name: /best buy/i, mcc: "5732" },
  { name: /batteries/i, mcc: "5999" },
  { name: /autozone/i, mcc: "5533" },
  { name: /amazon/i, mcc: "5942" },
  { name: /amazon/i, mcc: "5411" },
  { name: /sendoso/i, mcc: "5734" },
  { name: /claude.ai sub/i, mcc: "5734" },
  { name: /chatGPT subscr/i, mcc: "5734" },
  { name: /vercel/i, mcc: "7372" },
  { name: /github/i, mcc: "7372" },
  { name: /ignite/i, mcc: "7372" },
  { name: /mapbox/i, mcc: "7372" },
  { name: /pandora for business/i, mcc: "7399" },
  { name: /4imprint/i, mcc: "5969" },
  { name: /adobe/i, mcc: "5734" },
  { name: /miro/i, mcc: "7372" },
  { name: /figma/i, mcc: "7372" },
  { name: /toggl/i, mcc: "5734" },
  { name: /smartsheet/i, mcc: "5734" },
  { name: /launchdarkly/i, mcc: "5734" },
  { name: /udemy/i, mcc: "8299" },
  { name: /wistia/i, mcc: "5734" },
  { name: /ark democrat gazette/i, mcc: "5968" },
  { name: /deepnote/i, mcc: "5734" },
  { name: /checkr/i, mcc: "5734" },
  { name: /postman/i, mcc: "5734" },
  { name: /dell/i, mcc: "5045" },
  { name: /moscout/i, mcc: "5815" },
  { name: /momentum/i, mcc: "5734" },
  { name: /klaviyo/i, mcc: "5734" },
  { name: /kudoboard/i, mcc: "5734" },
  { name: /litera microsytems/i, mcc: "5734" },
  { name: /newegg/i, mcc: "5734" },
  { name: /olark.com/i, mcc: "5734" },
  { name: /plate iq/i, mcc: "5734" },
  { name: /slack/i, mcc: "5734" },
  { name: /zendesk/i, mcc: "5734" },
  { name: /zerotier inc/i, mcc: "5734" },
  { name: /zubie/i, mcc: "5734" },
  { name: /airtable.com/i, mcc: "" },
  { name: /zoom.us/i, mcc: "4814" },
  { name: /spotnana trip fee/i, mcc: "4722" },
];
