import Colors from "@core/ui-legacy/themes/colors";

import type { CardBehavior, CardFormat } from "../../common/types";
import { cardBehaviorEnum } from "../../utils";
import { CARD_TYPE } from "../../utils/constants";
import type { CardHolder } from "./types";

export const text500Color = "#212121";

export const getCardHolderFullName = (
  cardholder?: Pick<
    CardHolder,
    "cardHolderFirstName" | "cardHolderLastName" | "cardHolderFullName"
  >,
): string => {
  if (cardholder?.cardHolderFirstName && cardholder?.cardHolderLastName) {
    return `${cardholder.cardHolderFirstName} ${cardholder.cardHolderLastName}`;
  }
  return cardholder?.cardHolderFullName || "";
};

export const getBorderColor = (isFocused, hasError) => {
  if (hasError) return Colors.danger_red;
  return isFocused ? "#4C7DF0" : "#B9C4D3";
};

export const getSelectStyles = (isError) => ({
  placeholder: (provided: Record<string, unknown>) => ({
    ...provided,
    color: "var(--cen-colors-placeholder-500)",
  }),
  singleValue: (provided: Record<string, unknown>) => ({
    ...provided,
    color: "#000000",
  }),
  control: (provided: Record<string, unknown>, state: Record<string, unknown>) => ({
    ...provided,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: getBorderColor(state.isFocused, isError),
    boxShadow: "none",
    display: "flex",
    padding: "0.375rem 0.75rem",
    alignItems: "center",
    gap: "0.625rem",
    alignSelf: "stretch",
    background: Colors.white,
    borderRadius: "0.25rem",
    width: "18.75rem",
    "&:hover": {
      borderWidth: "1px",
      borderStyle: "solid",
      borderColor: getBorderColor(state.isFocused, isError),
      boxShadow: "none",
    },
  }),
  valueContainer: (provided: Record<string, unknown>) => ({
    ...provided,
    padding: 0,
  }),
  dropdownIndicator: (provided: Record<string, unknown>) => ({
    ...provided,
    padding: 0,
  }),
  input: (provided: Record<string, unknown>) => ({
    ...provided,
    padding: 0,
    margin: 0,
  }),
  indicatorsContainer: (provided: Record<string, unknown>) => ({
    ...provided,
    "svg>path": {
      color: "var(--cen-colors-placeholder-500)",
    },
  }),
});

export const getCardTitle = (cardFormat?: CardFormat, cardBehavior?: CardBehavior) => {
  let cardType = "";
  if (cardFormat === CARD_TYPE.PHYSICAL) {
    cardType = "Physical";
  } else {
    cardType =
      cardBehavior === cardBehaviorEnum.SINGLE_TRANSACTION ? "One-Time Virtual" : "Virtual";
  }
  return cardType;
};

export const VALIDATION_ERRORS = {
  BIG_AMOUNT: "Card limit cannot exceed $9,999,999",
  EMPTY_AMOUNT: "Card limit cannot be less than $1",
  INCORRECT_AMOUNT: "Card limit can not have decimal",
  EMPTY_SELECT_CARDHOLDER: "Please enter cardholder name",
  EMPTY_CUSTOM_FIRST_NAME: "Please enter a first name",
  EMPTY_CUSTOM_LAST_NAME: "Please enter a last name",
  INCORRECT_INPUT_FIRST_NAME: "First name can not have numbers or special symbols",
  INCORRECT_INPUT_LAST_NAME: "Last name can not have numbers or special symbols",
  FIRST_NAME_LENGTH_ERROR: "First name cannot be longer than 15 characters.",
  LAST_NAME_LENGTH_ERROR: "Last name cannot be longer than 20 characters.",
  EMPTY_CARD_LIMIT: "Please enter a limit the card.",
  CARD_LIMIT_ERROR: "Card limit cannot exceed $9,999,999, be less than $1, or contain decimals.",
} as const;
