export type IGetVirtualCardProfileResponse = {
  availableBalance: number;
  cVC2: string;
  cardNumber: string;
  cardStatus: string;
  cardToken: string;
  cardType: string;
  dollarAmount: number;
  expiryDate: string;
  firstName: string;
  // We will be using these properties to provide some additional data, like userID, bookingID and environment
  gLCode1: string;
  gLCode2: string;
  gLCode3: string;
  lastName: string;
  status: string;
};
