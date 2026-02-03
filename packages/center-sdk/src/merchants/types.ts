export type TPostMerchantQuery = {
  nameAndLocation: string;
  merchantCategoryCode?: string;
  merchantCode?: string;
  searchOrgMerchants?: boolean;
  state?: string;
  // transaction ID associated with an expense
  transID?: string;
  zipCode?: string;
};

/**
 * Merchant properties extracted from an ISO 8583 formatted acceptLocation field (aka "name and location", aka "raw name").
 *
 * @see center-sdk#parseMerchantNameAndLocation for how these are extracted
 * @see https://en.wikipedia.org/wiki/ISO_8583#ISO-defined_data_elements_(ver_1987)
 */
export type TParsedMerchantName = {
  /**
   * The facilitator+name extracted from the ISO-8583 formatted acceptLocation property.
   * E.g. `UBER * Uber Eats`
   */
  name: string;
  /**
   * Facilitator portion of the name, if one exists. E.g. `UBER`
   */
  facilitatorName?: string;
  /**
   * Location extracted from the end of the ISO-8583 string. This will usually be truncated city/state,
   * or occasionally a phone number or URL.
   */
  location?: string;
  /**
   * MCC, if provided to parseMerchantNameAndLocation
   */
  mcc?: string;
  /**
   * Submerchant portion of the name. E.g. `Uber Eats`
   */
  submerchantName?: string;
};
