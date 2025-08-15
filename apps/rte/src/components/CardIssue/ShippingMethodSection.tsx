import type { Dispatch, SetStateAction } from "react";

import { RadioGroup, RadioGroupItem, Text } from "@core/ui";

import InfoIcon from "../../assets/imgs/info-icon.svg?react";
import type { User } from "../../services/rest/users/users";
import { shippingOptions } from "../../utils/cards";

type ShippingMethodProps = {
  onSelect: Dispatch<SetStateAction<string>>;
  shippingAddressForCard: User["billingAddress"];
  shippingMethod: string;
};

const ShippingOption = ({
  value,
  label,
  price,
}: {
  label: string;
  price: string;
  value: string;
}) => (
  <div className="flex items-center justify-between">
    <RadioGroupItem value={value} label={label} />
    <Text variant="small" color="text-500" weight="bold">
      {price}
    </Text>
  </div>
);

const ShippingDetailItem = ({ cards, price }: { cards: string; price: string }) => (
  <div className="flex items-center justify-between">
    <Text variant="subtext" color="text-500">
      {cards}
    </Text>
    <Text variant="subtext" color="text-500">
      {price}
    </Text>
  </div>
);

export const ShippingMethod = ({
  shippingMethod,
  onSelect,
  shippingAddressForCard,
}: ShippingMethodProps) => {
  const { address, address2, city, country, postalCode } = shippingAddressForCard!;
  const additionalInfo = [city, country, postalCode].join(", ");

  return (
    <div className="flex w-full flex-col items-start rounded-lg border border-solid border-neutrals-200 bg-neutrals-100 px-4 py-[0.88rem]">
      <Text variant="medium" weight="bold" color="text-500" className="mb-2">
        Shipping method
      </Text>
      <RadioGroup
        className="w-full"
        onValueChange={(value) => onSelect(value)}
        value={shippingMethod}
      >
        <ShippingOption
          value={shippingOptions.STANDARD}
          label="Standard shipping (3-4 business days)"
          price="Free"
        />
        <ShippingOption
          value={shippingOptions.PRIORITY}
          label="Priority shipping (1-2 business days)"
          price="Variable"
        />
      </RadioGroup>
      {shippingMethod === shippingOptions.PRIORITY && (
        <div className="mt-2 w-full space-y-2 pl-6">
          <Text variant="subtext" color="text-400" className="w-[85%] text-wrap">
            Priority shipping fees are based on the number of packages shipped + tax.
          </Text>
          <ShippingDetailItem
            cards="Domestic package (up to 20 cards per package)"
            price="$30.00 + tax"
          />
          <ShippingDetailItem
            cards="International package (up to 100 cards per package)"
            price="$80.00 + tax"
          />
        </div>
      )}
      <div className="mt-[1.125rem]">
        <div className="flex items-center gap-1">
          <Text variant="medium" color="text-400" weight="bold">
            Address
          </Text>
          <InfoIcon />
        </div>
        <Text color="text-500">{address}</Text>
        <Text color="text-500">{address2}</Text>
        <Text color="text-500">{additionalInfo}</Text>
      </div>
    </div>
  );
};
