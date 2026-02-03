import { Switch, Text } from "@core/ui";

import type { CardHolderCustomData, ValidationErrors } from "../types";
import { CardNameInput } from "./CardNameInput";

type CustomizeCardNameProps = {
  isCustomNameChecked: boolean;
  setIsCustomNameChecked: (checked: boolean) => void;
  setValue: (field: keyof CardHolderCustomData, value: string) => void;
  validationErrors: Pick<ValidationErrors, "firstName" | "lastName">;
  cardHolder?: CardHolderCustomData;
};

export const CustomizeCardName = ({
  setValue,
  validationErrors,
  isCustomNameChecked,
  setIsCustomNameChecked,
  cardHolder,
}: CustomizeCardNameProps) => {
  return (
    <div className="flex flex-col items-start gap-4 self-stretch rounded-lg border border-solid border-neutrals-300 bg-neutrals-100 px-4 py-3">
      <div className="flex items-start justify-between gap-3 self-stretch">
        <div className="flex flex-[1_0_0] flex-col items-start gap-1">
          <Text id="customize-card-name-label" color="text-500">
            Customize the card name
          </Text>
          {isCustomNameChecked && (
            <Text variant="subtext" color="text-400">
              Changing the name will require you to use the new name instead of the
              cardholder&apos;s name for any purchases or invoices. This cannot be changed later.
            </Text>
          )}
        </div>
        <Switch
          checked={isCustomNameChecked}
          onCheckedChange={setIsCustomNameChecked}
          aria-labelledby="customize-card-name-label"
        />
      </div>
      {isCustomNameChecked && (
        <div className="flex items-start gap-3 self-stretch">
          <CardNameInput
            errorMessage={validationErrors.firstName}
            label="First name"
            value={cardHolder?.customFirstName}
            setValue={(value) => setValue("customFirstName", value)}
          />
          <CardNameInput
            errorMessage={validationErrors.lastName}
            label="Last name"
            value={cardHolder?.customLastName}
            setValue={(value) => setValue("customLastName", value)}
          />
        </div>
      )}
    </div>
  );
};
