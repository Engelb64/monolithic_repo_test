export type CardItem = {
  cardProgramInstanceID: string;
  cardReferenceID: string;
  last4: string;
  statusCode: string;
};

export type CardHolder = {
  ID: string;
  billingAddress: {
    address: string;
    city: string;
    postalCode: string;
    state: string;
    address2?: string;
  };
  cardItems: CardItem[];
  fullName: string;
};

export type Merchant = {
  ID: string;
  name: string;
};

export type CustomMenuRendererItems = {
  cardItems?: CardItem[];
};

export type FormValues = {
  amount: number;
  cardHolder: string;
  merchant: string | Merchant;
};
