export type IGetCardProfileResponse = {
  cardNumber: string;
  cardProgramID: string;
  cardType: string;
  // phone, residentialPhone or cellNumber?
  cellNumber: string;
  email: string;
  expiryDate: string;
  firstName: string;
  lastName: string;
  status: string;
  DOB?: string;
  billingAddress?: {
    address1: string;
    address2: string;
    address3: string;
    city: string;
    country: string;
    postalCode: string;
    state: string;
  };
  middleName?: string;
  shippingAddress?: {
    address1: string;
    address2: string;
    address3: string;
    city: string;
    country: string;
    postalCode: string;
    state: string;
  };
};
