import type { ReactElement, ReactNode } from "react";
import type { z } from "zod";

import type {
  addressSchema,
  bannersSchema,
  countryValidation,
  shippingPreferencesSchema,
  statesValidation,
} from "./cardsExpiration.utils";

export type ShippingPreferences = z.infer<typeof shippingPreferencesSchema>;

export type AddressInput = Omit<z.infer<typeof addressSchema>, "country" | "state"> & {
  country: z.infer<typeof countryValidation> | null;
  state: z.infer<typeof statesValidation> | null;
};

export type AddressInputErrors = Partial<Record<keyof AddressInput, string>>;

// Old: Has original expiration
// ReIssued: Card was reissued and expiration date was updated by expirationYYMM + 4y
// Both: In case an org has some PC that were used, while others weren't
export type CardVersion = "old" | "reissued" | "both";

export type Steps = "selection" | "suggestion" | "unlink" | "review";

export type Step = {
  actions: ReactElement[];
  content: ReactNode;
  title: string;
  description?: string;
  descriptionColor?: string;
};

export type Countries = z.infer<typeof countryValidation>;
export type States = z.infer<typeof statesValidation>;

export type NotificationBanners = z.infer<typeof bannersSchema>;
