import dayjs from "dayjs";
import gql from "graphql-tag";
import { isString } from "lodash";
import { z } from "zod";

import { useFlag } from "@core/feature-flags/clients";
import type { DropdownOption } from "@core/ui/components/Dropdown";

import type { CardFormat } from "../../common/types";
import {
  internalToValidatorCountryMap,
  validateAddress,
  validatorToInternalCountryMap,
} from "../../common/useGooglePlaces";
import { COUNTRY_LIST } from "../../utils/constants";
import { statesAndProvincesList } from "../../utils/statesAndProvinces";
import type { AddressInput, Countries } from "./types";

export const DATE_FORMAT = "MMMM Do, YYYY";

const countries = ["USA", "CAN"] as const;
const shippingPreferences = ["central", "individual_unverified", "individual_verified"] as const;
const renewalStatus = ["prep", "completed", "none"] as const;

export type Timelines =
  | "ui-did-receive-card"
  | "ui-approaching-new-expiration-admin"
  | "ui-set-shipping-preference-edit"
  | "ui-set-shipping-preference-selection"
  | "ui-new-expiration-detected"
  | "ui-card-renewal-notification"
  | "ui-approaching-new-expiration-spender";

export const countryValidation = z.enum(countries, {
  errorMap: () => ({
    message: "Please choose a valid country",
  }),
});

export const expandedCountryValidation = z
  .string()
  .refine((value) => COUNTRY_LIST.some((country) => country.value === value), {
    message: "Please choose a valid country",
  });

export const statesValidation = z.enum(statesAndProvincesList, {
  errorMap: () => ({ message: "Please choose a valid state or province" }),
});
export const VERIFY_ADDRESS = gql`
  mutation verifyAddress($input: VerifyAddressInput!) {
    verifyAddress(input: $input)
  }
`;

const AddressRefinement = (validateAllCountries = false) => {
  return (data: { country: string; zipCode: string; state?: string }, ctx: z.RefinementCtx) => {
    const { country, zipCode, state } = data;

    if (validateAllCountries && (country === "USA" || country === "CAN")) {
      if (!state) {
        ctx.addIssue({
          path: ["state"],
          message: "Please choose a valid state or province",
          code: "custom",
        });
      } else if (
        !statesAndProvincesList.includes(state as (typeof statesAndProvincesList)[number])
      ) {
        ctx.addIssue({
          path: ["state"],
          message: "Please choose a valid state or province",
          code: "custom",
        });
      }
    }

    if (country === "USA" && !zipCode) {
      ctx.addIssue({
        path: ["zipCode"],
        message: "Please enter a zip code",
        code: "custom",
      });
    } else if (country === "CAN" && !zipCode) {
      ctx.addIssue({
        path: ["zipCode"],
        message: "Please enter a postal code",
        code: "custom",
      });
    } else if (!country && !zipCode) {
      ctx.addIssue({
        path: ["zipCode"],
        message: "Please enter a zip code",
        code: "custom",
      });
    }
  };
};

export const addressSchema = z
  .object({
    line1: z.string().trim().min(1, "Please enter an address line"),
    line2: z.string().trim().optional(),
    city: z.string().trim().min(1, "Please enter a city"),
    state: statesValidation,
    zipCode: z.string().trim(),
    country: countryValidation,
  })
  .superRefine(AddressRefinement(false));

export const expandedAddressSchema = z
  .object({
    line1: z.string().trim().min(1, "Please enter an address line"),
    line2: z.string().trim().optional(),
    city: z.string().trim().min(1, "Please enter a city"),
    state: z.string().trim(),
    zipCode: z.string().trim(),
    country: expandedCountryValidation,
  })
  .superRefine(AddressRefinement(true));

export const getCountryOptions = (expandedCountryList: boolean): DropdownOption<Countries>[] =>
  expandedCountryList
    ? (COUNTRY_LIST as DropdownOption<Countries>[])
    : [
        { label: "United States", value: "USA" },
        { label: "Canada", value: "CAN" },
      ];

export const EXPIRATION_BANNER_TEXT: Record<CardFormat, string> = {
  physical:
    "All cards, including new cards issued, are expiring on {{Date}}. Note that a replacement card with a new CVC and expiry date will arrive after.",
  virtual:
    "All cards, including new cards issued, are expiring on {{Date}}. Note that virtual cards will auto-renew two months before and have a new CVC and expiry date.",
};

export const VC_AUTORENEWAL_BANNER_DETAILS = {
  "ui-card-renewal-notification": {
    title: "Card auto-renews soon",
    text: "This card will be given a new CVC and expiry date two months before it expires. No further action is required at this point.",
    iconName: "CreditCard",
  },
  "ui-new-expiration-detected": {
    title: "Card has been renewed",
    text: "Please update any subscriptions, reoccurring transactions or accounts on file with the new CVC and expiry date.",
    iconName: "Sparkles",
  },
} as const;

export const validateInternally = (formData: AddressInput, useExpandedValidation = false) => {
  const schema = useExpandedValidation ? expandedAddressSchema : addressSchema;
  const result = schema.safeParse(formData);

  if (result.success) return { hasErrors: false };

  const issues = result.error.issues.reduce<Record<string, string>>((acc, issue) => {
    const property = issue.path[0];
    if (isString(property)) acc[property] ??= issue.message;
    return acc;
  }, {});

  return { hasErrors: true, issues };
};

export const useStepEndDate = ({
  type,
  endDaysDefault,
  expirationYYMM,
}: {
  endDaysDefault: number;
  type: Timelines;
  expirationYYMM?: string;
}) => {
  const timeline = useFlag("configure-card-reissuance-timeline");
  const endDaysBefore = timeline?.[type]?.dismiss?.daysBeforeExpiration ?? endDaysDefault;
  const endDate = dayjs(expirationYYMM, "YYMM").utc().endOf("month").subtract(endDaysBefore, "day");

  return endDate;
};

export const getCountriesMap = (expandedCountryList: boolean): Record<string, string> =>
  expandedCountryList
    ? COUNTRY_LIST.reduce(
        (acc, country) => {
          acc[country.label] = country.value;
          return acc;
        },
        {} as Record<string, string>,
      )
    : ({
        Canada: "CAN",
        USA: "USA",
      } as const);

export const shippingPreferencesSchema = z.enum(shippingPreferences);

export const cardProgramSchema = z.array(
  z.object({
    programID: z.string(),
    renewalStatus: z.enum(renewalStatus),
    expirationYYMM: z.string(),
    expirationDate: z.string(),
    isActive: z.boolean(),
    orgID: z.string(),
    shippingPreference: z
      .object({
        lastUpdated: z.string(),
        completedBy: z.array(z.string()),
        preference: shippingPreferencesSchema,
      })
      .optional(),
    centralAddress: z
      .object({
        country: z.enum(countries),
        state: z.string(),
        city: z.string(),
        address1: z.string(),
        address2: z.string().nullable(),
        postalCode: z.string(),
      })
      .optional(),
  }),
);

export const checkSuggestions = async (formData: AddressInput): Promise<AddressInput | null> => {
  const supportedCountries = Object.keys(internalToValidatorCountryMap);
  if (!formData.country || !supportedCountries.includes(formData.country)) {
    return null;
  }

  const {
    result: {
      address: { postalAddress },
    },
  } = await validateAddress({
    regionCode:
      internalToValidatorCountryMap[formData.country as keyof typeof internalToValidatorCountryMap],
    locality: formData.city,
    addressLines: [formData.line1],
  });

  const suggestedAddress = {
    line1: postalAddress.addressLines?.[0] ?? "",
    city: postalAddress.locality ?? "",
    state: postalAddress.administrativeArea ?? ("" as AddressInput["state"]),
    zipCode: postalAddress.postalCode ?? "",
    country: (validatorToInternalCountryMap[postalAddress.regionCode] as Countries) ?? null,
  };

  const isAnyComponentMissing = Object.values(suggestedAddress).some((val) => !val);

  return isAnyComponentMissing
    ? null
    : ({
        ...suggestedAddress,
        line2: formData.line2,
      } as AddressInput);
};

export const bannersSchema = z.object({
  cardReissuance: z.object({
    "ui-did-receive-card": z.boolean(),
    "ui-new-expiration-detected": z.boolean(),
    "ui-card-renewal-notification": z.boolean(),
    "ui-approaching-new-expiration-spender": z.boolean(),
    "ui-approaching-new-expiration-admin": z.boolean(),
    "ui-set-shipping-preference-selection": z.boolean(),
    "ui-set-shipping-preference-edit": z.boolean(),
  }),
});
