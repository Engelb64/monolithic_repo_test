export const ORIGINATING_CCY_AMT_RAW_FLD = "fields.forex.originatingCurrency.amountRaw";
export const ORIGINATING_CCY_AMT_TOTAL_FLD = "fields.forex.originatingCurrency.amountTotal";
export const BILLING_CCY_AMT_RAW_FLD = "fields.forex.billingCurrency.amountRaw";
export const BILLING_CCY_AMT_TOTAL_FLD = "fields.forex.billingCurrency.amountTotal";
export const EXCHANGE_RATE_FLD = "fields.forex.exchangeRate";
export const AMOUNT_FLD = "amount";
export const IS_TRAVEL_RELATED_FLD = "fields.travel.isTravelRelated";
export const TRAVELER_ID = "fields.travel.travelerID";
export const EXCLUDED_FIELDS_FROM_CUSTOM_FIELDS = [
  "customFields.distance",
  "customFields.distanceUnits",
  "customFields.level2data",
  "customFields.distanceMode",
];
export const DEFAULT_EXCLUDED_NON_CLEARED_FIELDS_LIST = [
  "fields.mileage.distanceUnits",
  "customFields.distanceUnits",
];
export const EXCLUDED_NON_CLEARED_MILEAGE_FIELDS_LIST = [
  "fields.mileage.distance",
  "fields.mileage.distanceMode",
  "customFields.distanceMode",
  "customFields.distance",
];
