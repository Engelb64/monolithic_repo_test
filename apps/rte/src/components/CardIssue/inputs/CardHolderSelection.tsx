import Select from "react-select";

import { useFlag } from "@core/feature-flags/clients";
import { Text } from "@core/ui";

import type { CardHolder, OptionValue } from "../types";
import { getCardHolderFullName, getSelectStyles } from "../utils";

type CardHolderSelectionProps = {
  isCardholderEditable: boolean;
  isLoading: boolean;
  options: OptionValue[];
  setCardHolder: (val: CardHolder) => void;
  cardHolder?: CardHolder;
  errorMessage?: string;
};

export const CardHolderSelection = ({
  isLoading,
  options,
  cardHolder,
  setCardHolder,
  errorMessage,
  isCardholderEditable,
}: CardHolderSelectionProps) => {
  const hasAdvancedCardControls = useFlag("release-advanced-card-controls-and-templates");
  const cardholderFullName = getCardHolderFullName(cardHolder);

  return (
    <div className="flex w-[18.75rem] flex-col items-start">
      {!hasAdvancedCardControls && (
        <label htmlFor="cardholder-select" className="text-sm/5 font-bold text-text-500">
          Cardholder*
        </label>
      )}
      {isCardholderEditable ? (
        <Select
          id="cardholder-select"
          inputId="cardholder-select-input"
          placeholder="Select user"
          aria-label={hasAdvancedCardControls ? "Select cardholder" : "Cardholder"}
          isLoading={isLoading}
          options={options}
          styles={getSelectStyles(Boolean(errorMessage))}
          components={{
            IndicatorSeparator: () => null,
          }}
          defaultValue={
            cardHolder?.cardHolderFullName && {
              value: cardHolder.cardHolderFullName,
              label: cardholderFullName,
            }
          }
          onChange={(e: OptionValue) => {
            const { ID, firstName, lastName, value, billingAddress } = e;
            setCardHolder({
              cardHolderID: ID,
              cardHolderFirstName: firstName,
              cardHolderLastName: lastName,
              cardHolderFullName: value,
              billingAddress,
            });
          }}
          tabSelectsValue={false}
          openMenuOnFocus={false}
        />
      ) : (
        <Text>{cardholderFullName}</Text>
      )}
      {errorMessage && (
        <Text variant="subtext" color="danger-600" role="alert" aria-live="polite">
          {errorMessage}
        </Text>
      )}
    </div>
  );
};
