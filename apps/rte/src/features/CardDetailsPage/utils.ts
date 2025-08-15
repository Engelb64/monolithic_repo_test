import type { Cardholder } from "../../common/types";

export const getAddressFirstLineText = (cardholder: Cardholder) => {
  const { address, address2 } = cardholder.billingAddress;

  return [address, address2].filter((adr) => !!adr).join(", ");
};

export const getAddressSecondLineText = (cardholder: Cardholder) => {
  const { postalCode, city, state } = cardholder.billingAddress;

  return `${city}, ${state} ${postalCode}`;
};

export const getAddressThirdLineText = (cardholder: Cardholder) => {
  const { country } = cardholder.billingAddress;

  return country;
};
