import type { IMerchantAddress } from "./IMerchantAddress";

export type IMerchant = {
  mcc: string;
  address?: IMerchantAddress;
  name?: string;
};
