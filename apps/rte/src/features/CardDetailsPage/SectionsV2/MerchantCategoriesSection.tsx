import { Text } from "@core/ui";

import type { CardType } from "../../../common/types";
import { CardMerchantRules } from "../../../components/AdvancedCardControl/CardMerchantRules";

export const MerchantCategoriesSection = ({ card }: { card: CardType }) => {
  if (!card.template?.rules?.restrict) return null;

  return (
    <div className="flex w-full flex-col items-start gap-4 rounded-lg border border-solid border-neutrals-200 bg-neutrals-100 px-6 py-4">
      <div>
        <Text variant="h2" weight="bold">
          Merchant categories
        </Text>
        <Text variant="medium" color="text-500">
          Restrictions on which merchant category this card is limited to, as identified by a
          merchant category code (MCC).
        </Text>
      </div>
      <CardMerchantRules rules={card.template!.rules!} showOnlyRestrictions />
    </div>
  );
};

export default MerchantCategoriesSection;
