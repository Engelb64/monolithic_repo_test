import { useCallback, useMemo } from "react";

import { useFlag } from "@core/feature-flags/clients";
import { cn } from "@core/ui/lib/utils";

import type { User } from "../../services/rest/users/users";
import { CardHolderSelection } from "./inputs/CardHolderSelection";
import { CustomizeCardName } from "./inputs/CustomizeCardName";
import type { CardHolder, CardHolderCustomData, OptionValue, ValidationErrors } from "./types";
import { getCardHolderFullName } from "./utils";

type CardHolderSectionProps = {
  displayOption: "cardHolderSelection" | "customizeCardName" | "both";
  isCardholderEditable: boolean;
  isCustomNameChecked: boolean;
  isLoading: boolean;
  onChange: (cardHolderData: CardHolder | CardHolderCustomData) => void;
  setIsCustomNameChecked: (checked: boolean) => void;
  validationErrors: Pick<ValidationErrors, "cardholder" | "firstName" | "lastName">;
  cardHolder?: CardHolder;
  users?: User[];
};

export const CardHolderSection = ({
  validationErrors,
  isCustomNameChecked,
  setIsCustomNameChecked,
  onChange,
  users,
  isLoading,
  cardHolder,
  isCardholderEditable,
  displayOption = "both",
}: CardHolderSectionProps) => {
  const hasAdvancedCardControls = useFlag("release-advanced-card-controls-and-templates");

  const options: OptionValue[] = useMemo(() => {
    if (!users) return [];
    return users
      .filter((userItem) => !userItem?.loginRestricted)
      .map(({ ID, fullName, firstName, lastName, billingAddress }) => ({
        value: fullName,
        label: getCardHolderFullName({
          cardHolderFirstName: firstName,
          cardHolderLastName: lastName,
          cardHolderFullName: fullName,
        }),
        firstName,
        lastName,
        ID,
        billingAddress,
      }));
  }, [users]);

  const handleUpdateCardHolderCustomName = useCallback(
    (field: keyof CardHolderCustomData, value: string) => {
      onChange({
        [field]: value,
      });
    },
    [onChange],
  );
  return (
    <div
      className={cn(
        hasAdvancedCardControls
          ? "w-full"
          : "flex flex-col items-start gap-3.5 self-stretch rounded-lg border border-solid border-neutrals-200 bg-neutrals-100 px-4 py-3.5",
      )}
    >
      {(displayOption === "cardHolderSelection" || displayOption === "both") && (
        <CardHolderSelection
          errorMessage={validationErrors.cardholder}
          isLoading={isLoading}
          options={options}
          cardHolder={cardHolder}
          setCardHolder={onChange}
          isCardholderEditable={isCardholderEditable}
        />
      )}
      {(displayOption === "customizeCardName" || displayOption === "both") && (
        <CustomizeCardName
          isCustomNameChecked={isCustomNameChecked}
          setIsCustomNameChecked={setIsCustomNameChecked}
          validationErrors={validationErrors}
          cardHolder={cardHolder}
          setValue={handleUpdateCardHolderCustomName}
        />
      )}
    </div>
  );
};

export default CardHolderSection;
