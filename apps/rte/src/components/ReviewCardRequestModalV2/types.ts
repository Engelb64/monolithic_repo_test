import type { CardFormat } from "../../common/types";

export type CardRequest = {
  ID: string;
  limit: number;
  requestedFor: {
    ID: string;
    name: string;
  };
  shippingAddress: {
    address: string;
    address2: string;
  };
  status: string;
  cardFormat?: CardFormat;
  firstName?: string;
  lastName?: string;
  processedAt?: string;
  purpose?: string;
};
